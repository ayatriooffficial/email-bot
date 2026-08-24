/**
 * programLinks.js — per-program page + brochure + apply links.
 *
 * The site's programme pages and brochures are program-specific (from
 * Charters-Business-v1/frontend/src/data/programmes-data/*.ts). Emails must
 * link DIRECTLY to the RIGHT program's page/brochure on chartersunion.com —
 * NOT to localhost trackers or a generic /apply.
 */

const BASE_SITE = "https://chartersunion.com";

const PROGRAM_LINKS = {
  CBA: {
    id: "cba",
    slug: "certified-business-accountant",
    pageUrl: `${BASE_SITE}/certified-business-accountant`,
    applyUrl: `${BASE_SITE}/apply`,
    brochureUrl:
      "https://res.cloudinary.com/ducgcl4dg/image/upload/v1784840455/certified-business-accountant-brochure_r2gsyn.avif",
    brochureFilename: "charters-cba-brochure.avif",
    label: "CBA™ (Certified Business Accountant)"
  },
  DGM: {
    id: "dgm",
    slug: "digital-growth-&-marketing",
    pageUrl: `${BASE_SITE}/digital-growth-&-marketing`,
    applyUrl: `${BASE_SITE}/apply`,
    brochureUrl:
      "https://res.cloudinary.com/ducgcl4dg/image/upload/v1784840455/digital-growth-_-marketing-brochure_egxnfk.avif",
    brochureFilename: "charters-dgm-brochure.avif",
    label: "DGM™ (Digital Growth & Marketing)"
  },
  TBM: {
    id: "tbm",
    slug: "technology-&-business-management",
    pageUrl: `${BASE_SITE}/technology-&-business-management`,
    applyUrl: `${BASE_SITE}/apply`,
    brochureUrl:
      "https://res.cloudinary.com/ducgcl4dg/image/upload/v1784840455/charters-union-brochure_z98wkq.avif",
    brochureFilename: "charters-tbm-brochure.avif",
    label: "TBM™ (Technology & Business Management)"
  }
};

// Placement / careers page (from the sitemap)
const PLACEMENT_URL = `${BASE_SITE}/careers`;

/** Map a course string (CBA/DGM/TBM or program id/name) to a PROGRAM_LINKS key. */
function normalizeCourse(course = "CBA") {
  const c = String(course || "").toUpperCase();
  if (c.includes("DGM") || c.includes("MARKETING") || c.includes("PGDM")) return "DGM";
  if (c.includes("TBM") || c.includes("EXEC") || c.includes("TECHNOLOGY")) return "TBM";
  return "CBA";
}

/** Resolve the full per-program link config for a course. */
function getProgramLinks(course = "CBA") {
  return PROGRAM_LINKS[normalizeCourse(course)] || PROGRAM_LINKS.CBA;
}

/** Resolve the direct page URL for a course (used for the CTA button). */
function getPageUrl(course = "CBA", dest = "page") {
  const links = getProgramLinks(course);
  if (dest === "brochure") return links.brochureUrl;
  if (dest === "placement") return PLACEMENT_URL;
  if (dest === "apply") return links.applyUrl;
  return links.pageUrl;
}

/** Build a DIRECT (non-tracked) href to the right program page / brochure. */
function buildCtaHref({ course = "CBA", dest = "page", baseUrl = "", key = "" } = {}) {
  // Direct chartersunion.com link — NOT a localhost tracker.
  return getPageUrl(course, dest);
}

module.exports = { PROGRAM_LINKS, PLACEMENT_URL, getProgramLinks, getPageUrl, buildCtaHref, normalizeCourse };
