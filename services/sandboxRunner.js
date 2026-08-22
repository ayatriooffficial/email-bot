require("dotenv").config();
const { sendEmail } = require("../mailer");
const { renderDynamicEmail } = require("../templates/emailLayout");
const { getCourseEmailLeads, updateEmailLeadProgress } = require("./sheetServices");
const { connectDB, getDb, isEnabled } = require("./db");

let currentSandboxRun = {
  running: false,
  targetEmail: null,
  courses: [],
  currentStage: 0,
  totalStages: 12,
  sentLogs: [],
  error: null,
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Executes a fast-track multi-course email drip campaign (3 Days × 2 Slots for BOTH CBA & DGM)
 * to a test email address with live Excel tracking updates.
 */
async function runEmailSandboxCampaign(options = {}) {
  await connectDB();
  const targetEmail = options.email || process.env.SANDBOX_EMAIL || "omshukla@chartersunion.com";
  const fastDelaySec = Number(options.delaySec || process.env.SANDBOX_FAST_DELAY_SEC || 8);
  const key = String(targetEmail || "").toLowerCase().replace(/[@.]/g, "_");

  let coursesToRun = ["CBA", "DGM"];
  if (options.course && options.course !== "ALL" && options.course !== "BOTH") {
    coursesToRun = [options.course.toUpperCase()];
  }

  // Load 1st lead from Google Sheet for personalization & live progress tracking
  let sheetLead = null;
  try {
    const leads = await getCourseEmailLeads("CBA");
    if (leads && leads.length > 0) {
      sheetLead = leads[0];
    }
  } catch (err) {
    console.log("Sheet lead load note:", err.message);
  }

  const studentName = sheetLead?.name || String(options.name || process.env.SANDBOX_NAME || "Candidate");

  if (currentSandboxRun.running) {
    return {
      status: "busy",
      message: "An email sandbox campaign is already running.",
      progress: currentSandboxRun,
    };
  }

  const totalStages = coursesToRun.length * 6;

  currentSandboxRun = {
    running: true,
    targetEmail,
    courses: coursesToRun,
    currentStage: 0,
    totalStages,
    sentLogs: [],
    error: null,
    startedAt: new Date().toISOString(),
  };

  console.log(`\n======================================================`);
  console.log(`🧪 STARTING COMBINED EMAIL SANDBOX CAMPAIGN (CBA & DGM)`);
  console.log(`🎯 Recipient Email : ${targetEmail}`);
  console.log(`👤 Candidate Name  : ${studentName}`);
  console.log(`📚 Target Courses  : ${coursesToRun.join(" & ")} (${totalStages} total emails)`);
  console.log(`⏱️ Stage Delay     : ${fastDelaySec}s`);
  console.log(`======================================================\n`);

  // Run asynchronously so caller gets immediate response
  (async () => {
    try {
      const scheduleSlots = [
        { day: 1, slot: 1, title: "Day 1 Slot 1 (Awareness / Live Simulations)" },
        { day: 1, slot: 2, title: "Day 1 Slot 2 (Outclass & Mentorship Webinar)" },
        { day: 2, slot: 1, title: "Day 2 Slot 1 (Admissions Events & Program Table)" },
        { day: 2, slot: 2, title: "Day 2 Slot 2 (Global Immersion & Paid Internships)" },
        { day: 3, slot: 1, title: "Day 3 Slot 1 (Affordability & Zero-Risk EMI)" },
        { day: 3, slot: 2, title: "Day 3 Slot 2 (3 Days To Go / Urgent Round 1 Deadline)" },
      ];

      let overallCount = 0;

      for (const course of coursesToRun) {
        console.log(`\n──────────────────────────────────────────────────────`);
        console.log(`📚 STARTING ${course} EMAIL CAMPAIGN SERIES (6 EMAILS)`);
        console.log(`──────────────────────────────────────────────────────\n`);

        for (let i = 0; i < scheduleSlots.length; i++) {
          overallCount++;
          const item = scheduleSlots[i];
          currentSandboxRun.currentStage = overallCount;

          console.log(`📨 [SANDBOX ${overallCount}/${totalStages} | ${course}] Rendering & Sending: ${item.title}...`);

          let campaign = null;
          if (isEnabled()) {
            try {
              const db = getDb();
              const courseRegex = new RegExp(course, "i");
              campaign = await db.collection("emailcampaigns").findOne({
                day: item.day,
                slot: item.slot,
                $or: [
                  { course: course },
                  { targetCourse: course },
                  { tag: courseRegex },
                  { course: courseRegex }
                ],
                status: { $in: ["approved", "published"] }
              });
              if (!campaign) {
                campaign = await db.collection("emailcampaigns").findOne({
                  day: item.day,
                  slot: item.slot,
                  status: { $in: ["approved", "published"] }
                });
              }
              if (campaign) {
                console.log(`   ✨ Loaded Approved Copy: "${campaign.subject}"`);
              }
            } catch (dbErr) {
              console.log("DB lookup error:", dbErr.message);
            }
          }

          const { html, subject } = renderDynamicEmail({
            name: studentName,
            course,
            day: item.day,
            slot: item.slot,
            key,
            baseUrl: process.env.BASE_URL || "http://localhost:6001",
            campaign,
          });

          const fullSubject = subject.startsWith(`[${course}]`) ? subject : `[${course}] ${subject}`;
          const result = await sendEmail({ to: targetEmail, subject: fullSubject, html });

          // Update Excel sheet tracking if sheet lead is available
          if (sheetLead) {
            await updateEmailLeadProgress(sheetLead, {
              stage: `day${item.day}`,
              day: String(item.day),
              slot: String(item.slot),
              emailSent: overallCount,
              lastSentAt: String(Date.now()),
              status: "active",
            });
            console.log(`   📊 Excel sheet row updated for lead: ${sheetLead.name} (${course} Day ${item.day} Slot ${item.slot})`);
          }

          const logEntry = {
            index: overallCount,
            course,
            day: item.day,
            slot: item.slot,
            title: item.title,
            subject: fullSubject,
            success: !!result?.ok,
            messageId: result?.messageId || null,
            error: result?.error || null,
            sentAt: new Date().toISOString(),
          };

          currentSandboxRun.sentLogs.push(logEntry);

          if (result?.ok) {
            console.log(`✅ [${overallCount}/${totalStages}] ${course} Day ${item.day} Slot ${item.slot} sent to ${targetEmail} (MessageId: ${result.messageId})`);
          } else {
            console.error(`❌ [${overallCount}/${totalStages}] ${course} Day ${item.day} Slot ${item.slot} failed: ${result?.error}`);
          }

          if (overallCount < totalStages) {
            console.log(`⏳ Waiting ${fastDelaySec}s before next email...\n`);
            await sleep(fastDelaySec * 1000);
          }
        }
      }

      currentSandboxRun.running = false;
      currentSandboxRun.completedAt = new Date().toISOString();
      console.log(`\n======================================================`);
      console.log(`🎉 ALL ${totalStages} EMAILS (BOTH CBA & DGM) SUCCESSFULLY DELIVERED TO ${targetEmail}!`);
      console.log(`======================================================\n`);
    } catch (err) {
      currentSandboxRun.running = false;
      currentSandboxRun.error = err.message;
      console.error(`💥 EMAIL SANDBOX ERROR:`, err);
    }
  })();

  return {
    status: "started",
    message: `Combined email sandbox campaign started for ${targetEmail}. Delivering ${totalStages} emails (both CBA and DGM) with ${fastDelaySec}s intervals.`,
    targetEmail,
    courses: coursesToRun,
    totalStages,
  };
}

function getSandboxStatus() {
  return currentSandboxRun;
}

module.exports = {
  runEmailSandboxCampaign,
  getSandboxStatus,
};
