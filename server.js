require("dotenv").config();

const express = require("express");
const path = require("path");
const cors = require("cors");
const app = express();
const { connectDB } = require("./services/db");
const tracker       = require("./services/emailTracker");
const startReminder = require("./emailScheduler");
const startInboundPoller = require("./services/inboundPoller");
const {
  verifyConnection, closeTransporter,
  getDailyCount, isDailyLimitReached, getEffectiveLimit
} = require("./mailer");

app.use(express.static(path.join(__dirname, "public")));

const allowedOrigins = [
  process.env.FRONTEND_URL,
  process.env.ALLOWED_ORIGINS,
  "https://chartersbusiness-admin.vercel.app",
  "https://chartersunion.com",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:4000",
  "http://localhost:5000",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:4000",
  "http://127.0.0.1:5000",
  "http://127.0.0.1:5173"
].filter(Boolean);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin) || origin.endsWith(".vercel.app") || origin.endsWith(".onrender.com")) {
      return callback(null, true);
    }
    return callback(null, true);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "x-status-token"]
}));

// app.use(express.json());
// app.use(express.urlencoded({ extended: true }));
/* ─── RATE LIMITER — in-memory, no extra package ─── */
const rateLimitMap = new Map();

function getRequestMeta(req, source = "pixel") {
  return {
    ip: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown",
    userAgent: String(req.headers["user-agent"] || "").slice(0, 300),
    source
  };
}

function rateLimit(maxPerMin) {
  return (req, res, next) => {
    const ip  = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const win = rateLimitMap.get(key) || { count: 0, start: now };

    if (now - win.start > 60000) {
      win.count = 0;
      win.start = now;
    }

    win.count++;
    rateLimitMap.set(key, win);

    if (rateLimitMap.size > 500) {
      for (const [k, v] of rateLimitMap) {
        if (now - v.start > 60000) rateLimitMap.delete(k);
      }
    }

    if (win.count > maxPerMin) {
      return res.status(429).json({ error: "Too many requests" });
    }
    next();
  };
}
/* ─── SECURITY HEADERS ─── */
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  next();
});

let runtimeStarted = false;

/* ─── TRACKING PIXEL ─── */
const PIXEL = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);

app.get("/img/:key", rateLimit(10), async (req, res) => {
  const key = sanitizeParam(req.params.key);
  if (!key) return res.status(400).end();
  await tracker.trackOpen(key, getRequestMeta(req, "pixel"));
  console.log("👀 Email opened:", key);
  res.writeHead(200, {
    "Content-Type"  : "image/gif",
    "Content-Length": PIXEL.length,
    "Cache-Control" : "no-store, no-cache, must-revalidate",
    "Pragma"        : "no-cache",
    "Expires"       : "0",
    "X-Robots-Tag"  : "noindex, nofollow, noimageindex"
  });
  res.end(PIXEL);
});

/* ─── CLICK TRACKERS ─── */
// Redirect target is program-specific: the `dest`/`to` query params (set by
// programLinks.buildCtaHref) carry the program page or brochure URL. Default
// falls back to the generic apply page so tracking always works.
function getRedirectTarget(req, fallbackPath = "") {
  const { PROGRAM_LINKS } = require("./services/programLinks");
  const dest = sanitizeParam(req.query.dest || "");
  const to = String(req.query.to || "").slice(0, 500);
  if (to && /^https?:\/\//i.test(to)) return to;
  if (dest && PROGRAM_LINKS[dest.toUpperCase()]) return PROGRAM_LINKS[dest.toUpperCase()].pageUrl;
  return `https://charter-temp.vercel.app${fallbackPath}`;
}

app.get("/w/:key", rateLimit(10), async (req, res) => {
  const key = sanitizeParam(req.params.key);
  if (!key) return res.redirect(getRedirectTarget(req, ""));
  await tracker.trackOpen(key, getRequestMeta(req, "cta"));
  await tracker.trackClick(key);
  console.log("🌐 Clicked (programs):", key);
  res.redirect(getRedirectTarget(req, ""));
});

app.get("/a/:key", rateLimit(10), async (req, res) => {
  const key = sanitizeParam(req.params.key);
  if (!key) return res.redirect(getRedirectTarget(req, "/apply"));
  await tracker.trackOpen(key, getRequestMeta(req, "apply"));
  await tracker.trackClick(key);
  console.log("🌐 Clicked (apply):", key);
  res.redirect(getRedirectTarget(req, "/apply"));
});

/* ─── WA CLICK TRACKER (for local whatsapp-bot-master) ─── */
app.get("/wa/c", rateLimit(30), async (req, res) => {
  const phone = String(req.query.phone || "").replace(/\D/g, "").slice(0, 15);
  const to = String(req.query.to || "").slice(0, 800);
  let dest = "https://chartersunion.com";
  if (to && /^https?:\/\/(?:www\.)?chartersunion\.com(\/|$)/i.test(to)) dest = to;
  const ua = String(req.headers["user-agent"] || "").toLowerCase();
  const isPreview = ua.includes("whatsapp") || ua.includes("facebookexternalhit");
  if (!isPreview && phone) {
    try {
      const sheetSvc = require("./services/sheetServices");
      sheetSvc.markWaClicked(phone, dest).catch(() => {});
    } catch (_) {}
  }
  return res.redirect(dest);
});

/* ─── STATUS ─── */
app.get("/status", async (req, res) => {
  const token= req.query.token || req.headers["x-status-token"]
  if (token !== (process.env.STATUS_TOKEN)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  res.json({
    status       : "running",
    dailyCount   : await getDailyCount(),
    dailyLimit   : await getEffectiveLimit(),
    limitReached : await isDailyLimitReached(),
    uptime       : process.uptime(),
    memoryMB     : Math.round(process.memoryUsage().heapUsed / 1024 / 1024)
  });
});

/* ─── SANDBOX TEST RUNNER ─── */
const { runEmailSandboxCampaign, getSandboxStatus } = require("./services/sandboxRunner");

app.get("/sandbox/run", async (req, res) => {
  try {
    const targetEmail = req.query.email || process.env.SANDBOX_EMAIL || "omshukla@chartersunion.com";
    const course = req.query.course || process.env.SANDBOX_COURSE || "CBA";
    const delaySec = Number(req.query.delay || process.env.SANDBOX_FAST_DELAY_SEC || 10);
    const name = req.query.name || process.env.SANDBOX_NAME || "Candidate";

    const result = await runEmailSandboxCampaign({
      email: targetEmail,
      course,
      delaySec,
      name,
    });

    res.json({
      success: true,
      message: `Email sandbox campaign initiated for ${targetEmail}.`,
      details: result,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get("/sandbox/status", (req, res) => {
  res.json({ success: true, sandbox: getSandboxStatus() });
});

/* ─── BULK TEST RUNNER ─── */
const { runBulkEmailTest, isBulkRunning } = require("./services/bulkTestRunner");

app.get("/bulk/run", async (req, res) => {
  try {
    const course = req.query.course || "";
    const delaySec = Number(req.query.delay || process.env.BULK_EMAIL_DELAY_SEC || 45);
    const max = Number(req.query.max || process.env.BULK_EMAIL_MAX_PER_RUN || 30);
    const once = req.query.once === "true";

    if (isBulkRunning()) {
      return res.status(429).json({ success: false, message: "Bulk email test is already running." });
    }

    res.json({
      success: true,
      message: `Bulk email test started (course=${course || "ALL"}, delay=${delaySec}s, max=${max}${once ? ", once" : ""}). Check terminal for progress.`,
    });

    runBulkEmailTest({ course, delaySec, max, once }).catch((err) =>
      console.error("Bulk email run error:", err.message)
    );
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get("/bulk/status", (req, res) => {
  res.json({ success: true, running: isBulkRunning() });
});

/* ─── UNSUBSCRIBE ─── */
app.get("/unsubscribe/:key", async (req, res) => {
  const key   = sanitizeParam(req.params.key);
  const store = require("./services/emailStore");
  const users = await store.getStore();

  if (key && users[key]) {
    await store.updateUser(key, {
      optOut      : true,
      unsubscribed: true,
      unsubAt     : Date.now()
    });
    console.log(`🚫 Unsubscribed via link: ${users[key]?.email}`);
  }

  res.send(`<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"/><title>Unsubscribed</title></head>
<body style="font-family:Arial,sans-serif;text-align:center;padding:60px;background:#f4f4f4;">
  <div style="background:#fff;border-radius:8px;padding:40px;max-width:400px;margin:0 auto;">
    <h2 style="color:#8B0000;">You've been unsubscribed</h2>
    <p style="color:#666;">You will no longer receive emails from Charters Union.</p>
    <p style="color:#aaa;font-size:12px;">If this was a mistake, reply to any of our emails to re-subscribe.</p>
  </div>
</body>
</html>`);
});

/* ─── ROOT ─── */
app.get("/", (req, res) => res.send("Email Bot running"));

app.post("/api/emails/generate", async (req, res) => {
  try {
    const body = req.body || {};
    const kind = body.kind || "followup";
    const { getIntroContent, getFollowupContent } = require("./services/contentAgent");
    const db = require("./services/db");

    let pipelineContext = body.context || {};
    if (body.title || body.subjectLine || body.previewText || body.coreAngle || body.gapKeywords) {
      pipelineContext = {
        ...pipelineContext,
        slot: {
          ...(pipelineContext.slot || {}),
          title: body.title || pipelineContext.slot?.title || "",
          subjectLine: body.subjectLine || pipelineContext.slot?.subjectLine || "",
          previewText: body.previewText || pipelineContext.slot?.previewText || "",
          coreAngle: body.coreAngle || pipelineContext.slot?.coreAngle || "",
          gapKeywords: Array.isArray(body.gapKeywords) ? body.gapKeywords : (pipelineContext.slot?.gapKeywords || []),
          primaryKeyword: body.primaryKeyword || pipelineContext.slot?.primaryKeyword || "",
          type: body.type || pipelineContext.slot?.type || "email"
        },
        calendar: {
          ...(pipelineContext.calendar || {}),
          campaignName: body.campaignName || pipelineContext.calendar?.campaignName || "",
          audienceCategory: body.audienceCategory || pipelineContext.calendar?.audienceCategory || "",
          targetLocation: body.targetLocation || pipelineContext.calendar?.targetLocation || ""
        }
      };
    }

    if (body.pipelineRunId && (!pipelineContext || !Object.keys(pipelineContext).length)) {
      const mongoDb = db.getDb();
      if (mongoDb) {
        const run = await mongoDb.collection("pipelineruns").findOne({ runId: body.pipelineRunId });
        if (run?.agentOutputs) {
          pipelineContext = {
            persona: run.agentOutputs.personaIntelligence || {},
            research: run.agentOutputs.researchIntelligence || {},
            competitor: run.agentOutputs.competitorIntelligence || {},
            blueprint: run.agentOutputs.orchestratorBlueprint || {}
          };
        }
      }
    }

    let content;
    if (kind === "intro") {
      content = await getIntroContent(
        body.name || "there",
        body.viewerLevel || "NO_ACTIVITY",
        body.email || "",
        pipelineContext
      );
    } else if (kind === "followup") {
      content = await getFollowupContent(
        body.name || "there",
        body.course || "",
        body.viewerLevel || "NO_ACTIVITY",
        body.session || 1,
        body.question || null,
        body.email || "",
        pipelineContext
      );
    } else {
      return res.status(400).json({ success: false, error: "unsupported kind" });
    }

    const emailDoc = {
      tag: content.tag || (kind === "intro" ? "INTRO" : "FOLLOWUP"),
      subject: content.subject || "",
      heading: content.heading || "",
      intro: content.intro || "",
      format: content.format || "simulation",
      simulations: Array.isArray(content.simulations) ? content.simulations : (Array.isArray(content.bullets) ? content.bullets : []),
      programDetails: content.programDetails || null,
      eventDetails: content.eventDetails || null,
      tableData: content.tableData || null,
      deadline: content.deadline || "",
      closingNotice: content.closingNotice || "",
      ctaText: content.ctaText || "Click to Register",
      ctaUrl: content.ctaUrl || "https://chartersunion.com/apply",
      stats: Array.isArray(content.stats) ? content.stats : [],
      bullets: Array.isArray(content.bullets) ? content.bullets : [],
      programs: Array.isArray(content.programs) ? content.programs : [],
      program: content.program || null,
      status: "pending",
      calendarId: body.calendarId || "",
      slotKey: body.slotKey || "",
      pipelineRunId: body.pipelineRunId || "",
      createdAt: new Date()
    };

    const responseId = `generated_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    return res.json({ success: true, id: responseId, subject: emailDoc.subject, email: emailDoc });
  } catch (err) {
    console.error("Error generating contentAgent email via API:", err?.message || err);
    return res.status(500).json({ success: false, error: "server error" });
  }
});

/* ─── SANITIZE ROUTE PARAMS ─── */
function sanitizeParam(val) {
  if (!val) return "";
  return String(val).replace(/[^a-zA-Z0-9_\-]/g, "").slice(0, 200);
}

/* ─── START ─── */
async function startServer() {
  if (runtimeStarted) return;
  runtimeStarted = true;

  await connectDB();

  try {
    const { loadTestLeadsTab } = require("./services/sheetServices");
    await loadTestLeadsTab();
  } catch (e) {
    console.log("Test Leads migrate note:", e.message);
  }

  const smtpOk = await verifyConnection();
  if (!smtpOk) {
    console.warn("⚠️  SMTP initial check timed out or failed — email bot will retry connection upon sending.");
  } else {
    console.log(`📊 Daily emails today: ${getDailyCount()}/${getEffectiveLimit()}`);
  }

  startInboundPoller();
  startReminder();

  console.log("Email campaign scheduler active — sends happen at slot times (3-stage × 2/day)");
}

const PORT = process.env.PORT || 6001;
const server = app.listen(PORT, () => {
  console.log(`✅ Email Bot running on port ${PORT}`);
  startServer();
});

/* ─── GRACEFUL SHUTDOWN ─── */
function handleShutdown(signal) {
  console.log(`\n🛑 Received ${signal}. Closing Email Bot server on port ${PORT}...`);
  closeTransporter();
  server.close(() => {
    console.log(`✅ Email Bot server on port ${PORT} closed cleanly.`);
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on("SIGTERM", () => handleShutdown("SIGTERM"));
process.on("SIGINT",  () => handleShutdown("SIGINT"));
