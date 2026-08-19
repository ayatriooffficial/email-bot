require("dotenv").config();

/**
 * websiteContext.js (email-bot)
 * Fetches the Charters Union website's LIVE data (programs, fees, placements,
 * faculty, testimonials) from the client frontend's /api/website-data endpoint
 * and builds a compact context block for email copy generation.
 */

const WEBSITE_DATA_URL = (
  process.env.WEBSITE_DATA_URL || "http://localhost:3000/api/website-data"
).replace(/\/+$/, "");

let cache = { at: 0, data: null };
const CACHE_TTL_MS = 10 * 60 * 1000;

async function fetchWebsiteData() {
  const now = Date.now();
  if (cache.data && now - cache.at < CACHE_TTL_MS) return cache.data;
  try {
    const res = await fetch(`${WEBSITE_DATA_URL}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const json = await res.json();
    cache = { at: now, data: json?.data || null };
    return cache.data;
  } catch (err) {
    return null;
  }
}

function safeStr(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}

function truncate(v, max = 800) {
  const s = safeStr(v);
  return s.length > max ? s.slice(0, max) + "…" : s;
}

function buildWebsiteContext(data) {
  if (!data) return null;
  const sections = [];

  if (data.courses?.length) {
    sections.push(`COURSES OFFERED:\n${data.courses.join(", ")}`);
  }

  if (Array.isArray(data.programs) && data.programs.length) {
    const summary = data.programs
      .map((p) => {
        const pl = p.placement || p.career_growth || {};
        return [
          `- ${p.name} (${p.id})`,
          `  Duration: ${p.duration} | Format: ${p.format}`,
          `  Fees: EMI from ${p.fees?.emi_start || "N/A"} | Scholarship: ${p.fees?.scholarship || "N/A"}`,
          `  Placement: ${pl.placement_rate || pl.promotion_rate || "N/A"} | Avg CTC: ${pl.average_ctc || "N/A"} | Range: ${pl.salary_range || "N/A"}`,
        ].join("\n");
      })
      .join("\n");
    sections.push(`PROGRAMS (from website):\n${truncate(summary)}`);
  }

  if (data.institute) sections.push(`INSTITUTE:\n${truncate(data.institute)}`);
  if (data.faculty) sections.push(`FACULTY:\n${truncate(data.faculty)}`);
  if (data.home) sections.push(`PLACEMENT HIGHLIGHTS:\n${truncate(data.home)}`);

  if (Array.isArray(data.testimonials) && data.testimonials.length) {
    const t = data.testimonials
      .slice(0, 5)
      .map((x) => `- ${x.name || "Student"}: ${x.quote || x.testimonial || x.text || ""}`)
      .join("\n");
    sections.push(`TESTIMONIALS:\n${truncate(t)}`);
  }

  if (data.admissions) sections.push(`ADMISSIONS:\n${truncate(data.admissions)}`);

  const full = sections.join("\n\n");
  return full.length > 3500 ? full.slice(0, 3500) + "…" : full;
}

async function getWebsiteContext() {
  const data = await fetchWebsiteData();
  const context = buildWebsiteContext(data);
  return context ? { context, source: "website" } : { context: null, source: "fallback" };
}

module.exports = { getWebsiteContext, fetchWebsiteData, buildWebsiteContext };
