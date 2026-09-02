const BASE_URL = process.env.BASE_URL || "http://localhost:6001";
const WEBSITE_BASE_URL = process.env.WEBSITE_BASE_URL || "https://chartersunion.com";
const HELPLINE_PHONE = process.env.HELPLINE_PHONE || "+91 9836465083";
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || "admissions@chartersunion.com";

const SOCIAL_LINKS = [
  {
    label: "LinkedIn",
    icon: "https://cdn-icons-png.flaticon.com/24/733/733561.png",
    href: "https://linkedin.com/company/charters-union"
  },
  {
    label: "Instagram",
    icon: "https://cdn-icons-png.flaticon.com/24/733/733558.png",
    href: "https://instagram.com/chartersunion"
  },
  {
    label: "YouTube",
    icon: "https://cdn-icons-png.flaticon.com/24/733/733646.png",
    href: "https://youtube.com/@chartersunion"
  }
];

function esc(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const BOLD_KEYWORDS = [
  "Charters Union of Business", "Charters Union", "CBA™", "DGM™", "TBM™", "CBA", "DGM", "TBM",
  "Certified Business Accountant", "Digital Growth & Marketing", "Technology & Business Management",
  "AI Career Engine", "experiential learning", "hands-on simulations", "real-world simulations",
  "100% In-Class Paid Internships", "in-class paid internships", "in-class paid internship",
  "SAP S/4HANA", "TallyPrime", "GST", "TDS", "GA4", "Meta", "Google Ads", "ROAS",
  "KPMG", "PwC", "EY", "Deloitte", "Saudi Aramco", "₹5,555", "₹16,000",
  "No-Cost EMI", "scholarship", "Scholarship", "success fee", "Success Fee",
  "97.7%", "92%", "98%", "95%", "placement rate", "Placement Rate",
  "26.5 LPA", "24.5 LPA", "38.5 LPA", "CTC", "salary jump", "Salary Jump",
  "7 countries", "7 Countries", "3.05x", "3.05X", "KVS"
];

function boldKeywords(text) {
  if (!text) return text;
  let out = String(text);
  // Longest-first so "100% In-Class Paid Internships" wins over the shorter
  // "in-class paid internships" and both don't get half-bolded.
  const sorted = [...BOLD_KEYWORDS].sort((a, b) => b.length - a.length);
  for (const kw of sorted) {
    const needsWordBoundary = kw.replace(/[^a-zA-Z0-9]/g, "").length <= 4;
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Don't match inside/adjacent to an existing **bold** or *bold* span.
    const pattern = needsWordBoundary ? `(?<![\\w*])${escaped}(?![\\w*])` : escaped;
    const re = new RegExp(`(?<![\\w*])${pattern}(?![\\w*])`, "gi");
    out = out.replace(re, (m) => {
      const clean = m.trim();
      if (!clean) return m;
      return `**${clean}**`;
    });
  }
  out = out.replace(/\*\*(\*+)/g, "**").replace(/(\*+)\*\*/g, "**");
  return out;
}

function formatRichText(text) {
  const bolded = boldKeywords(text);
  const parts = String(bolded || "").split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);

  return parts.map(part => {
    if (/^\*\*[^*]+\*\*$/.test(part)) {
      return `<strong>${esc(part.slice(2, -2))}</strong>`;
    }
    if (/^\*[^*]+\*$/.test(part)) {
      return `<strong>${esc(part.slice(1, -1))}</strong>`;
    }
    return esc(part);
  }).join("");
}

function pixel(key, baseUrl) {
  return `<img src="${(baseUrl || BASE_URL)}/img/${key}" width="1" height="1" style="display:none;" alt=""/>`;
}

function baseWrapper(title, bannerImg, innerHtml, key = "", baseUrl = BASE_URL) {
  const unsubLink = `${baseUrl}/unsubscribe/${key || ""}`;
  const applyUrl = `${baseUrl}/a/${key || ""}`;

  const bannerHtml = `
  <tr>
    <td style="padding:0;line-height:0;border-bottom:2px solid #b01b2e;">
      <img src="cid:charters_hero" alt="Charters Union" style="display:block;width:100%;max-width:600px;height:auto;border:0;">
    </td>
  </tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f0f2f5;font-family:Arial,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f0f2f5;padding:24px 0;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 3px 12px rgba(0,0,0,0.07);border:1px solid #e1e4e8;max-width:600px;width:100%;">
        ${bannerHtml}
        <tr>
          <td style="padding:28px 32px 24px;color:#24292e;font-size:15px;line-height:1.65;">
            ${innerHtml}
          </td>
        </tr>
        <tr>
          <td style="padding:0 32px;">
            <hr style="border:none;border-top:1px solid #e1e4e8;margin:0;">
          </td>
        </tr>
        <tr>
          <td style="padding:22px 32px;text-align:center;background:#f8f9fa;">
            <p style="margin:0 0 8px;font-size:13px;color:#586069;font-weight:bold;">Charters Union</p>
            <p style="margin:0 0 10px;font-size:12px;color:#6a737d;">
              <a href="${applyUrl}" style="color:#586069;text-decoration:none;margin:0 6px;">CBA™ Accounting</a> |
              <a href="${applyUrl}" style="color:#586069;text-decoration:none;margin:0 6px;">DGM™ Digital Growth</a> |
              <a href="${applyUrl}" style="color:#586069;text-decoration:none;margin:0 6px;">TBM™ Management</a>
            </p>
            <p style="margin:0 0 10px;font-size:11px;color:#6a737d;">
              Global Immersion: India · USA · Canada · Dubai · Saudi Arabia · Qatar · Singapore
            </p>
            <p style="margin:0;font-size:11px;color:#959da5;">
              © 2026 Charters Union. All Rights Reserved.<br/>
              <a href="${unsubLink}" style="color:#959da5;text-decoration:underline;">Unsubscribe</a> | 
              <a href="${WEBSITE_BASE_URL}/privacy-policy" style="color:#959da5;text-decoration:underline;">Privacy Policy</a>
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
${pixel(key, baseUrl)}
</body>
</html>`;
}

/* ======================================================================
   FORMAT 1: LIVE SIMULATIONS & PRACTICAL CURRICULUM (Ref: Image 1)
====================================================================== */
function renderSimulationEmail({ name = "Student", course = "CBA", key = "", baseUrl = BASE_URL }) {
  const applyUrl = `${baseUrl}/a/${key}`;
  const bannerImg = "https://res.cloudinary.com/ducgcl4dg/image/upload/v1784609214/Charters-classroom_g8znqy.avif";

  const isDGM = String(course).toUpperCase().includes("DGM") || String(course).toUpperCase().includes("MARKETING");

  const programName = isDGM ? "Digital Growth & Marketing (DGM™)" : "Certified Business Accountant (CBA™ / MBA)";
  const feeInfo = "Flexible No-Cost EMI options available";
  const scholarshipInfo = "Round 1 Merit Scholarships Available";

  const simulations = isDGM ? [
    "<strong>Performance Advertising:</strong> Run live Meta & Google ad campaigns with real budgets & ROAS targets",
    "<strong>AI Marketing Automations:</strong> Build automated content engines & full-funnel lead tracking workflows",
    "<strong>Search Engine Optimization:</strong> Conduct enterprise technical SEO audits & programmatic ranking",
    "<strong>Data Analytics & Storytelling:</strong> Analyze customer retention & acquisition in Mixpanel & GA4",
    "<strong>Global Brand Strategy:</strong> Grow revenue and market share for high-growth tech brands in 7 countries"
  ] : [
    "<strong>Corporate Accounting & ERP:</strong> Run end-to-end ledger closing in SAP S/4HANA & TallyPrime",
    "<strong>Tax Compliance & Return Filing:</strong> Live corporate GST filing, TDS reconciliations & audit defense",
    "<strong>Financial Modelling & Valuation:</strong> Build dynamic 3-statement models, DCF & M&A valuations",
    "<strong>Global Financial Operations:</strong> Process cross-border AP/AR for MNC clients across 7 countries",
    "<strong>Corporate Communication:</strong> Master boardroom presentations, 1:1 negotiation & English interviews"
  ];

  const simulationItems = simulations.map((s, idx) => `
    <li style="margin-bottom:8px;line-height:1.5;color:#24292e;">
      ${idx + 1}. ${s}
    </li>
  `).join("");

  const recruiters = isDGM ? "Google, Meta Partners, Amazon, Flipkart, Zomato, and GrowthX" : "Bain & Company, Goldman Sachs, KPMG, PwC, Saudi Aramco, EY, and Deloitte";

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;color:#24292e;">Dear ${esc(name)},</p>
    
    <p style="margin:0 0 14px;font-size:15px;color:#24292e;line-height:1.6;">
      We are excited to announce that admissions are now open for the <strong>${esc(programName)}</strong>, where students bridge the 3-year college degree gap through hands-on learning and gain the clarity needed to secure high-growth corporate careers.
    </p>

    <p style="margin:0 0 18px;font-size:15px;color:#24292e;line-height:1.6;">
      Open to final-year students and fresh graduates, the program offers an opportunity to build real-world competency through <strong>guided sessions</strong>, <strong>in-class paid internships</strong>, and <strong>practical insights from industry mentors</strong> associated with companies like <strong>${recruiters}</strong>.
    </p>

    <p style="margin:20px 0 10px;font-size:15px;font-weight:bold;color:#111;text-decoration:underline;">
      <u>Experience Careers Through Live Simulations:</u>
    </p>

    <ol style="margin:8px 0 20px;padding-left:18px;list-style:none;">
      ${simulationItems}
    </ol>

    <p style="margin:20px 0 10px;font-size:15px;font-weight:bold;color:#111;text-decoration:underline;">
      <u>Programme Details:</u>
    </p>

    <div style="margin:8px 0 22px;font-size:14px;color:#333;line-height:1.8;background:#fbfbfb;padding:14px 18px;border-radius:6px;border:1px solid #eaeaea;">
      <strong>Duration:</strong> 7 Months (3 Months Foundation + 4 Months In-Class Paid Internship)<br/>
      <strong>Mode:</strong> In-Class (Kolkata Hub) / Hybrid (Live Supervised Labs)<br/>
      <strong>Eligibility:</strong> Final-Year Students / Graduates / Working Professionals<br/>
      <strong>Fee & Financing:</strong> ${feeInfo} | Scholarship: ${scholarshipInfo}
    </div>

    <div style="text-align:center;margin:28px 0 24px;">
      <a href="${applyUrl}" style="display:inline-block;padding:12px 36px;background:#ffffff;border:2px solid #d93025;color:#d93025;font-weight:bold;font-size:15px;text-decoration:none;border-radius:4px;letter-spacing:0.3px;">
        Click to Register
      </a>
    </div>

    <p style="margin:20px 0 8px;font-size:13px;color:#586069;line-height:1.5;">
      For any queries, please reach out to us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#d93025;text-decoration:underline;">${SUPPORT_EMAIL}</a> or call <strong style="color:#d93025;">${HELPLINE_PHONE}</strong>.
    </p>

    <p style="margin:20px 0 0;font-size:14px;color:#24292e;">
      Warm regards,<br/>
      <strong>Charters Union</strong>
    </p>
  `;

  return baseWrapper(`${programName} — Live Simulation & Admissions`, bannerImg, bodyHtml, key, baseUrl);
}

/* ======================================================================
   FORMAT 2: 3 DAYS TO GO / URGENCY & DEADLINE (Ref: Image 2)
====================================================================== */
function renderUrgencyEmail({ name = "Student", course = "CBA", key = "", baseUrl = BASE_URL }) {
  const applyUrl = `${baseUrl}/a/${key}`;
  const bannerImg = "https://res.cloudinary.com/ducgcl4dg/image/upload/v1784609214/Charters-classroom_g8znqy.avif";

  const isDGM = String(course).toUpperCase().includes("DGM");
  const programTitle = isDGM ? "Digital Growth & Marketing (DGM™)" : "Certified Business Accountant (CBA™)";

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;color:#24292e;">Dear ${esc(name)},</p>
    
    <p style="margin:0 0 16px;font-size:15px;color:#24292e;line-height:1.6;">
      Only <strong>3 days left</strong> to complete your priority application for Round 1 admissions to the <strong>Charters Union Career Programs</strong>.
    </p>

    <p style="margin:0 0 10px;font-size:15px;font-weight:bold;color:#111;">
      Round 1 applicants benefit from:
    </p>
    <ul style="margin:0 0 18px;padding-left:20px;line-height:1.6;color:#333;">
      <li style="margin-bottom:6px;"><strong>Priority consideration</strong> in the placement & corporate allocation process</li>
      <li style="margin-bottom:6px;">Access to <strong>exclusive scholarship opportunities</strong> for Round 1 intake</li>
      <li style="margin-bottom:6px;">Zero-risk priority seat booking</li>
    </ul>

    <p style="margin:20px 0 10px;font-size:15px;font-weight:bold;color:#111;">
      Here's what makes our programmes stand out:
    </p>
    <ul style="margin:0 0 20px;padding-left:20px;line-height:1.6;color:#333;">
      <li style="margin-bottom:6px;">Real-world learning from <strong>top 1% CA/CMA/CFA leaders and Fortune 500 CXOs</strong>.</li>
      <li style="margin-bottom:6px;"><strong>100% In-Class Paid Internships</strong> with top global firms like <strong>KPMG, Deloitte, Saudi Aramco, Google Partners</strong> from Month 4.</li>
      <li style="margin-bottom:6px;"><strong>AI Career Engine</strong> tracking your interview-readiness score week-by-week.</li>
      <li style="margin-bottom:6px;">Global exposure and live project immersions across <strong>7 countries</strong>.</li>
    </ul>

    <p style="margin:20px 0 10px;font-size:15px;font-weight:bold;color:#111;">
      Explore our programmes:
    </p>
    <ul style="margin:0 0 20px;padding-left:20px;line-height:1.8;color:#333;">
      <li>Certified Business Accountant (CBA™): <a href="${applyUrl}" style="color:#d93025;text-decoration:underline;font-weight:bold;">Learn more</a></li>
      <li>Digital Growth & Marketing (DGM™): <a href="${applyUrl}" style="color:#d93025;text-decoration:underline;font-weight:bold;">Learn more</a></li>
      <li>Technology & Business Management (TBM™): <a href="${applyUrl}" style="color:#d93025;text-decoration:underline;font-weight:bold;">Learn more</a></li>
    </ul>

    <p style="margin:22px 0 6px;font-size:14px;color:#111;font-weight:bold;">
      Application deadline: <span style="color:#d93025;">Upcoming Batch (Strict Deadline)</span>
    </p>

    <div style="text-align:center;margin:28px 0 24px;">
      <a href="${applyUrl}" style="display:inline-block;padding:12px 36px;background:#ffffff;border:2px solid #d93025;color:#d93025;font-weight:bold;font-size:15px;text-decoration:none;border-radius:4px;letter-spacing:0.3px;">
        Submit Your Application Now
      </a>
    </div>

    <p style="margin:20px 0 8px;font-size:13px;color:#586069;line-height:1.5;">
      For any queries, please reach out to us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#d93025;text-decoration:underline;">${SUPPORT_EMAIL}</a> or call <strong style="color:#d93025;">${HELPLINE_PHONE}</strong>.
    </p>
  `;

  return baseWrapper("3 DAYS TO GO — Charters Union Round 1 Deadline", bannerImg, bodyHtml, key, baseUrl);
}

/* ======================================================================
   FORMAT 3: OUTCLASS LEARNING & MENTORSHIP WEBINAR (Ref: Image 3)
====================================================================== */
function renderWebinarEmail({ name = "Student", course = "CBA", key = "", baseUrl = BASE_URL }) {
  const applyUrl = `${baseUrl}/a/${key}`;
  const bannerImg = "https://res.cloudinary.com/ducgcl4dg/image/upload/v1784609214/Charters-classroom_g8znqy.avif";

  const isDGM = String(course).toUpperCase().includes("DGM");
  const programName = isDGM ? "Digital Growth & Marketing" : "Certified Business Accounting";

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;color:#24292e;">Dear ${esc(name)},</p>
    
    <p style="margin:0 0 14px;font-size:15px;color:#24292e;line-height:1.6;">
      Wondering what makes Charters Union's learning model highly industry-led and application focused?
    </p>

    <p style="margin:0 0 16px;font-size:15px;color:#24292e;line-height:1.6;">
      Join our Admissions Masterclass: <strong>How Students Build High-Paying Corporate Careers Outside the Traditional Classroom</strong>, to get a deep overview of our curriculum and how it translates into practical corporate readiness.
    </p>

    <p style="margin:0 0 18px;font-size:15px;color:#24292e;line-height:1.6;">
      <strong>Industry Mentors & Admissions Leadership</strong> will host this session. They will be joined by recent graduates placed at <strong>KPMG, PwC, Saudi Aramco, and top corporate employers</strong> earning verified high-growth CTCs.
    </p>

    <p style="margin:20px 0 10px;font-size:15px;font-weight:bold;color:#111;">
      In this session we'll cover:
    </p>
    <ul style="margin:0 0 20px;padding-left:20px;line-height:1.6;color:#333;">
      <li style="margin-bottom:6px;"><strong>In-Class Paid Internships:</strong> How students execute real corporate mandates under faculty supervision.</li>
      <li style="margin-bottom:6px;"><strong>Hands-on Simulations:</strong> Live roleplay as financial analysts, corporate controllers, and growth strategists.</li>
      <li style="margin-bottom:6px;"><strong>AI Career Engine:</strong> Real-time skill gap scoring and automated mock interviews.</li>
      <li style="margin-bottom:6px;"><strong>Global Immersions:</strong> International projects and recruiter networks across 7 countries.</li>
    </ul>

    <div style="margin:16px 0 22px;font-size:14px;color:#333;line-height:1.8;background:#fbfbfb;padding:12px 18px;border-radius:6px;border:1px solid #eaeaea;">
      <strong>Date:</strong> Upcoming Cohort Briefing<br/>
      <strong>Time:</strong> 10:00 AM – 11:00 AM<br/>
      <strong>Platform:</strong> Campus & Live Interactive Zoom
    </div>

    <div style="text-align:center;margin:28px 0 24px;">
      <a href="${applyUrl}" style="display:inline-block;padding:12px 36px;background:#ffffff;border:2px solid #d93025;color:#d93025;font-weight:bold;font-size:15px;text-decoration:none;border-radius:4px;letter-spacing:0.3px;">
        Reserve Your Seat Now
      </a>
    </div>

    <p style="margin:20px 0 8px;font-size:13px;color:#586069;line-height:1.5;">
      For any queries, please reach out to us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#d93025;text-decoration:underline;">${SUPPORT_EMAIL}</a> or call <strong style="color:#d93025;">${HELPLINE_PHONE}</strong>.
    </p>
  `;

  return baseWrapper("How Students Learn Outside the Classroom — Charters Union", bannerImg, bodyHtml, key, baseUrl);
}

/* ======================================================================
   FORMAT 4: TABULAR COMPARISON & UPCOMING EVENTS (Ref: Image 4)
====================================================================== */
function renderTableEmail({ name = "Student", course = "CBA", key = "", baseUrl = BASE_URL }) {
  const applyUrl = `${baseUrl}/a/${key}`;
  const bannerImg = "https://res.cloudinary.com/ducgcl4dg/image/upload/v1784609214/Charters-classroom_g8znqy.avif";

  const tableRows = [
    {
      type: "Admissions Webinar",
      event: "Inside the Curriculum for CBA with CA/CMA/CFA Pathways",
      time: "Thursday, 7 PM – 8 PM",
      venue: "Live Zoom"
    },
    {
      type: "Campus Immersion",
      event: "Live ERP & Financial Modelling Lab Tour",
      time: "Saturday, 11 AM – 1 PM",
      venue: "Kolkata Campus / Zoom"
    },
    {
      type: "Career Masterclass",
      event: "Degree vs Job-Readiness: Securing Big 4 Offers",
      time: "Sunday, 11 AM – 12 PM",
      venue: "Live Zoom"
    }
  ];

  const rowsHtml = tableRows.map(row => `
    <tr>
      <td style="padding:10px 12px;border:1px solid #333;font-size:13px;color:#24292e;font-weight:bold;">${esc(row.type)}</td>
      <td style="padding:10px 12px;border:1px solid #333;font-size:13px;color:#24292e;">${esc(row.event)}</td>
      <td style="padding:10px 12px;border:1px solid #333;font-size:13px;color:#24292e;white-space:nowrap;">${esc(row.time)}</td>
      <td style="padding:10px 12px;border:1px solid #333;font-size:13px;color:#24292e;">${esc(row.venue)}</td>
      <td style="padding:10px 12px;border:1px solid #333;font-size:13px;text-align:center;">
        <a href="${applyUrl}" style="color:#d93025;font-weight:bold;text-decoration:none;">Link</a>
      </td>
    </tr>
  `).join("");

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;color:#24292e;">Dear ${esc(name)},</p>
    
    <p style="margin:0 0 14px;font-size:15px;color:#24292e;line-height:1.6;">
      <strong>Round 1 Applications for Charters Union Career Programmes are now open.</strong>
    </p>

    <p style="margin:0 0 18px;font-size:15px;color:#24292e;line-height:1.6;">
      We are excited to invite you and your parents to a series of upcoming events designed to give you a comprehensive understanding of our programs, paid internships, and placement records.
    </p>

    <div style="margin:20px 0 24px;overflow-x:auto;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #333;text-align:left;background:#ffffff;">
        <thead>
          <tr style="background:#f4f5f7;">
            <th style="padding:10px 12px;border:1px solid #333;font-size:13px;color:#111;">Event Type</th>
            <th style="padding:10px 12px;border:1px solid #333;font-size:13px;color:#111;">Event</th>
            <th style="padding:10px 12px;border:1px solid #333;font-size:13px;color:#111;">Date & Time</th>
            <th style="padding:10px 12px;border:1px solid #333;font-size:13px;color:#111;">Venue/Platform</th>
            <th style="padding:10px 12px;border:1px solid #333;font-size:13px;color:#111;text-align:center;">Registration</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>

    <p style="margin:20px 0 8px;font-size:13px;color:#586069;line-height:1.5;">
      For any queries, please reach out to us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#d93025;text-decoration:underline;">${SUPPORT_EMAIL}</a> or call <strong style="color:#d93025;">${HELPLINE_PHONE}</strong>.
    </p>

    <p style="margin:20px 0 0;font-size:14px;color:#24292e;">
      Warm regards,<br/>
      <strong>Charters Union Admissions Committee</strong>
    </p>
  `;

  return baseWrapper("Upcoming Admissions Events — Charters Union", bannerImg, bodyHtml, key, baseUrl);
}

/* ======================================================================
   RENDER EXACT APPROVED CAMPAIGN EMAIL (Masters' Union Clean B&W Style with Red Accents)
====================================================================== */
function renderCampaignEmail(campaign, { name = "Student", course = "CBA", key = "", baseUrl = BASE_URL }) {
  const { getProgramLinks, getPageUrl } = require("../services/programLinks");
  const programLinks = getProgramLinks(course || campaign.course);
  const applyUrl = campaign.ctaUrl || programLinks.pageUrl;
  const ctaText = campaign.ctaText || "Click to Register";
  const brochureUrl = campaign.brochureUrl || programLinks.brochureUrl;
  const isDGM = (course || campaign.course || campaign.tag || "").toUpperCase().includes("DGM") || (course || "").toUpperCase().includes("MARKETING");
  const programName = isDGM ? "Digital Growth & Marketing (DGM™)" : "Certified Business Accountant (CBA™ / MBA)";

  const subject = campaign.subject || "";
  const intro = campaign.intro || "";
  const heading = campaign.heading || "";
  const solution = campaign.solution || "";
  const bullets = Array.isArray(campaign.bullets) ? campaign.bullets : [];
  const simulations = Array.isArray(campaign.simulations) ? campaign.simulations : [];
  const programDetails = campaign.programDetails || null;
  const eventDetails = campaign.eventDetails || null;
  const tableData = campaign.tableData || null;
  const closingNotice = campaign.closingNotice || "";
  const format = campaign.format || "simulation";

  // Tracked links: CTA + brochure go through /a/:key and /w/:key so clicks are
  // logged (Email Seen = yes in the sheet), then 302 to the real program URL.
  // Only when no per-recipient key exists (auto-reply path) do we link DIRECT.
  const ctaDest = campaign.ctaUrl || getPageUrl(course || campaign.course, "page");
  const brochureDest = campaign.brochureUrl || getPageUrl(course || campaign.course, "brochure");
  const tracked = (path, dest) => (key ? `${String(baseUrl || BASE_URL).replace(/\/+$/, "")}/${path}/${key}?to=${encodeURIComponent(dest)}` : dest);
  const ctaHref = tracked("a", ctaDest);
  const brochureHref = tracked("w", brochureDest);
  const placementHref = getPageUrl(course || campaign.course, "placement"); // https://chartersunion.com/careers

  let middleHtml = "";

function cleanBulletText(str) {
  return String(str || "")
    .replace(/^\d+[\.\)]\s*/, "") // remove leading "1. " or "1) "
    .replace(/^(Core\s*Point\s*\d+:?|Point\s*\d+:?)\s*/i, "") // strip "Core Point 1:"
    .trim();
}

  // 1. SIMULATION (Clean Underlined Heading + Numbered List + Details)
  if (format === "simulation") {
    const rawList = simulations.length > 0 ? simulations : bullets;
    const simList = rawList.map(cleanBulletText).filter(Boolean);
    const detailsBlock = programDetails && Object.keys(programDetails).length ? `
      <p style="margin:22px 0 8px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
        <u>Programme Details:</u>
      </p>
      <div style="margin:8px 0 22px;font-size:14px;color:#222222;line-height:1.8;">
        ${programDetails?.duration ? `<div><strong>Dates:</strong> ${esc(programDetails.duration)}</div>` : ""}
        ${programDetails?.mode ? `<div><strong>Mode:</strong> ${esc(programDetails.mode)}</div>` : ""}
        ${programDetails?.eligibility ? `<div><strong>Eligibility:</strong> ${esc(programDetails.eligibility)}</div>` : ""}
        ${programDetails?.feeFinancing ? `<div><strong>Fee:</strong> ${esc(programDetails.feeFinancing)}</div>` : ""}
        ${programDetails?.scholarship ? `<div><strong>Scholarship:</strong> ${esc(programDetails.scholarship)}</div>` : ""}
      </div>
    ` : "";

    middleHtml = `
      ${heading ? `
        <p style="margin:22px 0 10px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
          <u>${esc(heading)}</u>
        </p>
      ` : ""}
      ${simList.length > 0 ? `
        <ol style="margin:8px 0 20px;padding-left:22px;color:#222222;line-height:1.7;font-size:14px;">
          ${simList.map(s => `<li style="margin-bottom:8px;">${formatRichText(s)}</li>`).join("")}
        </ol>
      ` : ""}
      ${detailsBlock}
    `;
  } else if (format === "table") {
    // 2. TABLE FORMAT (Clean Black 1px Solid Border Table + Red Links)
    const headers = tableData?.headers || [];
    const rows = tableData?.rows || [];

    middleHtml = `
      ${heading ? `
        <p style="margin:22px 0 10px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
          <u>${esc(heading)}</u>
        </p>
      ` : ""}
      ${rows.length > 0 ? `
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;border:1px solid #000000;margin:16px 0 20px;font-size:13px;color:#000000;background:#ffffff;">
          ${headers.length > 0 ? `
            <thead>
              <tr style="background:#ffffff;">
                ${headers.map(h => `<th style="border:1px solid #000000;padding:10px 8px;font-weight:bold;color:#000000;text-align:center;font-size:13px;">${esc(h)}</th>`).join("")}
              </tr>
            </thead>
          ` : ""}
          <tbody>
            ${rows.map(r => `
              <tr>
                ${r.map((cell, idx) => {
                  const isFirst = idx === 0;
                  const isAction = typeof cell === "string" && (/^https?:\/\//i.test(cell) || /^(register|apply|view|learn)/i.test(cell.trim()));
                  if (isAction) {
                    return `
                      <td style="border:1px solid #000000;padding:10px 8px;text-align:center;font-size:13px;white-space:nowrap;">
                        <a href="${applyUrl}" style="color:#b01b2e;font-weight:bold;text-decoration:underline;">${esc(cell.startsWith("http") ? "Register" : cell)}</a>
                      </td>`;
                  }
                  return `
                    <td style="border:1px solid #000000;padding:10px 10px;${isFirst ? "font-weight:600;color:#111111;text-align:center;" : "color:#222222;"}font-size:13px;">
                      ${formatRichText(cell)}
                    </td>`;
                }).join("")}
              </tr>
            `).join("")}
          </tbody>
        </table>
      ` : ""}
      ${bullets.length > 0 ? `
        <ul style="margin:14px 0 20px;padding-left:20px;color:#222222;line-height:1.7;font-size:14px;">
          ${bullets.map(b => `<li style="margin-bottom:6px;">${formatRichText(b)}</li>`).join("")}
        </ul>
      ` : ""}
    `;
  } else if (format === "webinar") {
    // 3. WEBINAR / MASTERCLASS
    middleHtml = `
      ${heading ? `
        <p style="margin:22px 0 10px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
          <u>${esc(heading)}</u>
        </p>
      ` : ""}
      ${eventDetails && Object.keys(eventDetails).length ? `
        <p style="margin:8px 0 16px;font-size:14px;color:#222222;line-height:1.7;">
          ${eventDetails?.date ? `<strong>Date &amp; Time:</strong> ${esc(eventDetails.date)}${eventDetails?.time ? ` (${esc(eventDetails.time)})` : ""}<br/>` : ""}
          ${eventDetails?.platform ? `<strong>Platform:</strong> ${esc(eventDetails.platform)}<br/>` : ""}
          ${eventDetails?.topic ? `<strong>Session Topic:</strong> ${esc(eventDetails.topic)}` : ""}
        </p>
      ` : ""}
      ${bullets.length > 0 ? `
        <p style="margin:18px 0 8px;font-size:15px;font-weight:bold;color:#111111;">
          In this session we will cover:
        </p>
        <ul style="margin:8px 0 20px;padding-left:20px;color:#222222;line-height:1.7;font-size:14px;">
          ${bullets.map(b => `<li style="margin-bottom:6px;">${formatRichText(b)}</li>`).join("")}
        </ul>
      ` : ""}
    `;
  } else if (format === "urgency" || format === "final_call") {
    // 4. URGENCY / CLOSING NOTICE
    middleHtml = `
      ${heading ? `
        <p style="margin:22px 0 10px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
          <u>${esc(heading)}</u>
        </p>
      ` : ""}
      ${closingNotice ? `
        <p style="margin:8px 0 16px;font-size:14px;color:#222222;line-height:1.7;">
          ${formatRichText(closingNotice)}
        </p>
      ` : ""}
      ${bullets.length > 0 ? `
        <p style="margin:18px 0 8px;font-size:15px;font-weight:bold;color:#111111;">
          Important Next-Step Checklist:
        </p>
        <ul style="margin:8px 0 20px;padding-left:20px;color:#222222;line-height:1.7;font-size:14px;">
          ${bullets.map(b => `<li style="margin-bottom:6px;">${formatRichText(b)}</li>`).join("")}
        </ul>
      ` : ""}
    `;
  } else {
    // 5. CASE STUDY / GENERAL
    middleHtml = `
      ${heading ? `
        <p style="margin:22px 0 10px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
          <u>${esc(heading)}</u>
        </p>
      ` : ""}
      ${bullets.length > 0 ? `
        <ul style="margin:8px 0 20px;padding-left:20px;color:#222222;line-height:1.7;font-size:14px;">
          ${bullets.map(b => `<li style="margin-bottom:6px;">${formatRichText(b)}</li>`).join("")}
        </ul>
      ` : ""}
    `;
  }

  // Strip duplicate greeting from intro if present
  let cleanIntro = String(intro || "").trim();
  cleanIntro = cleanIntro.replace(/^(Dear|Hi|Hello)\s+[^,\n]+,\s*/i, "").trim();

  const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f5f5;padding:24px 0;">
  <tr>
    <td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:6px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06);border:1px solid #e5e5e5;">
        
        <!-- Hero Banner Header Image (random from shared poster set) with Red Divider -->
        <tr>
          <td style="padding:0;line-height:0;border-bottom:2px solid #b01b2e;">
            <img src="cid:charters_hero" alt="Charters Union" style="display:block;width:100%;max-width:600px;height:auto;border:0;" />
          </td>
        </tr>

        <!-- Main Body Content -->
        <tr>
          <td style="padding:28px 32px 24px;color:#222222;font-size:15px;line-height:1.65;">
            
            <p style="margin:0 0 16px;font-size:15px;color:#111111;">Dear ${esc(name)},</p>
            
            <p style="margin:0 0 16px;font-size:15px;color:#222222;line-height:1.65;">
              ${formatRichText(cleanIntro)}
            </p>

            <!-- Dynamic Middle Section -->
            ${middleHtml}

            ${solution ? `
              <div style="margin:18px 0 8px;padding:16px 18px;background:#faf5f0;border-left:4px solid #b01b2e;border-radius:4px;">
                <p style="margin:0 0 6px;font-size:14px;font-weight:bold;color:#111111;">The Solution</p>
                <p style="margin:0;font-size:14px;color:#222222;line-height:1.6;">${formatRichText(solution)}</p>
              </div>
            ` : ""}

            <p style="margin:16px 0 20px;font-size:14px;color:#333333;">
              Check out the Programme Brochure <a href="${brochureHref}" style="color:#b01b2e;text-decoration:underline;font-weight:bold;">here</a>.
            </p>

            <!-- Clean Red Border CTA Button -->
            <div style="text-align:center;margin:28px 0 24px;">
              <a href="${ctaHref}" style="display:inline-block;padding:10px 32px;background:#ffffff;border:1.5px solid #b01b2e;color:#b01b2e;font-weight:bold;font-size:14px;text-decoration:none;border-radius:4px;letter-spacing:0.5px;">
                ${esc(ctaText)}
              </a>
            </div>

            <!-- Helpline -->
            <p style="margin:24px 0 8px;font-size:13px;color:#444444;line-height:1.6;">
              For any queries, please reach out to us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#b01b2e;text-decoration:underline;">${SUPPORT_EMAIL}</a> or call <strong style="color:#b01b2e;">${HELPLINE_PHONE}</strong>.
            </p>

            <!-- Closing (ABOVE footer, below body) -->
            <p style="margin:18px 0 24px;font-size:14px;color:#222222;line-height:1.5;">
              Warm regards,<br/>
              <strong>Charters Union Admissions</strong>
            </p>

            <!-- Footer (ALWAYS at the very bottom, below the closing) -->
            <div style="margin:0;padding:18px 20px 14px;background:#ffffff;border-top:2px solid #b01b2e;">
              <!-- Dive Deeper line -->
              <div style="font-size:12px;color:#8a8a8a;letter-spacing:0.6px;text-transform:uppercase;margin-bottom:10px;">
                Dive Deeper into our Undergraduate Programmes
              </div>
              <!-- CBA | DGM | TBM -->
              <div style="font-size:13px;color:#444444;font-weight:600;margin-bottom:10px;">
                <a href="https://chartersunion.com/certified-business-accountant" style="color:#b01b2e;text-decoration:none;">CBA™</a>
                <span style="color:#cccccc;margin:0 8px;">|</span>
                <a href="https://chartersunion.com/digital-growth-&-marketing" style="color:#b01b2e;text-decoration:none;">DGM™</a>
                <span style="color:#cccccc;margin:0 8px;">|</span>
                <a href="https://chartersunion.com/technology-&-business-management" style="color:#b01b2e;text-decoration:none;">TBM™</a>
              </div>
              <!-- Placement / Careers + Apply -->
              <div style="font-size:12px;color:#666666;margin-bottom:12px;">
                <a href="${placementHref}" style="color:#b01b2e;text-decoration:underline;">Placement &amp; Careers</a>
                <span style="color:#cccccc;margin:0 8px;">|</span>
                <a href="https://chartersunion.com/apply" style="color:#b01b2e;text-decoration:underline;">Apply Now</a>
              </div>
              <!-- Finishing line -->
              <div style="font-size:12px;color:#8a8a8a;font-style:italic;padding-top:10px;border-top:1px solid #e8e6e1;margin-bottom:8px;">
                Your career deserves a real start. Join Charters Union and build it.
              </div>
              <!-- Copyright + legal -->
              <div style="font-size:11px;color:#9a9a9a;line-height:1.7;">
                Copyright © 2026 Charters' Union. All Rights Reserved.
                <span style="color:#cccccc;margin:0 6px;">|</span>
                <a href="https://chartersunion.com/privacy-policy" style="color:#9a9a9a;text-decoration:underline;">Privacy Policy</a>
                <span style="color:#cccccc;margin:0 6px;">|</span>
                <a href="https://chartersunion.com/terms-and-conditions" style="color:#9a9a9a;text-decoration:underline;">Terms &amp; Conditions</a>
                <span style="color:#cccccc;margin:0 6px;">|</span>
                <a href="https://chartersunion.com/privacy-policy" style="color:#9a9a9a;text-decoration:underline;">Cookie Policy</a>
              </div>
            </div>

          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>
${pixel(key, baseUrl)}
</body>
</html>`;

  return { html: fullHtml, subject };
}

/* ======================================================================
   MAIN EMAIL DISPATCHER / RENDERER
====================================================================== */
function renderDynamicEmail({ name = "Student", course = "CBA", day = 1, slot = 1, key = "", baseUrl = BASE_URL, campaign = null }) {
  if (campaign) {
    return renderCampaignEmail(campaign, { name, course, key, baseUrl });
  }

  const { buildDynamicStageEmailData } = require("../services/contentAgent");
  const stageData = buildDynamicStageEmailData({
    slotKey: `email_${(Number(day) - 1) * 2 + Number(slot)}`,
    course,
    name
  });

  return renderCampaignEmail(stageData, { name, course, key, baseUrl });
}

/* ── Legacy aliases used by live-send paths (emailCampaign/emailScheduler/emailReplyEngine) ── */
function renderIntroEmail(name, email, baseUrl, viewerLevel, course, stage, day, slot) {
  return renderDynamicEmail({ name, course, day, slot, baseUrl });
}

function renderFollowupEmail(name, email, baseUrl, viewerLevel, course, session) {
  return renderDynamicEmail({ name, course, day: Math.min(3, session || 1), slot: 2, baseUrl });
}

function renderReplyEmail(body, userKey, intent, baseUrl, opts = {}) {
  const campaign = {
    subject: "Your query — Charters Union",
    heading: "Reply from Charters Union",
    intro: body || "",
    bullets: [],
    format: "case_study",
    ctaText: "Click to Register",
    ctaUrl: "https://chartersunion.com/apply"
  };
  return renderCampaignEmail(campaign, { name: opts.name || "Student", course: opts.course || "CBA", key: "", baseUrl });
}

module.exports = {
  renderDynamicEmail,
  renderCampaignEmail,
  renderIntroEmail,
  renderFollowupEmail,
  renderReplyEmail,
  renderSimulationEmail,
  renderUrgencyEmail,
  renderWebinarEmail,
  renderTableEmail,
  baseWrapper
};
