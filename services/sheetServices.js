const { GoogleSpreadsheet } = require("google-spreadsheet");
const { JWT } = require("google-auth-library");

/*
   Sheet column mapping:
   Col 0  → mongo_id
   Col 1  → name
   Col 2  → email
   Col 3  → role
   Col 4  → phoneNumber
   Col 5  → lastLogin
   Col 6  → viewerScore
   Col 7  → visitCount
   Col 8  → pagesNavigated
   Col 9  → chatInteractions
   Col 10 → loggedIn
   Col 11 → deviceId
   Col 12 → sessionId
   Col 13 → createdAt
   Col 14 → updatedAt
   Col 15 → sent (WA sent)
   Col 16 → wpscore
   Col 17 → level (WA level)
   Col 18 → sentmail (Email Sent flag)
   Col 19 → emailScore
   Col 20 → emailLevel
*/

function cleanPrivateKey(key) {
  if (!key) return "";
  let cleaned = String(key).trim();
  if ((cleaned.startsWith('"') && cleaned.endsWith('"')) || 
      (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
    cleaned = cleaned.slice(1, -1);
  }
  return cleaned.replace(/\\n/g, "\n");
}

const serviceAccountAuth = new JWT({
  email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
  key: cleanPrivateKey(process.env.GOOGLE_PRIVATE_KEY),
  scopes: ["https://www.googleapis.com/auth/spreadsheets"]
});

const doc = new GoogleSpreadsheet(process.env.SHEET_ID, serviceAccountAuth);

const EMAIL_CACHE_TTL = 5 * 60 * 1000;
const VIEWER_CACHE_TTL = 2 * 60 * 1000;

let emailCache = { at: 0, set: new Set() };
const viewerScoreCache = {};
const VIEWER_CACHE_MAX = 500; // Max entries — prevent unbounded growth

function digitsOnly(v) { return String(v || "").replace(/\D/g, ""); }

const REQUIRED_HEADERS = [
  'User ID',
  'Name',
  'Email',
  'Phone Number',
  'Course Interested In',
  'Role',
  'Profile Status',
  'Signed Up On',
  'Last Login',
  'Website Score',
  'Engagement Band',
  'Unique Page (list title of page)',
  'Chat Interaction',
  'createdAt',
  'updatedAt',
  'sent',
  'wpscore',
  'level',
  'sentmail',
  'emailScore',
  'emailLevel',
  'emailOpened',
  'emailReplied',
  'emailNeverEngaged'
];

async function loadSheet() {
  await doc.loadInfo();
  const sheet = doc.sheetsByIndex[0];
  try {
    await sheet.loadHeaderRow();
    if (sheet.headerValues.length < REQUIRED_HEADERS.length) {
      console.log("📋 Appending missing columns to Google Sheet headers...");
      await sheet.setHeaderRow(REQUIRED_HEADERS);
    }
  } catch (err) {
    console.log("⚠️ Spreadsheet header check error:", err.message);
  }
  return sheet;
}

/* ─── EMAIL SET CACHE ─── */
async function getEmailSet(force = false) {
  const now = Date.now();
  if (!force && now - emailCache.at < EMAIL_CACHE_TTL && emailCache.set.size) {
    return emailCache.set;
  }
  const sheet = await loadSheet();
  const rows = await sheet.getRows();
  const set = new Set();
  for (const row of rows) {
    const email = String(row._rawData[2] || "").toLowerCase().trim();
    if (email) set.add(email);
  }
  emailCache = { at: now, set };
  return set;
}

/* ─── GET NEW EMAIL LEADS ─── */
async function getNewEmailLeads() {
  const sheet = await loadSheet();
  const rows = await sheet.getRows();
  console.log("📋 TOTAL ROWS:", rows.length);
  const leads = rows
    .map(row => ({
      row,
      name: row._rawData[1] || "",
      email: String(row._rawData[2] || "").toLowerCase().trim(),
      emailSent: row._rawData[18] || ""
    }))
    .filter(item =>
      item.email &&
      item.email.includes("@") &&
      String(item.emailSent || "").toLowerCase() !== "yes"
    );
  console.log("📬 NEW EMAIL LEADS:", leads.length);
  return leads;
}

/* ─── MARK EMAIL SENT ─── */
async function markEmailSent(lead) {
  try {
    lead.row._rawData[18] = "yes";
    lead.row._rawData[21] = "no";
    lead.row._rawData[22] = "no";
    lead.row._rawData[23] = "yes";
    await lead.row.save();

    // Also mark "Email Sent" (col N, index 13) in the CBA/DGM/TBM course tab
    // for this lead (matched by phone) so the course tabs track email progress.
    await markEmailSentInCourseTab(lead);
    console.log("✅ Email marked sent & engagement initialized →", lead.email);
  } catch (err) {
    console.log("Sheet markEmailSent error:", err.message);
  }
}

/**
 * Finds the lead's row in CBA/DGM/TBM course tabs (by phone) and sets
 * "Email Sent" (col N / index 13) to "yes".
 */
async function markEmailSentInCourseTab(lead) {
  try {
    const phone = String(lead._rawData?.[3] || "").replace(/\D/g, "");
    if (!phone) return;

    await doc.loadInfo();
    for (const tab of ["CBA", "DGM", "TBM"]) {
      const sheet = doc.sheetsByTitle[tab];
      if (!sheet) continue;
      const rows = await sheet.getRows();
      for (const row of rows) {
        const rowPhone = String(row._rawData?.[3] || "").replace(/\D/g, "");
        if (rowPhone === phone) {
          row._rawData[13] = "yes"; // Email Sent
          await row.save();
          console.log(`   📧 Course tab ${tab}: Email Sent marked for ${phone}`);
          return;
        }
      }
    }
  } catch (err) {
    console.log("markEmailSentInCourseTab error:", err.message);
  }
}

/* ─── ADD NEW EMAIL LEAD ─── */
async function addNewEmailLead(email, name = "") {
  try {
    const target = String(email || "").toLowerCase().trim();
    if (!target) return;
    const emails = await getEmailSet();
    if (emails.has(target)) return;
    const sheet = await loadSheet();
    await sheet.addRow(["", name, "", "", "", target]);
    emails.add(target);
    console.log("📝 New email lead added:", target);
  } catch (err) {
    console.log("addNewEmailLead error:", err.message);
  }
}

/* ─── UPDATE EMAIL SCORE → T col (19), U col (20) ─── */
async function updateEmailScore(key, score, level) {
  try {
    const sheet = await loadSheet();
    const rows = await sheet.getRows();
    for (const row of rows) {
      const rowEmail = String(row._rawData[2] || "").toLowerCase().replace(/[@.]/g, "_");
      if (rowEmail === key) {
        row._rawData[19] = score;
        row._rawData[20] = level;
        await row.save();
        // Invalidate viewer cache for this email
        const emailKey = String(row._rawData[2] || "").toLowerCase().trim();
        if (viewerScoreCache[emailKey]) delete viewerScoreCache[emailKey];
        console.log("📊 Email score updated:", key, score, level);
        return;
      }
    }
    console.log("Score row not found for:", key);
  } catch (err) {
    console.log("updateEmailScore error:", err.message);
  }
}

/* ─── GET VIEWER SCORE → G col (6) ─── */
async function getViewerScore(email) {
  const target = String(email || "").toLowerCase().trim();
  if (!target) return 0;

  const cached = viewerScoreCache[target];
  if (cached && Date.now() - cached.at < VIEWER_CACHE_TTL) {
    return cached.score;
  }

  try {
    const sheet = await loadSheet();
    const rows = await sheet.getRows();
    for (const row of rows) {
      const rowEmail = String(row._rawData[2] || "").toLowerCase().trim();
      if (rowEmail === target) {
        const rawScore = row._rawData[6];
        const score = isNaN(Number(rawScore)) ? 0 : Number(rawScore || 0);
        // Evict oldest entry if cache is full
        if (Object.keys(viewerScoreCache).length >= VIEWER_CACHE_MAX) {
          const oldest = Object.keys(viewerScoreCache).reduce((a, b) =>
            viewerScoreCache[a].at < viewerScoreCache[b].at ? a : b
          );
          delete viewerScoreCache[oldest];
        }
        viewerScoreCache[target] = { score, at: Date.now() };
        console.log(`👁 viewerScore for ${target}: ${score}`);
        return score;
      }
    }
  } catch (err) {
    console.log("getViewerScore error:", err.message);
  }

  return 0;
}

/* ─── UPDATE EMAIL ENGAGEMENT → V col (21), W col (22), X col (23) & Course Tabs (EMAIL_SEEN) ─── */
async function updateEmailEngagement(key, updates = {}) {
  try {
    const cleanKey = String(key || "").toLowerCase().trim();

    // 1. Update main lead sheet
    try {
      const sheet = await loadSheet();
      const rows = await sheet.getRows();
      for (const row of rows) {
        const rawEmail = String(row._rawData[2] || "").toLowerCase().trim();
        const rowKey = rawEmail.replace(/[@.]/g, "_");
        if (rowKey === cleanKey || rawEmail === cleanKey) {
          let changed = false;
          if (updates.opened !== undefined) {
            row._rawData[21] = updates.opened ? "yes" : "no";
            changed = true;
          }
          if (updates.replied !== undefined) {
            row._rawData[22] = updates.replied ? "yes" : "no";
            changed = true;
          }
          if (updates.neverEngaged !== undefined) {
            row._rawData[23] = updates.neverEngaged ? "yes" : "no";
            changed = true;
          }
          if (changed) {
            await row.save();
            console.log(`📊 Main sheet email engagement updated for ${key}:`, updates);
          }
          break;
        }
      }
    } catch (e) {
      console.log("Main sheet engagement update notice:", e.message);
    }

    // 2. Update Course Tabs (CBA, DGM, TBM) EMAIL_SEEN column
    const courseTabs = ["CBA", "DGM", "TBM"];
    for (const tab of courseTabs) {
      try {
        const cSheet = doc.sheetsByTitle[tab];
        if (!cSheet) continue;
        const cRows = await cSheet.getRows();
        for (const r of cRows) {
          const rawEmail = String(r._rawData?.[COURSE_COL.EMAIL] || "").toLowerCase().trim();
          const rKey = rawEmail.replace(/[@.]/g, "_");
          if (rKey === cleanKey || rawEmail === cleanKey) {
            if (updates.opened || updates.clicked) {
              r._rawData[COURSE_COL.EMAIL_SEEN] = "yes";
              await r.save();
              console.log(`📊 [${tab}] Tab Email Seen updated to 'yes' for ${rawEmail}`);
            }
            break;
          }
        }
      } catch (tabErr) {
        console.log(`Course tab ${tab} email seen update error:`, tabErr.message);
      }
    }

    // 3. Update Test Leads EMAIL_SEEN column
    try {
      const tSheet = doc.sheetsByTitle["Test Leads"];
      if (tSheet && (updates.opened || updates.clicked)) {
        const tRows = await tSheet.getRows();
        for (const r of tRows) {
          const rawEmail = String(r._rawData?.[TEST_LEADS_COL.EMAIL] || "").toLowerCase().trim();
          const rKey = rawEmail.replace(/[@.]/g, "_");
          if (rKey === cleanKey || rawEmail === cleanKey) {
            r._rawData[TEST_LEADS_COL.EMAIL_SEEN] = "yes";
            await r.save();
            console.log(`📊 [Test Leads] Email Seen updated to 'yes' for ${rawEmail}`);
            break;
          }
        }
      }
    } catch (e) {
      console.log("Test Leads email seen note:", e.message);
    }
  } catch (err) {
    console.log("updateEmailEngagement error:", err.message);
  }
}

/* ─── TEST LEADS TAB (universal bulk-test recipients for email + WhatsApp) ─── */
const TEST_LEADS_HEADERS = [
  "Name", "Email", "Phone", "Course", "Channel",
  "Status", "WA Sent", "Email Sent", "Last Sent At", "Last Result",
  "WA Seen", "WA Clicked", "Email Seen",
];
const TEST_LEADS_COL = {
  NAME: 0, EMAIL: 1, PHONE: 2, COURSE: 3, CHANNEL: 4,
  STATUS: 5, WA_SENT: 6, EMAIL_SENT: 7, LAST_SENT_AT: 8, LAST_RESULT: 9,
  WA_SEEN: 10, WA_CLICKED: 11, EMAIL_SEEN: 12,
};

async function loadTestLeadsTab() {
  await doc.loadInfo();
  let sheet = doc.sheetsByTitle["Test Leads"];
  if (!sheet) {
    sheet = await doc.addSheet({
      title: "Test Leads",
      headerValues: TEST_LEADS_HEADERS,
    });
    console.log("📋 Created 'Test Leads' tab");
    return sheet;
  }
  try {
    await sheet.loadHeaderRow();
    const headersRaw = sheet.headerValues || [];
    const headers = headersRaw.filter((h) => String(h || "").trim() !== "");
    if (headers.length < TEST_LEADS_HEADERS.length) {
      const missing = TEST_LEADS_HEADERS.slice(headers.length);
      if (headers.length > 0) {
        await sheet.loadCells(`A1:${String.fromCharCode(64 + TEST_LEADS_HEADERS.length)}1`);
        for (let i = headers.length; i < TEST_LEADS_HEADERS.length; i++) {
          sheet.getCell(0, i).value = TEST_LEADS_HEADERS[i];
        }
        await sheet.saveUpdatedCells();
        console.log(`   ↳ Test Leads: added ${missing.join(", ")} columns`);
      } else {
        await sheet.setHeaderRow(TEST_LEADS_HEADERS);
        console.log(`   ↳ Test Leads: added ${missing.join(", ")} columns`);
      }
    }
  } catch (_) {}
  return sheet;
}

/**
 * Reads test-lead rows for a channel (EMAIL | WHATSAPP | BOTH). Rows with
 * Status "done" (all messages sent) are skipped so runs resume cleanly.
 */
async function getTestLeads({ channel = "", course = "" } = {}) {
  const sheet = await loadTestLeadsTab();
  const rows = await sheet.getRows();
  const want = String(channel || "").toUpperCase().trim();
  const courseFilter = String(course || "").toUpperCase().trim();

  return rows
    .map((row) => {
      const raw = row._rawData || [];
      return {
        row,
        name: String(raw[TEST_LEADS_COL.NAME] || "").trim(),
        email: String(raw[TEST_LEADS_COL.EMAIL] || "").toLowerCase().trim(),
        phone: String(raw[TEST_LEADS_COL.PHONE] || "").trim(),
        course: String(raw[TEST_LEADS_COL.COURSE] || "").toUpperCase().trim(),
        channel: String(raw[TEST_LEADS_COL.CHANNEL] || "").toUpperCase().trim(),
        status: String(raw[TEST_LEADS_COL.STATUS] || "").toLowerCase().trim(),
        waSent: String(raw[TEST_LEADS_COL.WA_SENT] || "").trim(),
        emailSent: String(raw[TEST_LEADS_COL.EMAIL_SENT] || "").trim(),
        lastSentAt: String(raw[TEST_LEADS_COL.LAST_SENT_AT] || "").trim(),
        lastResult: String(raw[TEST_LEADS_COL.LAST_RESULT] || "").trim(),
        waSeen: String(raw[TEST_LEADS_COL.WA_SEEN] || "").trim(),
        waClicked: String(raw[TEST_LEADS_COL.WA_CLICKED] || "").trim(),
        emailSeen: String(raw[TEST_LEADS_COL.EMAIL_SEEN] || "").trim(),
      };
    })
    .filter((l) => {
      if (!l.email && !l.phone) return false;
      if (l.status === "done") return false;
      if (want && l.channel !== want && l.channel !== "BOTH") return false;
      if (courseFilter && l.course !== courseFilter && l.course !== "ALL") return false;
      return true;
    });
}

/**
 * Writes progress back to a Test Leads row after a send attempt.
 */
async function updateTestLeadStatus(lead, updates) {
  try {
    if (!lead?.row) return;
    const raw = lead.row._rawData;
    if (updates.status !== undefined) raw[TEST_LEADS_COL.STATUS] = updates.status;
    if (updates.waSent !== undefined) raw[TEST_LEADS_COL.WA_SENT] = String(updates.waSent);
    if (updates.emailSent !== undefined) raw[TEST_LEADS_COL.EMAIL_SENT] = String(updates.emailSent);
    if (updates.lastSentAt !== undefined) raw[TEST_LEADS_COL.LAST_SENT_AT] = String(updates.lastSentAt);
    if (updates.lastResult !== undefined) raw[TEST_LEADS_COL.LAST_RESULT] = String(updates.lastResult);
    if (updates.waSeen !== undefined) raw[TEST_LEADS_COL.WA_SEEN] = String(updates.waSeen);
    if (updates.waClicked !== undefined) raw[TEST_LEADS_COL.WA_CLICKED] = String(updates.waClicked);
    if (updates.emailSeen !== undefined) raw[TEST_LEADS_COL.EMAIL_SEEN] = String(updates.emailSeen);
    await lead.row.save();
  } catch (err) {
    console.log("updateTestLeadStatus error:", err.message);
  }
}

/* ─── EMAIL MESSAGES TAB (content from content-agent approvals) ─── */
const EMAIL_MSG_CACHE_TTL = 2 * 60 * 1000;
let emailMsgCache = { at: 0, rows: null };

async function loadEmailMessagesTab() {
  await doc.loadInfo();
  let sheet = doc.sheetsByTitle["Email Messages"];
  if (!sheet) {
    sheet = await doc.addSheet({
      title: "Email Messages",
      headerValues: ["Course", "Stage", "Day", "Slot", "Time", "Subject", "Content"],
    });
  }
  return sheet;
}

/**
 * Reads the "Email Messages" tab and resolves the best email content for a
 * (course, stage, day, slot) combination. Returns { subject, content } or null.
 */
async function resolveEmailTemplate({ course = "", stage = "", day = 1, slot = 1 }) {
  const now = Date.now();
  if (!emailMsgCache.at || now - emailMsgCache.at > EMAIL_MSG_CACHE_TTL) {
    try {
      const sheet = await loadEmailMessagesTab();
      const rows = await sheet.getRows();
      emailMsgCache = {
        at: now,
        rows: rows.map((r) => {
          const raw = r._rawData || [];
          return {
            course: String(raw[0] || "").trim(),
            stage: String(raw[1] || "").trim(),
            day: String(raw[2] || "").trim(),
            slot: String(raw[3] || "").trim(),
            time: String(raw[4] || "").trim(),
            subject: String(raw[5] || "").trim(),
            content: String(raw[6] || ""),
          };
        }).filter((r) => r.content && r.content.trim().length > 5),
      };
    } catch (err) {
      console.log("Email Messages tab unavailable:", err.message);
      return null;
    }
  }

  const c = String(course || "").toLowerCase().trim();
  const dayS = String(day);
  const slotS = String(slot);
  const stageS = String(stage || "").toLowerCase().trim();

  const matches = (emailMsgCache.rows || []).filter((r) => {
    const rc = String(r.course || "").toLowerCase().trim();
    const rd = String(r.day || "").toLowerCase().trim();
    const rs = String(r.slot || "").toLowerCase().trim();
    const rStage = String(r.stage || "").toLowerCase().trim();

    const courseOk =
      rc === "all" ||
      (c && c.includes(rc)) ||
      (rc && String(course || "").toLowerCase().includes(rc));
    if (!courseOk) return false;
    if (!(rd === "all" || rd === dayS)) return false;
    if (!(rs === "all" || rs === slotS)) return false;
    if (stageS && rStage && rStage !== "all" && rStage !== stageS) return false;
    return true;
  });

  if (!matches.length) return null;

  // Most specific first
  const specificity = (r) => {
    let s = 0;
    if (String(r.course || "").toLowerCase() !== "all") s += 4;
    if (String(r.stage || "").toLowerCase() !== "" && String(r.stage || "").toLowerCase() !== "all") s += 2;
    if (String(r.day || "").toLowerCase() !== "all") s += 2;
    if (String(r.slot || "").toLowerCase() !== "all") s += 1;
    return s;
  };
  matches.sort((a, b) => specificity(b) - specificity(a));
  const best = matches[0];

  return {
    subject: best.subject,
    content: best.content,
    time: best.time || (Number(slot) === 2 ? "18:00" : "10:00"),
  };
}

function invalidateEmailMsgCache() {
  emailMsgCache = { at: 0, rows: null };
}

/* ─── COURSE-TAB LEADS (CBA/DGM/TBM) — same source as WhatsApp bot ─── */
// Header: User ID|Name|Email|Phone|Course|Stage|Day|Slot|Status|
//         Messages Sent|Last Sent At|Added By|Sent Today|Email Sent
const COURSE_COL = {
  ID: 0, NAME: 1, EMAIL: 2, PHONE: 3, COURSE: 4, STAGE: 5, DAY: 6, SLOT: 7,
  STATUS: 8, MSG_SENT: 9, LAST_SENT_AT: 10, ADDED_BY: 11, SENT_TODAY: 12, EMAIL_SENT: 13,
  WA_SEEN: 14, EMAIL_SEEN: 15, WA_CLICKED: 16,
};

function isDividerRow(row) {
  const name = String(row?._rawData?.[1] || "").trim();
  const phone = String(row?._rawData?.[3] || "").trim();
  return name.startsWith("—") || name.startsWith("-") || name.startsWith("=") || (!name && !phone);
}

/**
 * Reads active leads from a course tab (skip done/opt_out/not_exist/invalid email).
 */
async function getCourseEmailLeads(tabName) {
  await doc.loadInfo();
  const sheet = doc.sheetsByTitle[tabName];
  if (!sheet) return [];

  const rows = await sheet.getRows();
  return rows
    .filter((r) => !isDividerRow(r))
    .map((row) => {
      const raw = row._rawData || [];
      return {
        row,
        tab: tabName,
        name: String(raw[COURSE_COL.NAME] || ""),
        email: String(raw[COURSE_COL.EMAIL] || "").toLowerCase().trim(),
        phone: String(raw[COURSE_COL.PHONE] || ""),
        course: String(raw[COURSE_COL.COURSE] || ""),
        stage: String(raw[COURSE_COL.STAGE] || ""),
        day: String(raw[COURSE_COL.DAY] || ""),
        slot: String(raw[COURSE_COL.SLOT] || ""),
        status: String(raw[COURSE_COL.STATUS] || ""),
        messagesSent: Number(raw[COURSE_COL.MSG_SENT] || 0),
        emailSent: Number(raw[COURSE_COL.EMAIL_SENT] || 0),
        waSeen: String(raw[COURSE_COL.WA_SEEN] || ""),
        emailSeen: String(raw[COURSE_COL.EMAIL_SEEN] || ""),
        lastSentAt: String(raw[COURSE_COL.LAST_SENT_AT] || ""),
        sentToday: Number(raw[COURSE_COL.SENT_TODAY] || 0),
      };
    })
    .filter((l) => {
      const stage = String(l.stage || "").toLowerCase().trim();
      const status = String(l.status || "").toLowerCase().trim();
      if (stage === "done" || status === "done") return false;
      if (status === "opt_out" || status === "not_exist") return false;
      if (!l.email || !l.email.includes("@")) return false;
      return true;
    });
}

/**
 * Writes email progress back to a course-tab lead row after sending.
 */
async function updateEmailLeadProgress(lead, updates) {
  try {
    if (!lead?.row) return;
    const raw = lead.row._rawData;
    if (updates.stage !== undefined) raw[COURSE_COL.STAGE] = updates.stage;
    if (updates.day !== undefined) raw[COURSE_COL.DAY] = String(updates.day);
    if (updates.slot !== undefined) raw[COURSE_COL.SLOT] = String(updates.slot);
    if (updates.status !== undefined) raw[COURSE_COL.STATUS] = updates.status;
    if (updates.emailSent !== undefined) raw[COURSE_COL.EMAIL_SENT] = String(updates.emailSent);
    if (updates.waSeen !== undefined) raw[COURSE_COL.WA_SEEN] = String(updates.waSeen);
    if (updates.emailSeen !== undefined) raw[COURSE_COL.EMAIL_SEEN] = String(updates.emailSeen);
    if (updates.waClicked !== undefined) raw[COURSE_COL.WA_CLICKED] = String(updates.waClicked);
    if (updates.sentToday !== undefined) raw[COURSE_COL.SENT_TODAY] = String(updates.sentToday);
    if (updates.lastSentAt !== undefined) raw[COURSE_COL.LAST_SENT_AT] = String(updates.lastSentAt);
    await lead.row.save();
  } catch (err) {
    console.log("updateEmailLeadProgress error:", err.message);
  }
}

function cleanPhone(raw) {
  return String(raw || "").replace(/\D/g, "");
}

async function markWaClicked(phoneDigits, destUrl) {
  const target = String(phoneDigits || "").replace(/\D/g, "");
  if (!target) return;
  await doc.loadInfo();
  let foundInCourse = false;
  for (const tab of ["CBA", "DGM", "TBM"]) {
    const sheet = doc.sheetsByTitle[tab];
    if (!sheet) continue;
    const rows = await sheet.getRows();
    for (const row of rows) {
      const rowPhone = String(row._rawData?.[COURSE_COL.PHONE] || "").replace(/\D/g, "");
      if (rowPhone && (rowPhone === target || rowPhone.endsWith(target.slice(-10)) || target.endsWith(rowPhone.slice(-10)))) {
        row._rawData[COURSE_COL.WA_CLICKED] = "yes";
        await row.save();
        console.log(`   🖱️  [${tab}] WA Clicked marked for ${rowPhone} → ${destUrl}`);
        foundInCourse = true;
        break;
      }
    }
    if (foundInCourse) break;
  }
  try {
    const tSheet = doc.sheetsByTitle["Test Leads"];
    if (tSheet) {
      const tRows = await tSheet.getRows();
      for (const r of tRows) {
        const tPhone = String(r._rawData?.[TEST_LEADS_COL.PHONE] || "").replace(/\D/g, "");
        if (tPhone && (tPhone === target || tPhone.endsWith(target.slice(-10)) || target.endsWith(tPhone.slice(-10)))) {
          r._rawData[TEST_LEADS_COL.WA_CLICKED] = "yes";
          await r.save();
          console.log(`   🖱️  [Test Leads] WA Clicked marked for ${tPhone}`);
          break;
        }
      }
    }
  } catch (e) {
    console.log("Test Leads WA Clicked note:", e.message);
  }
  if (!foundInCourse) console.log(`   ⚠️  markWaClicked: phone ${target} not found in any course tab`);
}

module.exports = {
  getNewEmailLeads,
  markEmailSent,
  addNewEmailLead,
  updateEmailScore,
  getViewerScore,
  updateEmailEngagement,
  resolveEmailTemplate,
  invalidateEmailMsgCache,
  getCourseEmailLeads,
  updateEmailLeadProgress,
  markWaClicked,
  cleanPhone,
  COURSE_COL,
  loadTestLeadsTab,
  getTestLeads,
  updateTestLeadStatus,
  TEST_LEADS_HEADERS,
  TEST_LEADS_COL,
};