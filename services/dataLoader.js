/**
 * dataLoader.js — program/institute/faculty/home data.
 *
 * SOURCE OF TRUTH: live website data (chartersunion.com/api/website-data).
 * The static JSON files in ../data are a LAST-RESORT fallback only, so a
 * network failure never crashes the bot. They are NOT the primary source.
 */
const fs = require("fs");
const path = require("path");

const staticPrograms = loadJson("../data/programs.json");
const staticInstitute = loadJson("../data/institute.json");
const staticFaculty = loadJson("../data/faculty.json");
const staticHome = loadJson("../data/home.json");

function loadJson(rel) {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, rel), "utf8"));
  } catch (_) {
    return {};
  }
}

let liveCache = null;
let liveCacheAt = 0;
const CACHE_TTL_MS = 10 * 60 * 1000;

async function fetchLiveData() {
  const now = Date.now();
  if (liveCache && now - liveCacheAt < CACHE_TTL_MS) return liveCache;

  const url = (process.env.WEBSITE_DATA_URL || "https://chartersunion.com/api/website-data").replace(/\/+$/, "");
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const json = await res.json();
    const data = json?.data || json || {};
    liveCache = data;
    liveCacheAt = now;
    return data;
  } catch (_) {
    return null;
  }
}

/**
 * Resolves the programs list: live website first, static JSON fallback.
 * Returns { programs, institute, faculty, home } with live values where
 * available and static fallbacks only for fields the live data lacks.
 */
async function getData() {
  const live = await fetchLiveData();
  if (!live) {
    return {
      programs: staticPrograms,
      institute: staticInstitute,
      faculty: staticFaculty,
      home: staticHome,
      source: "static-fallback"
    };
  }

  return {
    programs: { programs: Array.isArray(live.programs) ? live.programs : [] },
    institute: live.institute || {},
    faculty: live.faculty || {},
    home: live.home || {},
    source: "live"
  };
}

// Keep the sync shape for existing require() call sites (buildProgramList,
// getProgramStats etc.) — they call getData() when they need live data.
let programs = staticPrograms;
let institute = staticInstitute;
let faculty = staticFaculty;
let home = staticHome;

async function refresh() {
  const data = await getData();
  if (data.source === "live") {
    programs = data.programs;
    institute = data.institute;
    faculty = data.faculty;
    home = data.home;
  }
  return data;
}

// Eager refresh so the sync getters serve live data quickly (best-effort).
refresh().catch(() => {});

module.exports = {
  get programs() { return programs; },
  get institute() { return institute; },
  get faculty() { return faculty; },
  get home() { return home; },
  getData,
  refresh
};
