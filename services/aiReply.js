require("dotenv").config();
const axios = require("axios");

const GROQ_KEY = process.env.GROQ_API_KEY;

/* ─────────────────────────────────────────
   GROQ RATE LIMIT GUARD + MODEL ROTATION
   Free tier: 30 req/min, 14400 req/day (per model)
   Order: gpt-oss-20b (freshest quota, most stable for plain text)
          → gpt-oss-120b (better quality, second)
          → qwen (last resort, NO json flag — it rejects it)
   Delay between model switches keeps us under the per-minute cap.
───────────────────────────────────────── */
let reqCount   = 0;
let windowStart = Date.now();
const MAX_REQ_PER_MIN = 28; // stay under 30 limit

const MODEL_ORDER = [
  "openai/gpt-oss-20b",
  "openai/gpt-oss-120b",
  "qwen/qwen3.6-27b",
];

function isRateLimited() {
  const now = Date.now();
  if (now - windowStart > 60000) {
    // New minute window — reset
    reqCount    = 0;
    windowStart = now;
  }
  if (reqCount >= MAX_REQ_PER_MIN) {
    console.warn(`⚠️  Groq rate limit guard: ${reqCount} req this minute — skipping AI call`);
    return true;
  }
  reqCount++;
  return false;
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function askAI(prompt, maxTokens = 500) {
  if (!GROQ_KEY) return null;

  // Rate limit guard — return null so fallback static content is used
  if (isRateLimited()) return null;

  // Try each model in order; on failure wait ~1.5s and try the next.
  for (let i = 0; i < MODEL_ORDER.length; i++) {
    const model = MODEL_ORDER[i];
    try {
      const res = await axios.post(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          model,
          messages   : [{ role: "user", content: prompt }],
          max_tokens : maxTokens,
          temperature: 0.7
        },
        {
          headers : {
            Authorization : `Bearer ${GROQ_KEY}`,
            "Content-Type": "application/json"
          },
          timeout: 30000  // 30s timeout — allow generation to complete
        }
      );
      const text = res.data.choices[0].message.content.trim();
      if (text) {
        console.log(`  [EmailBot] ✅ ${model} | ~${text.split(" ").length} tokens out`);
        return text;
      }
    } catch (err) {
      // 429 = rate limited by Groq
      if (err.response?.status === 429) {
        console.warn(`⚠️  Groq 429 on ${model} — trying next model`);
      } else {
        console.warn(`⚠️  Groq error on ${model}: ${err.message} — trying next model`);
      }
    }
    if (i < MODEL_ORDER.length - 1) await delay(1500); // cooldown between models
  }

  console.warn("⚠️  All Groq models failed — using fallback");
  return null;
}

module.exports = askAI;