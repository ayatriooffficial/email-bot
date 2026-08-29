/**
 * Bulk test-send runner for the testing phase.
 *
 * Reads recipients from the universal "Test Leads" tab in the shared Google
 * Sheet (Channel = EMAIL or BOTH), resolves the APPROVED content for each
 * course+day+slot from MongoDB emailcampaigns (status approved/published,
 * no AI fallback), renders the dynamic email, and sends via mailer.sendEmail.
 *
 * Delay-based (NOT clock-based): messages fire back-to-back with human-like
 * random delays. Every result is appended to a CSV report in
 * ../scripts/reports/bulk-test-email-<timestamp>.csv and written back to the
 * Test Leads row (Email Sent count, Status, Last Result).
 *
 * Usage:
 *   node test/runBulkEmailTest.js [--course=CBA|DGM|ALL] [--delay=45]
 *     [--max=30] [--once] [--stages=6] [--day=1] [--slot=1]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");

const { sendEmail, getEffectiveLimit, getDailyCount } = require("../mailer");
const { renderDynamicEmail } = require("../templates/emailLayout");
const {
  getTestLeads,
  updateTestLeadStatus,
  resolveEmailTemplate,
  invalidateEmailMsgCache,
} = require("./sheetServices");
const { connectDB, getDb, isEnabled } = require("./db");

let isBulkRunning = false;

const CONFIG = {
  // Human-like pacing: base delay ± jitter (default 45s ± 20s, same as scheduler)
  minDelayMs: Number(process.env.BULK_EMAIL_DELAY_MS || 45000),
  jitterMs: Number(process.env.BULK_EMAIL_JITTER_MS || 20000),
  maxPerRun: Number(process.env.BULK_EMAIL_MAX_PER_RUN || 30),
  // Respect the Gmail warm-up daily cap (490 hard limit) unless explicitly disabled
  respectWarmup: String(process.env.BULK_RESPECT_WARMUP || "true") !== "false",
  totalSessions: Number(process.env.BULK_EMAIL_TOTAL_SESSIONS || 6),
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function randomDelay() {
  const base = CONFIG.minDelayMs;
  const jitter = CONFIG.jitterMs;
  return Math.max(1000, base - jitter + Math.floor(Math.random() * jitter * 2));
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").toLowerCase().trim());
}

function stageLabel(day) {
  const map = { 1: "Awareness", 2: "Engagement", 3: "Conversion" };
  return map[day] || "";
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function csvEscape(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function writeReport(rows) {
  const dir = path.join(__dirname, "..", "..", "scripts", "reports");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `bulk-test-email-${timestamp()}.csv`);
  const header = [
    "Channel", "Recipient", "Name", "Course", "Day", "Slot",
    "Subject", "Status", "MessageId", "Error", "Sent At",
  ];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push([
      "EMAIL", r.recipient, r.name, r.course, r.day, r.slot,
      r.subject, r.status, r.messageId, r.error, r.sentAt,
    ].map(csvEscape).join(","));
  }
  fs.writeFileSync(file, lines.join("\n"));
  return file;
}

/**
 * Builds the slotKey (email_1 / email_3 / email_5, or email_1_dgm ...) that the
 * content-agent used when generating the campaign. The slotKey's trailing
 * number maps directly to the slot position: 1 → Day1 Slot1, 3 → Day2 Slot1,
 * 5 → Day3 Slot1. The MongoDB emailcampaigns docs do NOT store day/slot, so
 * this is the reliable key to match the full rich campaign doc.
 */
function slotKeyFor(course, day, slot) {
  const slotNum = (day - 1) * 2 + slot; // 1..6
  const courseSuffix = String(course || "").toUpperCase() === "DGM" ? "_dgm" : "";
  return `email_${slotNum}${courseSuffix}`;
}

/**
 * Resolves the approved email for a (course, day, slot).
 *
 * 1) Load the FULL MongoDB campaign doc (status approved/published) by its
 *    slotKey — this carries the rich format (tableData, simulations, bullets,
 *    programDetails) that the admin preview renders. This is what makes the
 *    delivered email look EXACTLY like the preview.
 * 2) Fall back to the "Email Messages" sheet tab (day/slot schedule + plain
 *    content) only if no full doc exists.
 * No AI fallback — if neither exists the slot is skipped.
 */
async function findApprovedCampaign(course, day, slot, stage) {
  // 1) Full MongoDB doc by slotKey — the rich, preview-identical format.
  //    ONLY the exact slotKey counts as approved content for this slot. If a
  //    slot's campaign was never approved/generated, we must NOT substitute
  //    another slot's campaign (that would send the wrong day's message).
  if (isEnabled()) {
    const db = getDb();
    const slotKey = slotKeyFor(course, day, slot);
    const camp = await db.collection("emailcampaigns").findOne({
      slotKey,
      status: { $in: ["approved", "published"] },
    });
    if (camp) return camp;
  }

  // 2) Sheet tab fallback — day/slot schedule + plain content. Only used when
  //    the sheet has an approved row for this exact course+day+slot.
  invalidateEmailMsgCache();
  const sheetTemplate = await resolveEmailTemplate({ course, stage, day, slot });
  if (sheetTemplate && sheetTemplate.content && sheetTemplate.content.trim().length > 5) {
    return {
      subject: sheetTemplate.subject || `Charters Union — ${course} Day ${day}`,
      intro: sheetTemplate.content,
      bullets: [],
      format: "case_study",
      ctaText: "Click to Register",
      ctaUrl: "https://chartersunion.com/apply",
      day,
      slot,
      course,
      _fromSheet: true,
    };
  }

  return null;
}

async function runBulkEmailTest(options = {}) {
  if (isBulkRunning) {
    return { success: false, message: "A bulk email test is already running." };
  }
  isBulkRunning = true;

  const report = [];
  const maxPerRun = Number(options.max || CONFIG.maxPerRun);
  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  try {
    await connectDB();

    if (CONFIG.respectWarmup && isEnabled()) {
      const dailyCount = await getDailyCount();
      const limit = await getEffectiveLimit();
      if (dailyCount >= limit) {
        console.log(`⛔ Daily email limit reached (${dailyCount}/${limit}) — bulk test would exceed warmup cap.`);
        console.log("   Set BULK_RESPECT_WARMUP=false to override (NOT recommended).");
        return { success: false, message: "Daily email limit reached", report, file: null };
      }
      console.log(`📊 Warmup-aware daily cap: ${dailyCount}/${limit}`);
    }

    const leads = await getTestLeads({ channel: "EMAIL", course: options.course });
    const selected = leads.slice(0, maxPerRun);

    console.log(`\n=====================================================`);
    console.log(`🧪 BULK EMAIL TEST — ${selected.length} recipient(s) (max ${maxPerRun})`);
    console.log(`   Delay: ${Math.round(CONFIG.minDelayMs / 1000)}s ±${Math.round(CONFIG.jitterMs / 1000)}s | Approved-only (no AI fallback)`);
    console.log(`=====================================================\n`);

    if (selected.length === 0) {
      console.log("⚠️ No test leads found for channel EMAIL. Add rows to the 'Test Leads' tab.");
      return { success: true, message: "No test leads", report, file: null };
    }

    for (const lead of selected) {
      const email = String(lead.email || "").toLowerCase().trim();
      if (!isValidEmail(email)) {
        console.log(`⏭️  ${lead.name || email}: invalid email — skip`);
        skippedCount++;
        report.push({ recipient: email, name: lead.name, course: lead.course, day: "", slot: "", subject: "", status: "skipped", messageId: "", error: "INVALID_EMAIL", sentAt: new Date().toISOString() });
        continue;
      }

      // course: CBA / DGM / ALL
      const coursesToRun = lead.course === "ALL" ? ["CBA", "DGM"] : [lead.course || "CBA"];
      const key = email.replace(/[@.]/g, "_");
      const name = lead.name || "Candidate";

      console.log(`\n📬 Recipient: ${email} (${coursesToRun.join(" & ")})`);

      for (const course of coursesToRun) {
        // Resume from where the last run stopped: start index from existing count
        const startedCount = parseSentCount(lead.emailSent);
        const startIdx = Math.min(startedCount, CONFIG.totalSessions);

        for (let idx = startIdx; idx < CONFIG.totalSessions; idx++) {
          const day = Math.floor(idx / 2) + 1;
          const slot = (idx % 2) + 1;
          const stage = stageLabel(day);

          // One-shot / day / slot filters
          if (options.once && idx > startIdx) break;
          if (options.day && day !== Number(options.day)) continue;
          if (options.slot && slot !== Number(options.slot)) continue;
          if (options.stages && idx - startIdx >= Number(options.stages)) break;

          const campaign = await findApprovedCampaign(course, day, slot, stage);
          if (!campaign) {
            console.log(`⏭️  ${course} day${day} slot${slot}: no approved email — skipping (no fallback)`);
            skippedCount++;
            report.push({ recipient: email, name, course, day, slot, subject: "", status: "skipped", messageId: "", error: "NO_APPROVED_CONTENT", sentAt: new Date().toISOString() });
            continue;
          }

          const { html, subject } = renderDynamicEmail({
            name,
            course,
            day,
            slot,
            key,
            baseUrl: process.env.BASE_URL || "http://localhost:6001",
            campaign,
          });

          const cleanSubject = String(subject || "").replace(/^\[(CBA|DGM)\]\s*/i, "").trim();
          const result = await sendEmail({ to: email, subject: cleanSubject, html });

          const ok = !!result?.ok;
          if (ok) sentCount++;
          else failedCount++;

          report.push({
            recipient: email, name, course, day, slot,
            subject: cleanSubject,
            status: ok ? "sent" : "failed",
            messageId: result?.messageId || "",
            error: ok ? "" : (result?.error || ""),
            sentAt: new Date().toISOString(),
          });

          await updateTestLeadStatus(lead, {
            emailSent: `${idx + 1}/${CONFIG.totalSessions}`,
            status: ok
              ? (idx + 1 >= CONFIG.totalSessions ? "done" : "in_progress")
              : "failed",
            lastSentAt: String(Date.now()),
            lastResult: ok ? `day${day} slot${slot} sent` : `day${day} slot${slot} failed: ${result?.error || "unknown"}`,
          });

          console.log(`${ok ? "✅" : "❌"} ${course} day${day} slot${slot} → ${email} ${ok ? `(msgId: ${result.messageId})` : `— ${result?.error || "unknown"}`}`);

          if (idx + 1 < CONFIG.totalSessions && !options.once) {
            const wait = randomDelay();
            console.log(`   ⏳ next email in ~${Math.round(wait / 1000)}s`);
            await sleep(wait);
          }
        }
      }
    }

    const file = writeReport(report);
    console.log(`\n=====================================================`);
    console.log(`🎉 BULK EMAIL TEST COMPLETE`);
    console.log(`   Sent: ${sentCount} | Failed: ${failedCount} | Skipped (no approved): ${skippedCount}`);
    console.log(`   Report: ${file}`);
    console.log(`=====================================================\n`);

    return { success: true, sent: sentCount, failed: failedCount, skipped: skippedCount, report, file };
  } catch (err) {
    console.error("💥 Bulk email test error:", err.message);
    const file = report.length ? writeReport(report) : null;
    return { success: false, error: err.message, report, file };
  } finally {
    isBulkRunning = false;
  }
}

/** Parses "3/6" or "3" into the number of emails already sent. */
function parseSentCount(val) {
  const m = String(val || "").match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

module.exports = {
  runBulkEmailTest,
  isBulkRunning: () => isBulkRunning,
};
