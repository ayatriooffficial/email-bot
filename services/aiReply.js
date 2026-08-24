require("dotenv").config();
const axios = require("axios");

const GROQ_KEY = process.env.GROQ_API_KEY;

/* ─────────────────────────────────────────
   SHARED SYSTEM PROMPT (humanization + banned phrases)
   Applied to ALL email generations via the provider router.
───────────────────────────────────────── */
const EMAIL_SYSTEM_PROMPT = [
  "You are Priya Sharma, a warm, human Admissions Counselor at Charters Union of Business.",
  "Write like a real person — warm, direct, specific, conversational. Short sentences. Contractions are fine. Never sound like a corporate brochure or an AI chatbot.",
  "NEVER use these words/phrases: \"I hope this email finds you\", \"world-class\", \"state-of-the-art\", \"cutting-edge\", \"elevate\", \"unlock\", \"seamless\", \"I am excited\", \"we look forward\", \"kindly\", \"please find attached\", \"as per our records\", \"kindly revert\", emojis, excessive exclamation marks.",
  "Ground every factual claim in the LIVE WEBSITE DATA provided. Never invent dates, fees, percentages, recruiters, or personal details about the reader."
].join("\n");

/* ─────────────────────────────────────────
   GROQ RATE LIMIT GUARD + MODEL ROTATION
   Free tier: 30 req/min, 14400 req/day (per model)
   Order: gpt-oss-20b (freshest quota, most stable for plain text)
          → gpt-oss-120b (better quality, second)
          → qwen (last resort, NO json flag — it rejects it)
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

/**
 * Groq-only leg (used as the LAST provider in the router).
 * Throws when ALL Groq models fail (router catches and moves on).
 */
async function askGroq(prompt, maxTokens = 500, json = false) {
  if (!GROQ_KEY) throw new Error("GROQ_API_KEY not set");
  if (isRateLimited()) throw new Error("Groq rate limit guard hit");

  // NOTE: we NEVER send response_format to Groq — gpt-oss models return 400
  // (json_validate_failed) on that flag. Callers parse JSON from the text.

  for (let i = 0; i < MODEL_ORDER.length; i++) {
    const model = MODEL_ORDER[i];
    try {
      const res = await axios.post(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          model,
          messages   : [{ role: "user", content: prompt }],
          max_tokens : maxTokens,
          temperature: 0.7,
        },
        {
          headers : {
            Authorization : `Bearer ${GROQ_KEY}`,
            "Content-Type": "application/json"
          },
          timeout: 30000
        }
      );
      const text = res.data.choices[0].message.content.trim();
      if (text) {
        console.log(`  [EmailBot] ✅ ${model} | ~${text.split(" ").length} tokens out`);
        return text;
      }
    } catch (err) {
      if (err.response?.status === 429) {
        console.warn(`⚠️  Groq 429 on ${model} — trying next model`);
      } else {
        console.warn(`⚠️  Groq error on ${model}: ${err.message} — trying next model`);
      }
    }
    if (i < MODEL_ORDER.length - 1) await delay(1500);
  }

  throw new Error("All Groq models failed");
}

/**
 * askAI — multi-provider for EMAIL content.
 * Gemini FIRST — it has the largest free quota (15 RPM / 250K TPM) and the
 * most reliable native JSON mode; NVIDIA/OpenRouter/Groq are fallbacks so no
 * single provider's rate limit kills a scheduled email.
 * NO fallback: throws when all fail so callers surface GENERATION FAILED.
 */
async function askAI(prompt, maxTokens = 500, options = {}) {
  const { generateBest } = require("./providerRouter");
  return generateBest(EMAIL_SYSTEM_PROMPT, prompt, {
    temperature: options.temperature ?? 0.7,
    maxTokens,
    json: options.json === true,
    caller: options.caller || "email",
    order: ["Gemini", "Gemma", "NVIDIA-GptOss", "Groq", "OpenRouter", "OpenRouter-Nemotron"],
    nvidiaModel: options.nvidiaModel || "minimaxai/minimax-m3",
    nvidiaGptOssModel: options.nvidiaGptOssModel || "openai/gpt-oss-120b",
    openRouterModel: options.openRouterModel || "google/gemma-4-26b-a4b-it:free",
    openRouterNemotronModel: options.openRouterNemotronModel || "nvidia/nemotron-3-ultra-550b-a55b:free",
    groqModel: options.groqModel || "openai/gpt-oss-120b",
  });
}

module.exports = askAI;
module.exports.askGroq = askGroq;
