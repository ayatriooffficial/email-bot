const { MongoClient } = require("mongodb");

let client = null;
let db = null;
let enabled = false;

async function connectDB() {
  if (db) return db;

  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.warn("⚠️ MONGO_URI is not defined in .env. Falling back to local JSON file storage.");
    enabled = false;
    return null;
  }

  try {
    client = new MongoClient(uri);
    await client.connect();
    db = client.db();
    enabled = true;
    console.log("🍃 Connected to MongoDB successfully");
    return db;
  } catch (err) {
    console.error("❌ MongoDB connection failed:", err.message);
    console.warn("⚠️ Falling back to local JSON file storage.");
    enabled = false;
    db = null;
    client = null;
    return null;
  }
}

function getDb() {
  return db;
}

function isEnabled() {
  return enabled && db !== null;
}

module.exports = {
  connectDB,
  getDb,
  isEnabled
};
