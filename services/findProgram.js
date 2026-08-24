const dataLoader = require("./dataLoader");

/**
 * Finds a program by keyword. Uses LIVE website data first (via dataLoader),
 * falling back to the static JSON only if live data is unavailable.
 * Returns a program object or null.
 */
function findProgram(text) {
  const q = (text || "").toLowerCase();
  if (!q) return null;

  const allPrograms = dataLoader.programs?.programs || [];

  // Check Executive/TBM first — it also contains "mba"-adjacent terms
  if (
    q.includes("executive") ||
    q.includes("product growth") ||
    q.includes("working professional") ||
    q.includes("executive mba") ||
    q.includes("emba") ||
    q.includes("tbm") ||
    q.includes("technology & business") ||
    q.includes("technology and business") ||
    q.includes("tech & business")
  ) return allPrograms.find(p => p.id === "tbm") || allPrograms.find(p => p.id === "executive") || null;

  // DGM / PGDM
  if (
    q.includes("pgdm") ||
    q.includes("post graduate diploma") ||
    q.includes("postgraduate diploma") ||
    q.includes("dgm") ||
    q.includes("digital growth") ||
    q.includes("digital marketing") ||
    q.includes("marketing")
  ) return allPrograms.find(p => p.id === "dgm") || allPrograms.find(p => p.id === "pgdm") || null;

  // CBA / MBA / Accounting — prefer the real CBA entry when the query is CBA/accounting
  if (
    q.includes("cba") ||
    q.includes("account") ||
    q.includes("certified business accountant") ||
    q.includes("mba") ||
    q.includes("master of business") ||
    q.includes("masters in business") ||
    q.includes("business administration")
  ) {
    if (q.includes("cba") || q.includes("account") || q.includes("certified business")) {
      return allPrograms.find(p => p.id === "cba") || allPrograms.find(p => p.id === "mba") || null;
    }
    return allPrograms.find(p => p.id === "mba") || allPrograms.find(p => p.id === "cba") || null;
  }

  return null;
}

module.exports = findProgram;
