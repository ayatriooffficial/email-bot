require("dotenv").config();

const cron = require("node-cron");
const mailer = require("./mailer");
const store = require("./services/emailStore");
const {
  getCourseEmailLeads,
  updateEmailLeadProgress,
  resolveEmailTemplate,
} = require("./services/sheetServices");
const { buildFollowupSubject } = require("./services/emailSubject");
const { renderFollowupEmail } = require("./templates/emailLayout");

const BASE_URL = process.env.BASE_URL || "http://localhost:4000";

const COURSE_TABS = ["CBA", "DGM", "TBM"];

let reminderStarted = false;
let isSendingReminders = false;

const CONFIG = {
  maxMessagesPerDay: Number(process.env.EMAIL_MAX_PER_DAY || 2), // 2 emails/day per lead
  totalSessions: Number(process.env.EMAIL_TOTAL_SESSIONS || 6), // 3 days x 2 slots
  globalDailyCap: Number(process.env.EMAIL_MAX_DAILY || 150),
  // Per-slot limit: guarantees 50% budget for Slot 1 and 50% for Slot 2
  // so Slot 1 morning run cannot exhaust the entire daily limit.
  slotCap: Number(
    process.env.EMAIL_MAX_PER_SLOT ||
      Math.floor(Number(process.env.EMAIL_MAX_DAILY || 150) / 2)
  ),
  minDelayMs: Number(process.env.EMAIL_SEND_INTERVAL_MS || 45000),
  jitterMs: Number(process.env.EMAIL_SEND_INTERVAL_JITTER_MS || 20000),
};

/* ─── TIME HELPERS ─── */
function timeToMinutes(t) {
  const [h, m] = String(t || "10:00").split(":").map(Number);
  return (Number.isFinite(h) ? h : 10) * 60 + (Number.isFinite(m) ? m : 0);
}

function currentMinutes() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function isSlotDue(slotTime) {
  return currentMinutes() >= timeToMinutes(slotTime);
}

function isSameDay(ts1, ts2) {
  const d1 = new Date(ts1);
  const d2 = new Date(ts2);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

function randomDelay() {
  const base = CONFIG.minDelayMs;
  const jitter = CONFIG.jitterMs;
  return Math.max(1000, base - jitter + Math.floor(Math.random() * jitter * 2));
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function stageLabel(num) {
  const map = { 1: "Awareness", 2: "Engagement", 3: "Conversion" };
  return map[num] || "";
}

let globalSentToday = 0;
let lastGlobalResetDay = "";
const slotSentToday = { 1: 0, 2: 0 };
const sentTodayByEmail = new Map();
let sentTodayDay = "";

function resetDailyCounters() {
  const today = new Date().toDateString();
  if (today !== lastGlobalResetDay) {
    globalSentToday = 0;
    slotSentToday[1] = 0;
    slotSentToday[2] = 0;
    lastGlobalResetDay = today;
  }
  if (today !== sentTodayDay) {
    sentTodayByEmail.clear();
    sentTodayDay = today;
  }
}

async function sendBulk() {
  if (isSendingReminders) return;
  if (process.env.SANDBOX === "true") {
    // In Sandbox mode, scheduled live runs are safely paused.
    return;
  }
  if (process.env.TEST_PHASE === "true") {
    // In TEST_PHASE, the production drip is paused — bulk test sends run manually.
    return;
  }
  isSendingReminders = true;
  resetDailyCounters();

  try {
    const now = new Date();
    console.log(`📧 Email campaign check ${now.toLocaleTimeString()}`);

    // SANDBOX / TEST MODE — restrict strictly to SANDBOX_EMAIL
    const isSandbox = process.env.SANDBOX === "true" || process.env.EMAIL_TEST_MODE === "true";
    const sandboxEmail = isSandbox
      ? String(process.env.SANDBOX_EMAIL || process.env.EMAIL_TEST_ADDRESS || "chartersunion@gmail.com").toLowerCase().trim()
      : "";

    for (const tab of COURSE_TABS) {
      let leads = [];
      try {
        leads = await getCourseEmailLeads(tab);
      } catch (err) {
        console.log(`  ${tab} email read failed:`, err.message);
        continue;
      }

      if (sandboxEmail) {
        leads = leads.filter((l) => String(l.email || "").toLowerCase().trim() === sandboxEmail);
        console.log(`  🧪 SANDBOX ${tab}: ${leads.length} matching lead(s) for ${sandboxEmail}`);
      }

      // Prioritize in-flight leads:
      // 1) Leads needing Slot 2 who already got Slot 1 today (complete their day)
      // 2) Leads already on Day 2 or Day 3 (finish in-flight journey)
      // 3) Brand new leads (Day 1 Slot 1)
      leads.sort((a, b) => {
        const sentA = Number(a.emailSent || 0);
        const sentB = Number(b.emailSent || 0);
        const slotA = (sentA % 2) + 1;
        const slotB = (sentB % 2) + 1;

        if (slotA === 2 && slotB !== 2) return -1;
        if (slotB === 2 && slotA !== 2) return 1;

        return sentB - sentA;
      });

      for (const lead of leads) {
        if (globalSentToday >= CONFIG.globalDailyCap) {
          console.log(`⏹️  Global email cap (${CONFIG.globalDailyCap}) reached — stopping.`);
          isSendingReminders = false;
          return;
        }

        const emailLower = String(lead.email || "").toLowerCase().trim();
        if (!isValidEmail(emailLower) || emailLower.endsWith("@testmail.com") || emailLower.endsWith("@test.com") || emailLower.endsWith("@example.com")) {
          console.log(`  ⚠️  ${lead.name || lead.phone}: invalid or test domain email "${lead.email}" — skip`);
          continue;
        }

        const emailSent = Number(lead.emailSent || 0);
        if (emailSent >= CONFIG.totalSessions) {
          await updateEmailLeadProgress(lead, { stage: "done", status: "done" });
          console.log(`  ✅ ${lead.name}: all ${CONFIG.totalSessions} emails done → done`);
          continue;
        }

        // Day/slot from emailSent (mirrors WhatsApp): 0-1→D1, 2-3→D2, 4-5→D3
        const day = Math.floor(emailSent / 2) + 1;
        const slot = (emailSent % 2) + 1;
        const stage = stageLabel(day);

        // Per-slot cap guard: prevent morning slot from consuming evening slot budget
        if ((slotSentToday[slot] || 0) >= CONFIG.slotCap) {
          console.log(`   ⏳ Email Slot ${slot} cap (${CONFIG.slotCap}) reached for today — holding remaining leads for next window.`);
          continue;
        }

        // Resolve template from Email Messages tab
        let template = null;
        try {
          template = await resolveEmailTemplate({
            course: lead.course,
            stage,
            day,
            slot,
          });
        } catch (err) {
          console.log("   Email template resolve error:", err.message);
        }

        const slotTime = template?.time || (slot === 2 ? "18:00" : "10:00");

        // Already sent this slot today?
        const alreadySent =
          Number(lead.day || 0) === day &&
          Number(lead.slot || 0) === slot &&
          lead.lastSentAt &&
          isSameDay(Number(lead.lastSentAt), now);
        if (alreadySent) {
          console.log(`  ⏭️  ${lead.email}: day${day} slot${slot} already sent today`);
          continue;
        }

        // Per-lead daily cap
        const leadSentToday = sentTodayByEmail.get(lead.email) || 0;
        if (leadSentToday >= CONFIG.maxMessagesPerDay) {
          console.log(`  ⏳ ${lead.email}: daily email cap (2) reached`);
          continue;
        }

        if (!isSlotDue(slotTime)) {
          console.log(`  ⏳ ${lead.email}: day${day} slot${slot} not due yet (${slotTime})`);
          continue;
        }

        /* ─── BUILD + SEND DYNAMIC EMAIL ─── */
        try {
          const { renderDynamicEmail } = require("./templates/emailLayout");
          const { getDb, isEnabled } = require("./services/db");
          const key = String(lead.email || "").toLowerCase().replace(/[@.]/g, "_");

          // Build the slotKey the content-agent used (email_1 / email_3 /
          // email_5, or email_1_dgm ...). The MongoDB emailcampaigns docs do
          // NOT store day/slot, so this is the reliable key to find the full
          // rich campaign doc (same format the admin preview renders).
          // ONLY the exact slotKey counts as approved content for this slot —
          // never substitute another slot's campaign.
          const slotNum = (day - 1) * 2 + slot; // 1..6
          const courseCode = String(lead.course || "CBA").toUpperCase();
          const courseSuffix = courseCode === "DGM" ? "_dgm" : "";
          const slotKey = `email_${slotNum}${courseSuffix}`;

          let dbCampaign = null;
          if (isEnabled()) {
            try {
              const db = getDb();
              dbCampaign = await db.collection("emailcampaigns").findOne({
                slotKey,
                status: { $in: ["approved", "published"] }
              });
            } catch (_) {}
          }

          // NO FALLBACK: if no approved/published campaign exists for this
          // course+day+slot, skip the lead entirely instead of sending
          // hardcoded fallback content.
          if (!dbCampaign) {
            console.log(`⏭️ ${lead.email}: no approved email for ${lead.course || "CBA"} day${day} slot${slot} — skipping (no fallback)`);
            continue;
          }

          const emailData = renderDynamicEmail({
            name: lead.name || "there",
            course: lead.course || "CBA",
            day,
            slot,
            key,
            baseUrl: BASE_URL,
            campaign: dbCampaign,
          });

          const subject = dbCampaign?.subject || template?.subject || emailData.subject;
          const html = emailData.html;

          const result = await mailer.sendEmail({
            to: lead.email,
            subject,
            html,
          });

          if (result.ok) {
            const newCount = emailSent + 1;
            const newStage = newCount >= CONFIG.totalSessions
              ? "done"
              : `day${Math.floor(newCount / 2) + 1}`;

            await updateEmailLeadProgress(lead, {
              stage: newStage,
              day: String(day),
              slot: String(slot),
              status: newCount >= CONFIG.totalSessions ? "done" : "active",
              emailSent: newCount,
              sentToday: leadSentToday + 1,
              lastSentAt: String(Date.now()),
            });

            sentTodayByEmail.set(lead.email, leadSentToday + 1);
            globalSentToday += 1;
            slotSentToday[slot] = (slotSentToday[slot] || 0) + 1;
            console.log(`  ✅ Email day${day} slot${slot} → ${lead.email} | ${newCount}/${CONFIG.totalSessions} | Slot ${slot}: ${slotSentToday[slot]}/${CONFIG.slotCap} | Total: ${globalSentToday}/${CONFIG.globalDailyCap} today`);

            // Human-like delay
            const wait = randomDelay();
            console.log(`  ⏳ next email in ${Math.round(wait / 1000)}s`);
            await new Promise((r) => setTimeout(r, wait));
          } else {
            console.log(`  ❌ Send failed: ${lead.email}`, result.error);
          }
        } catch (err) {
          console.log(`  ❌ Email send error ${lead.email}:`, err.message);
        }
      }
    }
  } catch (err) {
    console.log("Email campaign error:", err.message);
  } finally {
    isSendingReminders = false;
  }
}

function startReminder() {
  if (reminderStarted) return;
  reminderStarted = true;

  cron.schedule("* * * * *", () => {
    void sendBulk();
  });

  console.log("⏰ Email scheduler started — 3-stage × 2/day (Awareness → Engagement → Conversion)");
}

module.exports = startReminder;
module.exports.sendBulk = sendBulk;
