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

function formatRichText(text) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);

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
    <td style="background:#ffffff;border-bottom:2px solid #b01b2e;padding:20px 24px 16px;text-align:center;">
      <img src="cid:charters_logo" alt="Charters Union of Business" style="display:inline-block;max-width:320px;width:100%;height:auto;border:0;">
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
            <p style="margin:0 0 8px;font-size:13px;color:#586069;font-weight:bold;">Charters Union of Business</p>
            <p style="margin:0 0 10px;font-size:12px;color:#6a737d;">
              <a href="${applyUrl}" style="color:#586069;text-decoration:none;margin:0 6px;">CBA™ Accounting</a> |
              <a href="${applyUrl}" style="color:#586069;text-decoration:none;margin:0 6px;">DGM™ Digital Growth</a> |
              <a href="${applyUrl}" style="color:#586069;text-decoration:none;margin:0 6px;">TBM™ Management</a>
            </p>
            <p style="margin:0 0 10px;font-size:11px;color:#6a737d;">
              Global Immersion: India · USA · Canada · Dubai · Saudi Arabia · Qatar · Singapore
            </p>
            <p style="margin:0;font-size:11px;color:#959da5;">
              © 2026 Charters Union of Business. All Rights Reserved.<br/>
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
  const feeInfo = isDGM ? "INR 35,000 – 50,000 | No-Cost EMI from INR 5,555/mo" : "INR 35,000 – 50,000 | No-Cost EMI from INR 5,555/mo";
  const scholarshipInfo = "Up to INR 16,000 (Round 1 Intake)";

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
      <strong>Charters Union of Business</strong>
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
      <li style="margin-bottom:6px;">Access to <strong>exclusive scholarship opportunities</strong> up to ₹16,000</li>
      <li style="margin-bottom:6px;">Zero-risk seat booking locked at just <strong>₹2,000</strong></li>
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
      <strong>Industry Mentors & Admissions Leadership</strong> will host this session. They will be joined by recent graduates placed at <strong>KPMG, PwC, Saudi Aramco, and top digital agencies</strong> earning an average of <strong>₹26.5 LPA</strong> (3.05x salary jump).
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
  const applyUrl = "https://chartersunion.com/apply";
  const isDGM = (course || campaign.course || campaign.tag || "").toUpperCase().includes("DGM") || (course || "").toUpperCase().includes("MARKETING");
  const programName = isDGM ? "Digital Growth & Marketing (DGM™)" : "Certified Business Accountant (CBA™ / MBA)";
  
  const subject = campaign.subject || (isDGM ? "Degree took 3 yrs. Digital marketing interviews take 30 min" : "Degree took 3 yrs. Accounting interviews take 30 min");
  const intro = campaign.intro || `We are excited to announce that admissions are now open for the **${programName}**, where students explore hands-on corporate workflows through live simulations and paid internships.`;
  const heading = campaign.heading || "Experience Careers Through Live Simulations:";
  const bullets = Array.isArray(campaign.bullets) ? campaign.bullets : [];
  const simulations = Array.isArray(campaign.simulations) ? campaign.simulations : [];
  const programDetails = campaign.programDetails || null;
  const eventDetails = campaign.eventDetails || null;
  const tableData = campaign.tableData || null;
  const closingNotice = campaign.closingNotice || "";
  const format = campaign.format || "simulation";

  let middleHtml = "";

  // 1. SIMULATION (Image 5 Style: Clean Underlined Heading + Clean Numbered List + Details)
  if (format === "simulation") {
    const simList = simulations.length > 0 ? simulations : bullets;
    middleHtml = `
      <p style="margin:22px 0 10px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
        <u>${heading}</u>
      </p>

      <ol style="margin:8px 0 20px;padding-left:22px;color:#222222;line-height:1.7;font-size:14px;">
        ${simList.map(s => {
          let cleanStr = String(s || "").trim();
          cleanStr = cleanStr.replace(/^\d+\.\s*/, ""); // remove leading number if present
          return `<li style="margin-bottom:8px;">${formatRichText(cleanStr)}</li>`;
        }).join("")}
      </ol>

      <p style="margin:22px 0 8px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
        <u>Programme Details:</u>
      </p>

      <div style="margin:8px 0 22px;font-size:14px;color:#222222;line-height:1.8;">
        <div><strong>Dates:</strong> ${programDetails?.duration || "Upcoming Cohort (7 Months: 3 Months Foundation + 4 Months In-Class Paid Internship)"}</div>
        <div><strong>Mode:</strong> ${programDetails?.mode || "In-Class (Kolkata Hub) / Hybrid (Live Supervised Labs)"}</div>
        <div><strong>Eligibility:</strong> ${programDetails?.eligibility || "Final-Year Students / Graduates / Working Professionals"}</div>
        <div><strong>Fee:</strong> ${programDetails?.feeFinancing || "INR 35,000 – 50,000 | No-Cost EMI from INR 5,555/mo"}</div>
        <div><strong>Scholarship:</strong> ${programDetails?.scholarship || "Up to INR 16,000 (Round 1 Intake)"}</div>
      </div>
    `;
  } else if (format === "table") {
    // 2. TABLE FORMAT (Image 6 Style: Clean Black 1px Solid Border Table + Red Links)
    const headers = tableData?.headers || ["Event Type", "Event", "Date & Time", "Venue/Platform", "Registration Link"];
    const rows = tableData?.rows || [
      ["Admissions Webinar", isDGM ? "Inside the Curriculum for DGM with GrowthX & Meta Pathways" : "Inside the Curriculum for CBA with CA/CFA Pathways", "14th January, 7 PM – 8 PM", "Zoom", "Link"],
      ["Campus Visit", isDGM ? "Campus Tour & Live Performance Lab Walkthrough" : "Campus Tour & Live ERP Lab Walkthrough", "17th January, 11 AM – 1 PM", "Kolkata Hub / Zoom", "Link"],
      ["Admissions Webinar", isDGM ? "Agency vs Brand Roles: What is better for you?" : "Corporate vs Consulting: What is better for you?", "18th January, 11 AM – 12 PM", "Zoom", "Link"]
    ];

    middleHtml = `
      <p style="margin:22px 0 10px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
        <u>${heading}</u>
      </p>

      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;border:1px solid #000000;margin:16px 0 20px;font-size:13px;color:#000000;background:#ffffff;">
        <thead>
          <tr style="background:#ffffff;">
            ${headers.map(h => `<th style="border:1px solid #000000;padding:10px 8px;font-weight:bold;color:#000000;text-align:center;font-size:13px;">${esc(h)}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `
            <tr>
              <td style="border:1px solid #000000;padding:10px 8px;font-weight:600;color:#111111;text-align:center;font-size:13px;">${esc(r[0])}</td>
              <td style="border:1px solid #000000;padding:10px 10px;color:#222222;font-size:13px;">${esc(r[1])}</td>
              <td style="border:1px solid #000000;padding:10px 8px;color:#222222;text-align:center;font-size:13px;white-space:nowrap;">${esc(r[2])}</td>
              <td style="border:1px solid #000000;padding:10px 8px;color:#222222;text-align:center;font-size:13px;">${esc(r[3])}</td>
              <td style="border:1px solid #000000;padding:10px 8px;text-align:center;font-size:13px;white-space:nowrap;">
                <a href="${applyUrl}" style="color:#b01b2e;font-weight:bold;text-decoration:underline;">Link</a>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>

      ${bullets.length > 0 ? `
        <ul style="margin:14px 0 20px;padding-left:20px;color:#222222;line-height:1.7;font-size:14px;">
          ${bullets.map(b => `<li style="margin-bottom:6px;">${formatRichText(b)}</li>`).join("")}
        </ul>
      ` : ""}
    `;
  } else if (format === "webinar") {
    // 3. WEBINAR / MASTERCLASS
    middleHtml = `
      <p style="margin:22px 0 10px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
        <u>${heading}</u>
      </p>

      <p style="margin:8px 0 16px;font-size:14px;color:#222222;line-height:1.7;">
        <strong>Date &amp; Time:</strong> ${eventDetails?.date || "Upcoming Cohort Briefing"} (${eventDetails?.time || "10:00 AM – 11:30 AM"})<br/>
        <strong>Platform:</strong> ${eventDetails?.platform || "Campus & Live Interactive Zoom"}<br/>
        <strong>Session Topic:</strong> ${eventDetails?.topic || ("Inside the Curriculum: Real-world mastery for " + programName)}
      </p>

      <p style="margin:18px 0 8px;font-size:15px;font-weight:bold;color:#111111;">
        In this session we will cover:
      </p>
      <ul style="margin:8px 0 20px;padding-left:20px;color:#222222;line-height:1.7;font-size:14px;">
        ${bullets.map(b => `<li style="margin-bottom:6px;">${formatRichText(b)}</li>`).join("")}
      </ul>
    `;
  } else if (format === "urgency" || format === "final_call") {
    // 4. URGENCY / CLOSING NOTICE
    middleHtml = `
      <p style="margin:22px 0 10px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
        <u>${heading}</u>
      </p>

      <p style="margin:8px 0 16px;font-size:14px;color:#222222;line-height:1.7;">
        ${closingNotice ? formatRichText(closingNotice) : "Round 1 Admissions for Charters Union will officially close this week. All remaining corporate placement seats are allocated on a first-interview basis."}
      </p>

      <p style="margin:18px 0 8px;font-size:15px;font-weight:bold;color:#111111;">
        Important Next-Step Checklist:
      </p>
      <ul style="margin:8px 0 20px;padding-left:20px;color:#222222;line-height:1.7;font-size:14px;">
        ${bullets.map(b => `<li style="margin-bottom:6px;">${formatRichText(b)}</li>`).join("")}
      </ul>
    `;
  } else {
    // 5. CASE STUDY / GENERAL
    middleHtml = `
      <p style="margin:22px 0 10px;font-size:15px;font-weight:bold;color:#111111;text-decoration:underline;">
        <u>${heading}</u>
      </p>
      <ul style="margin:8px 0 20px;padding-left:20px;color:#222222;line-height:1.7;font-size:14px;">
        ${bullets.map(b => `<li style="margin-bottom:6px;">${formatRichText(b)}</li>`).join("")}
      </ul>
    `;
  }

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
        
        <!-- Official Logo Header Image with Clean Red Divider -->
        <tr>
          <td style="background:#ffffff;border-bottom:2px solid #b01b2e;padding:20px 24px 16px;text-align:center;">
            <img src="cid:charters_logo" alt="Charters Union of Business" style="display:inline-block;max-width:320px;width:100%;height:auto;border:0;" />
          </td>
        </tr>

        <!-- Main Body Content -->
        <tr>
          <td style="padding:28px 32px 24px;color:#222222;font-size:15px;line-height:1.65;">
            
            <p style="margin:0 0 16px;font-size:15px;color:#111111;">Dear ${esc(name)},</p>
            
            <p style="margin:0 0 16px;font-size:15px;color:#222222;line-height:1.65;">
              ${formatRichText(intro)}
            </p>

            <!-- Dynamic Middle Section -->
            ${middleHtml}

            <p style="margin:16px 0 20px;font-size:14px;color:#333333;">
              Check out the Programme Brochure <a href="${applyUrl}" style="color:#b01b2e;text-decoration:underline;font-weight:bold;">here</a>.
            </p>

            <!-- Clean Red Border CTA Button -->
            <div style="text-align:center;margin:28px 0 24px;">
              <a href="${applyUrl}" style="display:inline-block;padding:10px 32px;background:#ffffff;border:1.5px solid #b01b2e;color:#b01b2e;font-weight:bold;font-size:14px;text-decoration:none;border-radius:4px;letter-spacing:0.5px;">
                Click to Register
              </a>
            </div>

            <!-- Helpline and Footer -->
            <p style="margin:24px 0 8px;font-size:13px;color:#444444;line-height:1.6;">
              For any queries, please reach out to us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#b01b2e;text-decoration:underline;">${SUPPORT_EMAIL}</a> or call <strong style="color:#b01b2e;">${HELPLINE_PHONE}</strong>.
            </p>

            <p style="margin:18px 0 0;font-size:14px;color:#222222;line-height:1.5;">
              Warm regards,<br/>
              <strong>Charters Union Admissions</strong>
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

module.exports = {
  renderDynamicEmail,
  renderCampaignEmail,
  renderSimulationEmail,
  renderUrgencyEmail,
  renderWebinarEmail,
  renderTableEmail,
  baseWrapper
};
