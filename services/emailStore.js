const fs   = require("fs");
const { isEnabled, getDb } = require("./db");

const FILE = "./emailStore.json";

/* ─────────────────────────────────────────
   EMAIL STORE (MongoDB with local JSON fallback)
   Key: email normalized → user_gmail_com
───────────────────────────────────────── */

function normalizeEmail(email) {
  return String(email || "").toLowerCase().trim();
}

function toKey(email) {
  return normalizeEmail(email).replace(/[@.]/g, "_");
}

// In-memory cache to reduce disk reads for JSON fallback
let _cache = null;
let _cacheTime = 0;
const CACHE_TTL = 2000; // 2 seconds

function loadLocal() {
  const now = Date.now();
  if (_cache && (now - _cacheTime) < CACHE_TTL) return _cache;

  if (!fs.existsSync(FILE)) {
    fs.writeFileSync(FILE, "{}");
    _cache = {};
    _cacheTime = now;
    return {};
  }
  try {
    _cache = JSON.parse(fs.readFileSync(FILE));
    _cacheTime = now;
    return _cache;
  } catch (_) {
    return _cache || {};
  }
}

// Atomic write — write to temp file then rename
function saveLocal(data) {
  const tmp = FILE + ".tmp";
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, FILE);
    _cache = data;
    _cacheTime = Date.now();
  } catch (err) {
    console.error("emailStore save error:", err.message);
    try { fs.unlinkSync(tmp); } catch (_) {}
  }
}

async function getStore() {
  if (isEnabled()) {
    try {
      const db = getDb();
      const docs = await db.collection("campaign_state").find({}).toArray();
      const store = {};
      for (const doc of docs) {
        const { _id, ...data } = doc;
        store[_id] = data;
      }
      return store;
    } catch (err) {
      console.error("MongoDB getStore error, falling back to local JSON:", err.message);
    }
  }
  return loadLocal();
}

async function getUser(key) {
  if (isEnabled()) {
    try {
      const db = getDb();
      const doc = await db.collection("campaign_state").findOne({ _id: key });
      if (doc) {
        const { _id, ...data } = doc;
        return data;
      }
      return null;
    } catch (err) {
      console.error("MongoDB getUser error, falling back to local JSON:", err.message);
    }
  }
  return loadLocal()[key] || null;
}

async function setUser(key, data) {
  if (isEnabled()) {
    try {
      const db = getDb();
      await db.collection("campaign_state").updateOne(
        { _id: key },
        { $set: data },
        { upsert: true }
      );
      return;
    } catch (err) {
      console.error("MongoDB setUser error, falling back to local JSON:", err.message);
    }
  }
  const s = loadLocal();
  s[key] = data;
  saveLocal(s);
}

async function deleteUser(key) {
  if (isEnabled()) {
    try {
      const db = getDb();
      await db.collection("campaign_state").deleteOne({ _id: key });
      return;
    } catch (err) {
      console.error("MongoDB deleteUser error, falling back to local JSON:", err.message);
    }
  }
  const s = loadLocal();
  delete s[key];
  saveLocal(s);
}

async function findUserByEmail(email) {
  const key = toKey(email);
  const user = await getUser(key);
  return user ? key : null;
}

async function updateUser(key, data) {
  const ownKey = toKey(process.env.GMAIL_USER || "");
  if (key === ownKey) return;

  if (isEnabled()) {
    try {
      const db = getDb();
      await db.collection("campaign_state").updateOne(
        { _id: key },
        { $set: data }
      );
      return;
    } catch (err) {
      console.error("MongoDB updateUser error, falling back to local JSON:", err.message);
    }
  }
  const s = loadLocal();
  if (s[key]) {
    s[key] = { ...s[key], ...data };
    saveLocal(s);
  }
}

async function addUser(email) {
  const key = toKey(email);
  if (isEnabled()) {
    try {
      const db = getDb();
      await db.collection("campaign_state").updateOne(
        { _id: key },
        {
          $setOnInsert: {
            email,
            session: 1,
            lastSent: Date.now(),
            optOut: false
          }
        },
        { upsert: true }
      );
      return;
    } catch (err) {
      console.error("MongoDB addUser error, falling back to local JSON:", err.message);
    }
  }
  const s = loadLocal();
  if (!s[key]) {
    s[key] = { email, session: 1, lastSent: Date.now(), optOut: false };
    saveLocal(s);
  }
}

module.exports = {
  getStore, setUser, updateUser,
  deleteUser, addUser, toKey,
  normalizeEmail, findUserByEmail, getUser
};
