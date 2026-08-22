const fs = require("fs");
const { isEnabled, getDb } = require("./db");
const FILE = "./emailEngagement.json";
const { updateEmailScore, updateEmailEngagement } = require("./sheetServices");

let cache = null;
let cacheTime = 0;
const CACHE_TTL = 2000;
const OPEN_DEBOUNCE_MS = 5 * 60 * 1000;

/* ─────────────────────────────────────────
   EMAIL ENGAGEMENT TRACKER (MongoDB with local JSON fallback)
───────────────────────────────────────── */

function loadLocal() {
  const now = Date.now();
  if (cache && (now - cacheTime) < CACHE_TTL) return cache;

  if (!fs.existsSync(FILE)) {
    fs.writeFileSync(FILE, "{}");
    cache = {};
    cacheTime = now;
    return cache;
  }

  try {
    cache = JSON.parse(fs.readFileSync(FILE));
    cacheTime = now;
    return cache;
  } catch (_) {
    return cache || {};
  }
}

function saveLocal(data) {
  const tmp = `${FILE}.tmp`;

  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, FILE);
    cache = data;
    cacheTime = Date.now();
  } catch (err) {
    console.error("emailTracker save error:", err.message);
    try { fs.unlinkSync(tmp); } catch (_) {}
  }
}

async function init(key) {
  if (isEnabled()) {
    try {
      const db = getDb();
      let user = await db.collection("engagement").findOne({ _id: key });
      if (!user) {
        user = {
          _id: key,
          session: 1,
          opened: false,
          replied: false,
          clicked: false,
          score: 0,
          finalScore: 0,
          level: "COLD",
          openCount: 0,
          clickCount: 0
        };
        await db.collection("engagement").insertOne(user);
      }
      return { user };
    } catch (err) {
      console.error("MongoDB init tracker error, falling back to local JSON:", err.message);
    }
  }

  // Local JSON fallback
  const data = loadLocal();
  if (!data[key]) {
    data[key] = {
      session: 1,
      opened: false,
      replied: false,
      clicked: false,
      score: 0,
      finalScore: 0,
      level: "COLD",
      openCount: 0,
      clickCount: 0
    };
    saveLocal(data);
  }
  return { user: data[key], localData: data };
}

async function trackOpen(key, meta = {}) {
  const { user, localData } = await init(key);
  const now = Date.now();
  const shouldCount = !user.lastOpenAt || (now - user.lastOpenAt) > OPEN_DEBOUNCE_MS;

  const updates = {
    opened: true,
    firstOpenAt: user.firstOpenAt || now,
    lastOpenAt: now,
    lastOpenIp: meta.ip || user.lastOpenIp || null,
    lastOpenUserAgent: meta.userAgent || user.lastOpenUserAgent || null,
    lastOpenSource: meta.source || user.lastOpenSource || "pixel"
  };

  if (shouldCount) {
    updates.openCount = (user.openCount || 0) + 1;
  }

  if (isEnabled()) {
    try {
      const db = getDb();
      await db.collection("engagement").updateOne(
        { _id: key },
        { $set: updates }
      );
    } catch (err) {
      console.error("MongoDB trackOpen error, falling back to local JSON:", err.message);
      const local = localData || loadLocal();
      Object.assign(local[key], updates);
      saveLocal(local);
    }
  } else {
    Object.assign(localData[key], updates);
    saveLocal(localData);
  }

  const finalOpenCount = shouldCount ? (user.openCount || 0) + 1 : (user.openCount || 0);
  console.log(`EMAIL OPEN: ${key} (total opens: ${finalOpenCount})`);

  updateEmailEngagement(key, { opened: true, neverEngaged: false }).catch(err => {
    console.error("Failed to update email open in Google Sheet:", err.message);
  });
}

async function trackReply(key) {
  const { user, localData } = await init(key);

  if (!user.replied) {
    const updates = {
      replied: true,
      repliedAt: Date.now()
    };

    if (isEnabled()) {
      try {
        const db = getDb();
        await db.collection("engagement").updateOne(
          { _id: key },
          { $set: updates }
        );
      } catch (err) {
        console.error("MongoDB trackReply error, falling back to local JSON:", err.message);
        const local = localData || loadLocal();
        Object.assign(local[key], updates);
        saveLocal(local);
      }
    } else {
      Object.assign(localData[key], updates);
      saveLocal(localData);
    }
    console.log("EMAIL REPLY:", key);
  }

  updateEmailEngagement(key, { replied: true, neverEngaged: false }).catch(err => {
    console.error("Failed to update email reply in Google Sheet:", err.message);
  });
}

async function trackClick(key) {
  const { user, localData } = await init(key);
  const updates = {
    clickCount: (user.clickCount || 0) + 1,
    clicked: true,
    lastClickAt: Date.now()
  };

  if (isEnabled()) {
    try {
      const db = getDb();
      await db.collection("engagement").updateOne(
        { _id: key },
        { $set: updates }
      );
    } catch (err) {
      console.error("MongoDB trackClick error, falling back to local JSON:", err.message);
      const local = localData || loadLocal();
      Object.assign(local[key], updates);
      saveLocal(local);
    }
  } else {
    Object.assign(localData[key], updates);
    saveLocal(localData);
  }
  console.log(`EMAIL CLICK: ${key} (total clicks: ${updates.clickCount})`);

  updateEmailEngagement(key, { opened: true, clicked: true, neverEngaged: false }).catch(err => {
    console.error("Failed to update email click in Google Sheet:", err.message);
  });
}

async function trackCourseView(key, course) {
  const { user, localData } = await init(key);
  const updates = {
    courseViewed: true,
    courseName: course
  };

  if (isEnabled()) {
    try {
      const db = getDb();
      await db.collection("engagement").updateOne(
        { _id: key },
        { $set: updates }
      );
    } catch (err) {
      console.error("MongoDB trackCourseView error, falling back to local JSON:", err.message);
      const local = localData || loadLocal();
      Object.assign(local[key], updates);
      saveLocal(local);
    }
  } else {
    Object.assign(localData[key], updates);
    saveLocal(localData);
  }
}

async function saveLastQuestion(key, text) {
  const { user, localData } = await init(key);
  const updates = {
    lastQuestion: text,
    lastQuestionAt: Date.now()
  };

  if (isEnabled()) {
    try {
      const db = getDb();
      await db.collection("engagement").updateOne(
        { _id: key },
        { $set: updates }
      );
    } catch (err) {
      console.error("MongoDB saveLastQuestion error, falling back to local JSON:", err.message);
      const local = localData || loadLocal();
      Object.assign(local[key], updates);
      saveLocal(local);
    }
  } else {
    Object.assign(localData[key], updates);
    saveLocal(localData);
  }
}

async function completeSession(key) {
  const { user, localData } = await init(key);
  if (!user) return;

  let sessionScore = 0;
  if (user.opened) sessionScore += 11;
  if (user.replied) sessionScore += 11;
  if (user.clicked) sessionScore += 11;

  const totalScore = (user.score || 0) + sessionScore;
  const finalScore = Math.round(totalScore / 10);
  const level = finalScore >= 8 ? "HOT" : finalScore >= 5 ? "WARM" : "COLD";
  const now = Date.now();

  const updates = {
    score: totalScore,
    finalScore: finalScore,
    level: level,
    completedAt: now,
    opened: false,
    replied: false,
    clicked: false,
    lastQuestion: null,
    session: user.session < 3 ? user.session + 1 : user.session
  };

  if (isEnabled()) {
    try {
      const db = getDb();
      await db.collection("engagement").updateOne(
        { _id: key },
        { $set: updates }
      );
    } catch (err) {
      console.error("MongoDB completeSession error, falling back to local JSON:", err.message);
      const local = localData || loadLocal();
      Object.assign(local[key], updates);
      saveLocal(local);
    }
  } else {
    Object.assign(localData[key], updates);
    saveLocal(localData);
  }

  if (sessionScore > 0) {
    try {
      await updateEmailScore(key, finalScore, level);
    } catch (err) {
      console.log("Sheet score update failed:", err.message);
    }
  }

  console.log(`
EMAIL ENGAGEMENT
Key        : ${key}
Session    : ${user.session}
Opened     : ${user.opened} (${updates.openCount || user.openCount || 0}x)
Replied    : ${user.replied}
Clicked    : ${user.clicked} (${updates.clickCount || user.clickCount || 0}x)
SessionPts : ${sessionScore}
TotalScore : ${totalScore}
FinalScore : ${finalScore}/10
Level      : ${level}
------------------------`);
}

async function scoreOutOf10(key) {
  const user = await getStatus(key);
  return user?.finalScore || 0;
}

async function getStatus(key) {
  if (isEnabled()) {
    try {
      const db = getDb();
      const doc = await db.collection("engagement").findOne({ _id: key });
      return doc;
    } catch (err) {
      console.error("MongoDB getStatus error, falling back to local JSON:", err.message);
    }
  }
  return loadLocal()[key] || null;
}

module.exports = {
  trackOpen,
  trackReply,
  trackClick,
  trackCourseView,
  saveLastQuestion,
  completeSession,
  getStatus,
  scoreOutOf10
};
