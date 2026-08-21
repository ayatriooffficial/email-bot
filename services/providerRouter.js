/**
 * EMAIL-BOT PROVIDER ROUTER (lightweight)
 * Tries providers in order — Gemini → NVIDIA → OpenRouter → Groq — each with
 * its own free quota, so one provider's rate limit never kills generation.
 * NO hardcoded fallback: if all fail, throws (caller surfaces the failure).
 */
const axios = require("axios");

async function callOpenAICompat({ endpoint, headers, body, label, timeout = 25000 }) {
  const res = await axios.post(endpoint, body, { headers, timeout });
  const text = res.data?.choices?.[0]?.message?.content || "";
  if (!text.trim()) throw new Error(`${label} returned empty output`);
  console.log(`  [EmailBot] ✅ ${label} | ~${text.split(" ").length} tokens out`);
  return text;
}

async function generateBest(systemPrompt, userPrompt, options = {}) {
  const temperature = options.temperature !== undefined ? options.temperature : 0.7;
  const maxTokens = options.maxTokens || 2048;
  const json = options.json === true;
  const startedAt = Date.now();
  const callerHint = options.caller || "email";
  const order = Array.isArray(options.order) && options.order.length
    ? options.order
    : ["Gemini", "NVIDIA", "OpenRouter", "Groq"];

  const attempts = [
    {
      name: "Gemini",
      model: () => options.geminiModel || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      enabled: !!process.env.GEMINI_API_KEY,
      run: async () => {
        const { GoogleGenAI } = require("@google/genai");
        const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const model = options.geminiModel || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
        const resp = await client.models.generateContent({
          model,
          contents: userPrompt,
          config: {
            systemInstruction: systemPrompt,
            temperature,
            maxOutputTokens: maxTokens,
            ...(json ? { responseMimeType: "application/json" } : {}),
          },
        });
        const text = resp.text || "";
        if (!text.trim()) throw new Error("Gemini empty output");
        return text;
      },
    },
    {
      name: "Gemma",
      model: () => "gemma-4-31b-it",
      enabled: !!process.env.GEMINI_API_KEY,
      run: async () => {
        const { GoogleGenAI } = require("@google/genai");
        const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const resp = await client.models.generateContent({
          model: "gemma-4-31b-it",
          contents: userPrompt,
          config: {
            systemInstruction: systemPrompt,
            temperature,
            maxOutputTokens: maxTokens,
            ...(json ? { responseMimeType: "application/json" } : {}),
          },
        });
        const text = resp.text || "";
        if (!text.trim()) throw new Error("Gemma empty output");
        return text;
      },
    },
    {
      name: "NVIDIA-GptOss",
      model: () => options.nvidiaGptOssModel || "openai/gpt-oss-120b",
      enabled: !!process.env.NVIDIA_API_KEY,
      run: () => callOpenAICompat({
        endpoint: "https://integrate.api.nvidia.com/v1/chat/completions",
        headers: { Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`, "Content-Type": "application/json" },
        body: {
          model: options.nvidiaGptOssModel || "openai/gpt-oss-120b",
          messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
          temperature, max_tokens: maxTokens,
          ...(json ? { response_format: { type: "json_object" } } : {}),
        },
        label: `NVIDIA gpt-oss-120b`,
      }),
    },
    {
      name: "OpenRouter",
      model: () => options.openRouterModel || "google/gemma-4-26b-a4b-it:free",
      enabled: !!process.env.OPENROUTER_API_KEY,
      run: async () => {
        const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://accountiq.app",
            "X-Title": "AccountIQ Content Intelligence",
          },
          body: JSON.stringify({
            model: options.openRouterModel || "google/gemma-4-26b-a4b-it:free",
            messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
            temperature, max_tokens: maxTokens,
            // NOTE: no response_format — free OpenRouter models reject it.
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (!res.ok) throw new Error(`OpenRouter ${res.status}`);
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content || "";
        if (!text.trim()) throw new Error("OpenRouter empty output");
        return text;
      },
    },
    {
      name: "OpenRouter-Nemotron",
      model: () => options.openRouterNemotronModel || "nvidia/nemotron-3-ultra-550b-a55b:free",
      enabled: !!process.env.OPENROUTER_API_KEY,
      run: async () => {
        const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://accountiq.app",
            "X-Title": "AccountIQ Content Intelligence",
          },
          body: JSON.stringify({
            model: options.openRouterNemotronModel || "nvidia/nemotron-3-ultra-550b-a55b:free",
            messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
            temperature, max_tokens: maxTokens,
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (!res.ok) throw new Error(`OpenRouter-Nemotron ${res.status}`);
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content || "";
        if (!text.trim()) throw new Error("OpenRouter-Nemotron empty output");
        return text;
      },
    },
    {
      name: "Groq",
      model: () => "gpt-oss-20b/120b/qwen",
      enabled: !!process.env.GROQ_API_KEY,
      run: async () => {
        const { askGroq } = require("./aiReply");
        return askGroq(userPrompt, maxTokens, json);
      },
    },
  ];

  console.log(`\n  [EmailBot Router] 🔀 ${callerHint} — starting provider chain (order: ${order.join(" → ")}, json=${json}, maxTokens=${maxTokens})`);

  const byName = Object.fromEntries(attempts.map(a => [a.name, a]));

  let lastErr = null;
  for (const name of order) {
    const a = byName[name];
    if (!a) {
      console.warn(`  [EmailBot Router] ❓ ${name} — unknown provider, skipping`);
      continue;
    }
    if (!a.enabled) {
      console.log(`  [EmailBot Router] ⏭️  ${a.name} — SKIPPED (no API key in env)`);
      continue;
    }
    const t0 = Date.now();
    console.log(`  [EmailBot Router] 🚀 ${a.name} (${a.model()}) — trying...`);
    try {
      const text = await a.run();
      const elapsed = Date.now() - t0;
      if (text && text.trim()) {
        console.log(`  [EmailBot Router] ✅ ${a.name} (${a.model()}) | ~${text.split(" ").length} tokens out | ${elapsed}ms`);
        console.log(`  [EmailBot Router] ✔ DONE — ${callerHint} answered by ${a.name} in ${Date.now() - startedAt}ms total`);
        return text;
      }
      lastErr = new Error(`${a.name} empty`);
      console.warn(`  [EmailBot Router] ⚠️ ${a.name} — EMPTY output after ${elapsed}ms — trying next...`);
    } catch (err) {
      lastErr = err;
      const elapsed = Date.now() - t0;
      console.warn(`  [EmailBot Router] ⚠️ ${a.name} — FAILED after ${elapsed}ms: ${String(err.message).split("\n")[0]} — trying next...`);
    }
  }

  const totalMs = Date.now() - startedAt;
  console.error(`  [EmailBot Router] ❌ ALL providers failed for ${callerHint} after ${totalMs}ms. Last: ${lastErr?.message || "unknown"}`);
  throw new Error(`All email AI providers failed (${callerHint}): ${lastErr?.message || "none configured"}`);
}

module.exports = { generateBest };
