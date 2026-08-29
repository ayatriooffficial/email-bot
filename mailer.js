require("dotenv").config();

const nodemailer = require("nodemailer");
const crypto     = require("crypto");
const fs         = require("fs");
const path       = require("path");
const { isEnabled, getDb } = require("./services/db");

/* ═══════════════════════════════════════════════════════════
   DAILY EMAIL LIMIT
   Gmail free = 500/day — stay safely under
═══════════════════════════════════════════════════════════ */

const DAILY_LIMIT = 490;
const LIMIT_FILE  = "./dailyLimit.json";

function getTodayDate() {
  return new Date().toISOString().slice(0, 10);
}

async function readLimitData() {
  if (isEnabled()) {
    try {
      const db = getDb();
      const doc = await db.collection("system_limits").findOne({ _id: "dailyLimit" });
      if (doc) {
        return { date: doc.date, count: doc.count };
      }
    } catch (err) {
      console.error("MongoDB readLimitData error, falling back to local JSON:", err.message);
    }
  }

  try {
    if (!fs.existsSync(LIMIT_FILE)) return { date: getTodayDate(), count: 0 };
    return JSON.parse(fs.readFileSync(LIMIT_FILE));
  } catch (_) {
    return { date: getTodayDate(), count: 0 };
  }
}

async function saveLimitData(data) {
  if (isEnabled()) {
    try {
      const db = getDb();
      await db.collection("system_limits").updateOne(
        { _id: "dailyLimit" },
        { $set: { date: data.date, count: data.count } },
        { upsert: true }
      );
      return;
    } catch (err) {
      console.error("MongoDB saveLimitData error, falling back to local JSON:", err.message);
    }
  }

  const tmp = LIMIT_FILE + ".tmp";
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, LIMIT_FILE);
  } catch (_) {
    try { fs.unlinkSync(tmp); } catch (_) {}
  }
}

async function isDailyLimitReached() {
  const data = await readLimitData();
  if (data.date !== getTodayDate()) return false;
  const limit = await getEffectiveLimit();
  return data.count >= limit;
}

async function incrementDailyCount() {
  const data  = await readLimitData();
  const today = getTodayDate();
  if (data.date !== today) {
    await saveLimitData({ date: today, count: 1 });
  } else {
    await saveLimitData({ date: today, count: data.count + 1 });
  }
}

async function getDailyCount() {
  const data  = await readLimitData();
  if (data.date !== getTodayDate()) return 0;
  return data.count;
}

/* ═══════════════════════════════════════════════════════════
   EMAIL WARM-UP LOGIC
   New account → start low, increase gradually
   Prevents Gmail from flagging as spam
═══════════════════════════════════════════════════════════ */

const WARMUP_FILE = "./warmup.json";

// Day 1: 20, Day 2: 40, Day 3: 80, Day 4: 150, Day 5: 250, Day 6+: 490
const WARMUP_SCHEDULE = [20, 40, 80, 150, 250, 490];

async function getWarmupData() {
  if (isEnabled()) {
    try {
      const db = getDb();
      const doc = await db.collection("system_limits").findOne({ _id: "warmup" });
      if (doc) {
        return { startDate: doc.startDate, day: doc.day };
      }
      const initial = { startDate: getTodayDate(), day: 1 };
      await db.collection("system_limits").insertOne({ _id: "warmup", ...initial });
      return initial;
    } catch (err) {
      console.error("MongoDB getWarmupData error, falling back to local JSON:", err.message);
    }
  }

  try {
    if (!fs.existsSync(WARMUP_FILE)) {
      const data = { startDate: getTodayDate(), day: 1 };
      fs.writeFileSync(WARMUP_FILE, JSON.stringify(data, null, 2));
      return data;
    }
    return JSON.parse(fs.readFileSync(WARMUP_FILE));
  } catch (_) {
    return { startDate: getTodayDate(), day: 1 };
  }
}

async function getWarmupLimit() {
  const data  = await getWarmupData();
  const start = new Date(data.startDate);
  const today = new Date(getTodayDate());
  const daysPassed = Math.floor((today - start) / (1000 * 60 * 60 * 24));
  const idx   = Math.min(daysPassed, WARMUP_SCHEDULE.length - 1);
  return WARMUP_SCHEDULE[idx];
}

async function getEffectiveLimit() {
  const limit = await getWarmupLimit();
  return Math.min(DAILY_LIMIT, limit);
}

/* ═══════════════════════════════════════════════════════════
   PRODUCTION SMTP TRANSPORTER
═══════════════════════════════════════════════════════════ */

function cleanPrivateKey(key) {
  if (!key) return "";
  let cleaned = String(key).trim();
  if ((cleaned.startsWith('"') && cleaned.endsWith('"')) || 
      (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
    cleaned = cleaned.slice(1, -1);
  }
  return cleaned.replace(/\\n/g, "\n");
}

const smtpPort = parseInt(process.env.SMTP_PORT || "587");
const isSecure = process.env.SMTP_SECURE === "true" || smtpPort === 465;

const rawPrivateKey = cleanPrivateKey(process.env.DKIM_PRIVATE_KEY);
const hasValidDkim = rawPrivateKey && rawPrivateKey.includes("PRIVATE KEY");

const gmailUser = String(process.env.GMAIL_USER || "").trim();
const gmailPass = String(process.env.GMAIL_APP_PASSWORD || "").replace(/["'\s]/g, "").trim();

const transportConfig = {
  host  : (process.env.SMTP_HOST || "smtp.gmail.com").trim(),
  port  : smtpPort,
  secure: isSecure,

  auth: {
    type: "login",
    user: gmailUser,
    pass: gmailPass
  },

  requireTLS: !isSecure,
  tls: {
    rejectUnauthorized: false,
    servername: (process.env.SMTP_HOST || "smtp.gmail.com").trim(),
    minVersion: "TLSv1.2"
  },

  connectionTimeout: 20000,
  greetingTimeout  : 15000,
  socketTimeout    : 60000,

  pool          : true,
  maxConnections: 2,
  maxMessages   : 50,
  rateDelta     : 2000,
  rateLimit     : 3,

  disableFileAccess: true,
  disableUrlAccess : true,

  logger: process.env.NODE_ENV === "development",
  debug : process.env.NODE_ENV === "development"
};

// ONLY attach DKIM if a valid private key is provided (prevents Gmail 550 5.7.1 rejection due to bad signatures)
if (hasValidDkim) {
  transportConfig.dkim = {
    domainName : process.env.DKIM_DOMAIN    || "chartersunion.com",
    keySelector: process.env.DKIM_SELECTOR  || "mail",
    privateKey : rawPrivateKey,
    skipFields : "message-id:date",
    cacheDir   : false
  };
}

const transporter = nodemailer.createTransport(transportConfig);

transporter.on("idle",  () => {});
transporter.on("error", (err) => {
  console.error("📭 Transporter error:", err.code, err.message);
});

/* ═══════════════════════════════════════════════════════════
   CONFIG
═══════════════════════════════════════════════════════════ */

const FROM_NAME    = process.env.FROM_NAME    || "Charters Union Admissions";
const FROM_ADDRESS = process.env.FROM_ADDRESS || process.env.GMAIL_USER;
const DOMAIN       = (FROM_ADDRESS || "").split("@")[1] || "chartersunion.com";
const BOUNCE_ADDRESS = process.env.BOUNCE_ADDRESS || process.env.GMAIL_USER;

/* ═══════════════════════════════════════════════════════════
   SUBJECT ROTATION
═══════════════════════════════════════════════════════════ */

// Subject always comes from contentAgentEmail.generateSubject()
// passed as override — no rotation needed
function getNextSubject(override) {
  return override || "Admissions — Charters Union";
}

/* ═══════════════════════════════════════════════════════════
   PREHEADER TEXT
   Shown after subject in Gmail inbox — improves open rate
═══════════════════════════════════════════════════════════ */

const PREHEADER_VARIANTS = [
  "Discover MBA, PGDM & Executive programs with verified corporate placements.",
  "Industry-led practical education with verified career outcomes.",
  "Join top recruiters — admissions in progress for upcoming batch.",
  "Limited seats available — apply now for Charters Union programs.",
  "Global practical exposure across international business hubs."
];

let preheaderIndex = 0;

function getNextPreheader() {
  const p = PREHEADER_VARIANTS[preheaderIndex % PREHEADER_VARIANTS.length];
  preheaderIndex++;
  return p;
}

function injectPreheader(html, preheaderText) {
  const preheader = `<div style="display:none;font-size:1px;color:#ffffff;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${preheaderText}</div>`;
  return html.replace(/<body[^>]*>/, (match) => `${match}\n${preheader}`);
}

/* ═══════════════════════════════════════════════════════════
   INPUT SANITIZATION
   Prevent header injection attacks
═══════════════════════════════════════════════════════════ */

function sanitizeHeader(value) {
  if (!value) return "";
  return String(value)
    .replace(/[\r\n\t]/g, " ")  // Remove newlines — prevent header injection
    .replace(/[<>]/g, "")       // Remove angle brackets
    .trim()
    .slice(0, 500);              // Max length
}

function isValidEmail(email) {
  const str = String(email || "").toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) return false;
  if (str.endsWith("@testmail.com") || str.endsWith("@test.com") || str.endsWith("@example.com")) return false;
  return true;
}

/* ═══════════════════════════════════════════════════════════
   RETRY LOGIC
═══════════════════════════════════════════════════════════ */

const RETRYABLE_CODES = ["ECONNECTION", "ETIMEDOUT", "ESOCKET", "EPROTOCOL"];
const MAX_RETRIES     = 3;
const RETRY_DELAY_MS  = 5000;

function isRetryable(err) {
  if (RETRYABLE_CODES.includes(err.code)) return true;
  // Only retry 5xx (server errors) — 4xx are permanent failures (bad address, rejected)
  if (err.responseCode >= 500) return true;
  return false;
}

function wait(ms) {
  return new Promise(r => setTimeout(r, ms));
}

/* ═══════════════════════════════════════════════════════════
   SEND EMAIL
═══════════════════════════════════════════════════════════ */

async function sendEmail(opts, subjectArg, htmlArg) {
  let to, subject, html, text, inReplyTo, references, isReply;
  if (typeof opts === "string") {
    to = opts;
    subject = subjectArg;
    html = htmlArg;
    isReply = false;
  } else if (opts && typeof opts === "object") {
    to = opts.to;
    subject = opts.subject;
    html = opts.html;
    text = opts.text;
    inReplyTo = opts.inReplyTo;
    references = opts.references;
    isReply = !!opts.isReply;
  }

  // Input validation
  if (!isValidEmail(to)) {
    console.error(`❌ Invalid email address: ${to}`);
    return { ok: false, error: "INVALID_EMAIL" };
  }

  // Sanitize inputs
  const safeTo      = sanitizeHeader(to);
  const safeSubject = sanitizeHeader(subject || "");

  // Warm-up aware daily limit check (Sandbox mode bypasses warmup cap)
  const isSandbox = process.env.SANDBOX === "true" || process.env.EMAIL_TEST_MODE === "true";
  const effectiveLimit = isSandbox ? DAILY_LIMIT : await getEffectiveLimit();
  const dailyCount = await getDailyCount();
  if (!isReply && !isSandbox && dailyCount >= effectiveLimit) {
    console.log(`⛔ Daily limit reached (${dailyCount}/${effectiveLimit}) — warmup day limit`);
    return { ok: false, error: "DAILY_LIMIT_REACHED" };
  }

  const senderEmail = process.env.GMAIL_USER || FROM_ADDRESS;
  const finalSubject = getNextSubject(safeSubject);
  const preheader    = getNextPreheader();
  const finalHtml    = injectPreheader(html, preheader);

  const attachments = [];

  // Hero banner — random image from the shared poster set (same as WhatsApp).
  // disposition: "inline" is REQUIRED — without it nodemailer defaults to
  // "attachment", so Gmail shows the hero as a "download image" chip instead
  // of rendering it inline at the top of the email.
  try {
    const { pickPoster } = require("./services/posterPicker");
    const heroPath = pickPoster();
    if (heroPath && fs.existsSync(heroPath)) {
      attachments.push({
        filename: "charters_hero.jpg",
        content: fs.readFileSync(heroPath),
        cid: "charters_hero",
        disposition: "inline",
      });
    }
  } catch (_) {}

  const unsubscribeTarget = process.env.UNSUBSCRIBE_EMAIL || senderEmail;
  const message = {
    from    : `"${FROM_NAME}" <${senderEmail}>`,
    to      : safeTo,
    replyTo : process.env.REPLY_TO || senderEmail,

    ...(inReplyTo  && { inReplyTo }),
    ...(references && { references }),

    subject  : finalSubject,
    html     : finalHtml,
    text     : text || stripHtml(html),
    priority : "normal",
    attachments,

    headers: {
      "List-Unsubscribe": `<mailto:${unsubscribeTarget}?subject=unsubscribe>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      "X-Mailer": "ChartersUnion-Mailer/2.0"
    },

    disableFileAccess: false,
    disableUrlAccess : true,
  };

  let lastErr;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const info = await transporter.sendMail(message);

      if (info.rejected && info.rejected.length > 0) {
        console.warn("⚠️  Some recipients rejected:", info.rejected);
        info.rejectedErrors?.forEach(e => {
          console.warn(`   ${e.recipient}: ${e.message}`);
        });
      }

      console.log(`📤 Email sent: ${to} | msgId: ${info.messageId} | today: ${dailyCount + 1}/${effectiveLimit}`);
      await incrementDailyCount();
      return { ok: true, messageId: info.messageId, accepted: info.accepted, rejected: info.rejected };

    } catch (err) {
      switch (err.code) {
        case "EAUTH":
        case "ENOAUTH":
          console.error(`❌ Auth failed [${err.code}]: Check GMAIL_USER and GMAIL_APP_PASSWORD`);
          return { ok: false, error: err.message, code: err.code };

        case "EENVELOPE":
          console.error(`❌ Invalid envelope [${err.code}]:`, err.rejected);
          return { ok: false, error: err.message, code: err.code };

        case "EMESSAGE":
          console.error(`❌ Message rejected [${err.code}]: ${err.message}`);
          return { ok: false, error: err.message, code: err.code };

        case "ETLS":
        case "EREQUIRETLS":
          console.error(`❌ TLS error [${err.code}]: ${err.message}`);
          return { ok: false, error: err.message, code: err.code };

        default:
          lastErr = err;
          if (isRetryable(err) && attempt < MAX_RETRIES) {
            console.warn(`⏳ Attempt ${attempt} failed [${err.code}] — retrying in ${(RETRY_DELAY_MS * attempt) / 1000}s...`);
            await wait(RETRY_DELAY_MS * attempt);
          } else {
            console.error(`❌ Email failed [${err.code || "UNKNOWN"}]: ${to} — ${err.message}`);
            if (err.responseCode) console.error(`   SMTP ${err.responseCode}: ${err.response}`);
          }
      }
    }
  }

  return { ok: false, error: lastErr?.message, code: lastErr?.code };
}

/* ═══════════════════════════════════════════════════════════
   VERIFY CONNECTION
═══════════════════════════════════════════════════════════ */

async function verifyConnection() {
  try {
    await transporter.verify();
    const limit = await getEffectiveLimit();
    console.log(`✅ SMTP connection verified — Gmail ready | warmup limit today: ${limit}`);
    return true;
  } catch (err) {
    console.error(`⚠️  SMTP verify failed [${err.code}]: ${err.message}`);
    if (err.code === "EAUTH")       console.error("   → Check GMAIL_USER and GMAIL_APP_PASSWORD");
    if (err.code === "ECONNECTION") console.error("   → Check SMTP_HOST and SMTP_PORT");
    if (err.code === "ETLS")        console.error("   → TLS issue — check network or firewall");
    return false;
  }
}

/* ═══════════════════════════════════════════════════════════
   STRIP HTML → plain text
═══════════════════════════════════════════════════════════ */

function stripHtml(html) {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi,      "\n\n")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<\/li>/gi,     "\n")
    .replace(/<[^>]+>/g,     "")
    .replace(/&nbsp;/g,      " ")
    .replace(/&amp;/g,       "&")
    .replace(/&lt;/g,        "<")
    .replace(/&gt;/g,        ">")
    .replace(/&bull;/g,      "•")
    .replace(/\n{3,}/g,      "\n\n")
    .trim();
}

/* ═══════════════════════════════════════════════════════════
   GRACEFUL SHUTDOWN
═══════════════════════════════════════════════════════════ */

function closeTransporter() {
  transporter.close();
  console.log("📭 SMTP pool closed");
}

process.on("SIGTERM", closeTransporter);
process.on("SIGINT",  closeTransporter);

module.exports = {
  sendEmail,
  verifyConnection,
  closeTransporter,
  isDailyLimitReached,
  getDailyCount,
  getEffectiveLimit
};