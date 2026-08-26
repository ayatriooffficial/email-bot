require("dotenv").config();

const askAI = require("./aiReply");
const detectIntent = require("./detectIntent");
const findProgram = require("./findProgram");
const { programs, faculty, institute, home } = require("./dataLoader");

function safeText(value) {
  if (value === null || value === undefined) return "";
  return typeof value === "string" ? value.trim() : String(value).trim();
}

function safeJoin(value, limit = 0) {
  const items = Array.isArray(value) ? value.filter(Boolean) : [];
  const sliced = limit > 0 ? items.slice(0, limit) : items;
  return sliced.join(", ");
}

function cleanQuestion(text) {
  return safeText(text).replace(/\s+/g, " ").trim();
}

function titleCase(text) {
  return safeText(text).toLowerCase().replace(/\b\w/g, char => char.toUpperCase());
}

function hashSeed(input) {
  const text = safeText(input) || "seed";
  let hash = 0;

  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) - hash) + text.charCodeAt(index);
    hash |= 0;
  }

  return Math.abs(hash);
}

function buildSeed(parts) {
  return hashSeed(parts.filter(Boolean).join("|"));
}

function pickVariant(items, seed, offset = 0) {
  if (!Array.isArray(items) || !items.length) return "";
  return items[(seed + offset) % items.length];
}

function dedupe(items) {
  const seen = new Set();

  return (items || []).filter(item => {
    const value = safeText(item);
    if (!value || seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}

function getPlacement(program) {
  return program?.placement || program?.career_growth || {};
}

function maybeStat(label, value) {
  return safeText(value) ? { label, value: safeText(value) } : null;
}

function compactIntro(text) {
  return safeText(text)
    .replace(/\s+/g, " ")
    .replace(/([.!?])\s+/g, "$1 ")
    .trim();
}

function summarizeProgram(program) {
  if (!program) return null;

  const placement = getPlacement(program);

  return {
    name: program.name,
    duration: program.duration,
    format: program.format,
    emi: program.fees?.emi_start || "",
    placement: placement.placement_rate || placement.promotion_rate || ""
  };
}

function buildProgramList(seed) {
  return (programs?.programs || [])
    .map(program => summarizeProgram(program))
    .filter(program => program?.name)
    .sort((a, b) => hashSeed(`${a.name}|${seed}`) - hashSeed(`${b.name}|${seed}`))
    .slice(0, 3);
}

function getProgramStats(program) {
  const placement = getPlacement(program);

  if (!program) {
    // home can be { placement_highlights: {...} } (static) or a flat object (live)
    const h = home?.placement_highlights || home || {};
    return [
      maybeStat("Highest CTC", h.highest_ctc),
      maybeStat("Average CTC", h.average_ctc),
      maybeStat("Placement Rate", h.placement_rate || h.promotion_rate),
      maybeStat("Recruiters", h.recruiters)
    ].filter(Boolean);
  }

  return [
    maybeStat("Placement Rate", placement.placement_rate || placement.promotion_rate),
    maybeStat("Average CTC", placement.average_ctc),
    maybeStat("Salary Range", placement.salary_range),
    maybeStat("Next Batch", program.start_date)
  ].filter(Boolean);
}

function getViewerProfile(viewerLevel) {
  const profiles = {
    HOT: { tone: "confident and direct" },
    WARM: { tone: "helpful and specific" },
    COLD: { tone: "simple and trust-building" },
    NO_ACTIVITY: { tone: "friendly and informative" }
  };

  return profiles[viewerLevel] || profiles.NO_ACTIVITY;
}

function getQuestionInsight(intent, program, question) {
  const placement = getPlacement(program);
  const isWeekendFriendly = safeText(program?.format).toLowerCase().includes("weekend");

  const map = {
    ASK_DURATION: {
      heading: "Program Duration and Format",
      intro: program
        ? `The **${program.name}** runs for **${program.duration}** in a **${program.format}** format.`
        : `I have shared the key duration and format details below.`,
      bullets: dedupe([
        program?.duration ? `**Duration:** ${program.duration}` : "",
        program?.format ? `**Format:** ${program.format}` : "",
        program?.start_date ? `**Next batch:** ${program.start_date}` : "",
        isWeekendFriendly ? "**Schedule fit:** suitable for working professionals" : ""
      ])
    },
    ASK_FEE: {
      heading: "Fees and Payment Options",
      intro: program
        ? `Here are the main **fee and payment details** for the **${program.name}**.`
        : `Here are the main **fee and payment details** available right now.`,
      bullets: dedupe([
        program?.fees?.emi_start ? `**EMI starts from:** ${program.fees.emi_start}` : "",
        program?.fees?.scholarship ? `**Scholarship support:** ${program.fees.scholarship}` : "",
        program?.fees?.no_cost_emi ? `**Flexible plans:** ${program.fees.no_cost_emi}` : "",
        program?.fees?.seat_booking ? `**Seat booking amount:** ${program.fees.seat_booking}` : ""
      ])
    },
    ASK_PLACEMENT: {
      heading: "Placement Outcomes",
      intro: program
        ? `These are the main **career outcome details** for the **${program.name}**.`
        : `These are the main **career outcome details** we can share right now.`,
      bullets: dedupe([
        placement.placement_rate ? `**Placement rate:** ${placement.placement_rate}` : "",
        placement.promotion_rate ? `**Promotion rate:** ${placement.promotion_rate}` : "",
        placement.average_ctc ? `**Average CTC:** ${placement.average_ctc}` : "",
        placement.salary_range ? `**Salary range:** ${placement.salary_range}` : ""
      ])
    },
    ASK_PROGRAM: {
      heading: "Program Overview",
      intro: program
        ? `Here is a quick **program snapshot** for the **${program.name}**.`
        : `Here is a quick **program snapshot** to help you compare options.`,
      bullets: dedupe([
        program?.duration ? `**Duration:** ${program.duration}` : "",
        program?.format ? `**Format:** ${program.format}` : "",
        program?.eligibility ? `**Eligibility:** ${program.eligibility}` : "",
        program?.career_roles?.length ? `**Career roles:** ${program.career_roles.slice(0, 3).join(", ")}` : ""
      ])
    },
    ASK_ELIGIBILITY: {
      heading: "Eligibility Details",
      intro: program
        ? `Here are the main **eligibility details** for the **${program.name}**.`
        : `Here are the main **eligibility details** to review.`,
      bullets: dedupe([
        program?.eligibility ? `**Eligibility:** ${program.eligibility}` : "",
        program?.start_date ? `**Upcoming batch:** ${program.start_date}` : ""
      ])
    },
    ASK_ADMISSION: {
      heading: "Admission Details",
      intro: `I have shared the main **admission and next-step details** below.`,
      bullets: dedupe([
        program?.start_date ? `**Upcoming batch:** ${program.start_date}` : "",
        program?.fees?.seat_booking ? `**Seat booking amount:** ${program.fees.seat_booking}` : ""
      ])
    },
    ASK_FACULTY: {
      heading: "Faculty Highlights",
      intro: `Here are the main **faculty highlights** you may want to review.`,
      bullets: dedupe([
        faculty?.top_institutions?.length ? `**Faculty exposure:** ${safeJoin(faculty.top_institutions, 3)}` : ""
      ])
    },
    ASK_GLOBAL: {
      heading: "Global Exposure",
      intro: `Here are the main **global exposure details** available.`,
      bullets: dedupe([
        program?.global_exposure?.length ? `**Program exposure:** ${safeJoin(program.global_exposure, 4)}` : "",
        institute?.global_presence?.length ? `**Institution reach:** ${safeJoin(institute.global_presence, 5)}` : ""
      ])
    },
    SESSION: {
      heading: "Class Schedule and Format",
      intro: program
        ? `Here are the main **schedule and format details** for the **${program.name}**.`
        : `Here are the main **schedule and format details** available.`,
      bullets: dedupe([
        program?.format ? `**Format:** ${program.format}` : "",
        program?.duration ? `**Duration:** ${program.duration}` : "",
        program?.start_date ? `**Batch timing:** ${program.start_date}` : ""
      ])
    },
    IRRELEVANT: {
      heading: "How I Can Help",
      intro: `I can help with **programs**, **fees**, **eligibility**, **admissions**, and **placements** related to Charters Union.`,
      bullets: dedupe([
        "**Programs:** MBA, PGDM, and Executive MBA",
        "**Fees and EMI:** payment support and scholarship details",
        "**Admissions:** eligibility, process, and next-step guidance",
        "**Placements:** career outcomes and recruiter-related information"
      ])
    },
    OTHER: {
      heading: "Key Details",
      intro: program
        ? `I have shared the most relevant **program details** for the **${program.name}** below.`
        : `I have shared the most relevant **program details** below.`,
      bullets: dedupe([
        program?.duration ? `**Duration:** ${program.duration}` : "",
        program?.format ? `**Format:** ${program.format}` : "",
        program?.fees?.emi_start ? `**EMI starts from:** ${program.fees.emi_start}` : "",
        placement.average_ctc ? `**Average CTC:** ${placement.average_ctc}` : ""
      ])
    }
  };

  return map[intent] || map.OTHER;
}

function resolveQuestionInsight(intent, program, question) {
  const requestedIntent = safeText(intent || "OTHER").toUpperCase() || "OTHER";
  const requestedInsight = getQuestionInsight(requestedIntent, program, question);
  const minBulletCount = ["ASK_ADMISSION", "ASK_FACULTY", "ASK_GLOBAL"].includes(requestedIntent) ? 1 : 2;
  const hasAnswerData = requestedIntent !== "IRRELEVANT" && requestedInsight.bullets.length >= minBulletCount;

  if (hasAnswerData) {
    return {
      intent: requestedIntent,
      insight: requestedInsight,
      hasAnswerData: true,
      usedFallback: false
    };
  }

  return {
    intent: "IRRELEVANT",
    insight: getQuestionInsight("IRRELEVANT", program, question),
    hasAnswerData: false,
    usedFallback: true
  };
}

function getIntentTopic(intent) {
  const topics = {
    ASK_DURATION: "duration and format",
    ASK_FEE: "fees and payment options",
    ASK_PLACEMENT: "placements and outcomes",
    ASK_PROGRAM: "program structure",
    ASK_ELIGIBILITY: "eligibility",
    ASK_ADMISSION: "admissions",
    ASK_FACULTY: "faculty",
    ASK_GLOBAL: "global exposure",
    SESSION: "schedule and class format"
  };

  return topics[intent] || "program details";
}

function summarizePipelineContext(context = {}) {
  const persona = context.persona || {};
  const research = context.research || {};
  const competitor = context.competitor || {};
  const blueprint = context.blueprint || {};
  const slot = context.slot || {};
  const calendar = context.calendar || {};

  const fragments = [
    persona?.profile ? `personaProfile: ${safeText(persona.profile)}` : "",
    persona?.goals?.length ? `personaGoals: ${JSON.stringify(persona.goals.slice(0, 5))}` : "",
    persona?.characterSnapshot ? `personaCharacter: ${safeText(persona.characterSnapshot).slice(0, 300)}` : "",
    persona?.fearOfInaction?.length ? `personaFearOfInaction: ${JSON.stringify(persona.fearOfInaction.slice(0, 4))}` : "",
    persona?.objectionsBeforePurchase?.exactObjections?.length ? `personaObjections: ${JSON.stringify(persona.objectionsBeforePurchase.exactObjections.slice(0, 5))}` : "",
    persona?.trustFactorsNeeded?.length ? `personaTrustFactors: ${JSON.stringify(persona.trustFactorsNeeded.slice(0, 5))}` : "",
    persona?.messagingThatResonates?.length ? `personaMessaging: ${JSON.stringify(persona.messagingThatResonates.slice(0, 4))}` : "",
    persona?.buyerVsUser?.dynamic ? `buyerVsUser: ${safeText(persona.buyerVsUser.dynamic)}` : "",
    persona?.offerPositioning ? `offerPositioning: ${safeText(persona.offerPositioning)}` : "",
    research?.summary ? `researchSummary: ${safeText(research.summary)}` : "",
    research?.keyFindings?.length ? `researchFindings: ${JSON.stringify(research.keyFindings.slice(0, 5))}` : "",
    research?.redditVoicePhrases?.length ? `researchVoice: ${JSON.stringify(research.redditVoicePhrases.slice(0, 4))}` : "",
    competitor?.summary ? `competitorSummary: ${safeText(competitor.summary)}` : "",
    competitor?.strengths?.length ? `competitorStrengths: ${JSON.stringify(competitor.strengths.slice(0, 5))}` : "",
    blueprint?.contentDirection ? `contentDirection: ${safeText(blueprint.contentDirection)}` : "",
    blueprint?.targetKeywords?.length ? `targetKeywords: ${JSON.stringify(blueprint.targetKeywords.slice(0, 8))}` : "",
    blueprint?.emotionalHook ? `emotionalHook: ${safeText(blueprint.emotionalHook)}` : "",
    slot?.title ? `slotTitle: ${safeText(slot.title)}` : "",
    slot?.subjectLine ? `subjectLine: ${safeText(slot.subjectLine)}` : "",
    slot?.previewText ? `previewText: ${safeText(slot.previewText)}` : "",
    slot?.coreAngle ? `coreAngle: ${safeText(slot.coreAngle)}` : "",
    slot?.gapKeywords?.length ? `gapKeywords: ${JSON.stringify(slot.gapKeywords.slice(0, 8))}` : "",
    slot?.primaryKeyword ? `primaryKeyword: ${safeText(slot.primaryKeyword)}` : "",
    slot?.funnelStage ? `funnelStage: ${safeText(slot.funnelStage)}` : "",
    slot?.objective ? `slotObjective: ${safeText(slot.objective)}` : "",
    slot?.course ? `course: ${safeText(slot.course)}` : "",
    calendar?.campaignName ? `campaignName: ${safeText(calendar.campaignName)}` : "",
    calendar?.audienceCategory ? `audienceCategory: ${safeText(calendar.audienceCategory)}` : "",
    calendar?.targetLocation ? `targetLocation: ${safeText(calendar.targetLocation)}` : ""
  ].filter(Boolean);

  return fragments.length ? fragments.join(" | ") : "no additional pipeline context provided";
}

/**
 * Buyer-journey stage framework for email copy — mirrors the WhatsApp
 * generator's stage frameworks so each email justifies its funnel stage.
 */
function emailStageFramework(funnelStage) {
  const stage = funnelStage || "1_AWARENESS";
  const frameworks = {
    "1_AWARENESS": `EMAIL STAGE: Awareness (${stage})
- Educate on the career problem/opportunity. NO enrollment push, NO pricing.
- Open with the reader's exact pain in their own words.
- End with a curiosity gap or a light 'worth a read' invitation.
- Tone: empathetic mentor, informational.`,
    "2_ENGAGEMENT": `EMAIL STAGE: Engagement (${stage}) — THIS IS THE COMPARISON/DAY-2 SLOT
- Deliver proof: placements, faculty, ROI, testimonials (LIVE website data only).
- USE A COMPARISON TABLE (tableData) — e.g. "Traditional college vs Charters Union", "Self-taught vs supervised", "Before vs After" — this day's format IS the comparison/table.
- Contrast before/after in one tight line.
- INVITE A REPLY or a question at the end ('Want the breakdown? Just reply.').
- Tone: credible, concrete, peer-to-peer.`,
    "3_CONVERSION": `EMAIL STAGE: Conversion (${stage}) — NO comparison table
- Drive action: upcoming batch, deadlines, seats, scholarship, EMI.
- Remove friction: EMI, duration, application steps.
- Clear single CTA: apply / talk to a counselor. Honest urgency — no fake scarcity.
- NO comparison/table format — keep it a direct, action-focused message.
- Tone: confident, direct, helpful counselor.`,
  };
  return frameworks[stage] || frameworks["1_AWARENESS"];
}

function buildQuestionFollowupIntro({ firstName, session, insight, intent, program, aiIntro }) {
  const topic = getIntentTopic(intent);
  const programName = safeText(program?.name);
  const factualIntro = insight.intro;
  const personalizedAiIntro = compactIntro(aiIntro);

  if (session >= 3) {
    return personalizedAiIntro || `${firstName}, this is a final follow-up on your question about **${topic}**${programName ? ` for the **${programName}**` : ""}. I have kept the key answer and next-step details together for quick review.`;
  }

  return personalizedAiIntro || `${firstName}, following up on your question about **${topic}**${programName ? ` for the **${programName}**` : ""}, I have shared the main answer and a few related points students usually review next.`;
}

function buildIntroBullets(seed) {
  return dedupe([
    faculty?.top_institutions?.length ? `**Faculty exposure:** ${safeJoin(faculty.top_institutions, 4)}` : "",
    institute?.global_presence?.length ? `**Global presence:** ${safeJoin(institute.global_presence, 5)}` : "",
    home?.placement_highlights?.placement_rate ? `**Placement rate:** ${home.placement_highlights.placement_rate}` : "",
    pickVariant([
      home?.placement_highlights?.average_ctc ? `**Average CTC:** ${home.placement_highlights.average_ctc}` : "",
      home?.placement_highlights?.highest_ctc ? `**Highest CTC:** ${home.placement_highlights.highest_ctc}` : "",
      home?.placement_highlights?.recruiters ? `**Recruiters:** ${home.placement_highlights.recruiters}` : ""
    ].filter(Boolean), seed)
  ]).slice(0, 4);
}

function buildFollowupBullets({ session, viewerLevel, program, question, intent, seed }) {
  if (question) {
    const insight = getQuestionInsight(intent, program, question);
    const placement = getPlacement(program);

    if (intent === "IRRELEVANT") {
      return insight.bullets.slice(0, 4);
    }

    if (session >= 3) {
      return dedupe([
        ...insight.bullets.slice(0, 1),
        program?.start_date ? `**Next batch:** ${program.start_date}` : "",
        program?.fees?.seat_booking ? `**Seat booking amount:** ${program.fees.seat_booking}` : "",
        program?.fees?.scholarship ? `**Scholarship support:** ${program.fees.scholarship}` : "",
        placement.average_ctc ? `**Average CTC:** ${placement.average_ctc}` : "",
        "**Next step:** if this program is still under review, this is the right time to complete the next action"
      ]).slice(0, 4);
    }

    return dedupe([
      ...insight.bullets.slice(0, 2),
      program?.start_date ? `**Next batch:** ${program.start_date}` : "",
      program?.fees?.emi_start ? `**EMI starts from:** ${program.fees.emi_start}` : "",
      placement.average_ctc ? `**Average CTC:** ${placement.average_ctc}` : "",
      placement.placement_rate ? `**Placement rate:** ${placement.placement_rate}` : "",
      faculty?.top_institutions?.length ? `**Faculty exposure:** ${safeJoin(faculty.top_institutions, 3)}` : "",
      institute?.global_presence?.length ? `**Global presence:** ${safeJoin(institute.global_presence, 4)}` : "",
      viewerLevel === "HOT" ? "**Next step:** you can review the program page and apply when ready" : ""
    ]).slice(0, 4);
  }

  const placement = getPlacement(program);

  if (session === 1) {
    return dedupe([
      faculty?.top_institutions?.length ? `**Faculty network:** ${safeJoin(faculty.top_institutions, 4)}` : "",
      institute?.global_presence?.length ? `**Global exposure:** ${safeJoin(institute.global_presence, 5)}` : "",
      program?.fees?.emi_start ? `**EMI starts from:** ${program.fees.emi_start}` : "",
      program?.duration ? `**Program duration:** ${program.duration}` : "",
      pickVariant([
        "**Career support:** mentoring and placement guidance",
        "**Learning format:** practical and industry-led",
        "**Student support:** admissions guidance and program assistance",
        "**Program fit:** designed for career-focused learners"
      ], seed)
    ]).slice(0, 4);
  }

  if (session === 2) {
    return dedupe([
      placement.average_ctc ? `**Average CTC:** ${placement.average_ctc}` : "",
      placement.salary_range ? `**Salary range:** ${placement.salary_range}` : "",
      placement.salary_growth ? `**Salary growth:** ${placement.salary_growth}` : "",
      placement.placement_rate ? `**Placement rate:** ${placement.placement_rate}` : ""
    ]).slice(0, 4);
  }

  return dedupe([
    program?.start_date ? `**Upcoming batch:** ${program.start_date}` : "",
    program?.fees?.scholarship ? `**Scholarship support:** ${program.fees.scholarship}` : "",
    program?.fees?.seat_booking ? `**Seat booking amount:** ${program.fees.seat_booking}` : "",
    viewerLevel === "HOT"
      ? "**Next step:** if the program fits your goal, this is the right time to complete the application step"
      : viewerLevel === "WARM"
        ? "**Next step:** this is a good time to review the final details and shortlist the program"
        : "**Next step:** if the program still interests you, review the details once more and decide"
  ]).slice(0, 4);
}

async function tryAiVariation(prompt, fallback, maxWords = 100, maxSubjectChars = null, caller = "email") {
  console.log(`  [EmailContent] 🚀 Generating ${caller} content via provider router...`);

  let lastErr = null;
  // Retry the whole chain up to 2x
  for (let attempt = 1; attempt <= 2; attempt++) {
    let raw = "";
    try {
      raw = await askAI(prompt, 1200, { json: true, temperature: 0.7, caller });
    } catch (apiErr) {
      console.warn(`  [EmailContent] ⚠️ ${caller} — attempt ${attempt}: API call failed (${apiErr.message})`);
      if (attempt === 2) {
        if (fallback) {
          console.warn(`  [EmailContent] ⚠️ Using fallback after API provider failure`);
          return {
            heading: fallback.heading || "Career Acceleration at Charters Union",
            intro: fallback.intro || "",
            subject: fallback.subject || "Admissions at Charters Union",
            solution: "Join Charters Union to fix the gap — AI Career Engine skill-gap scoring, 100% in-class paid internships across 7 countries, and verified placement outcomes.",
            bullets: [],
            programDetails: {},
            eventDetails: {},
            tableData: null,
            deadline: "",
            closingNotice: "",
            ctaText: "Click to Register",
            ctaUrl: "https://chartersunion.com/apply"
          };
        }
        throw apiErr;
      }
      continue;
    }
    // Strip <think>...</think> reasoning blocks + anything before the first {
    let clean = safeText(raw)
      .replace(/<think>[\s\S]*?<\/think>/g, "")
      .replace(/<think>[\s\S]*/g, "")
      .replace(/```json|```/g, "")
      .trim();
    const firstBrace = clean.indexOf("{");
    if (firstBrace > 0) clean = clean.slice(firstBrace);
    const lastBrace = clean.lastIndexOf("}");
    if (lastBrace > 0 && lastBrace < clean.length - 1) clean = clean.slice(0, lastBrace + 1);

    let parsed;
    try {
      parsed = JSON.parse(clean);
    } catch (e) {
      lastErr = e;
      console.warn(`  [EmailContent] ⚠️ ${caller} — attempt ${attempt}: JSON parse failed (${e.message}). Raw:`, raw.slice(0, 120));
      if (attempt === 2) {
        if (fallback) {
          console.warn(`  [EmailContent] ⚠️ Using fallback after 2 failed AI attempts`);
          return {
            heading: fallback.heading || "Career Acceleration at Charters Union",
            intro: fallback.intro || "",
            subject: fallback.subject || "Admissions at Charters Union",
            solution: "Join Charters Union to fix the gap — AI Career Engine skill-gap scoring, 100% in-class paid internships across 7 countries, and verified placement outcomes.",
            bullets: [],
            programDetails: {},
            eventDetails: {},
            tableData: null,
            deadline: "",
            closingNotice: "",
            ctaText: "Click to Register",
            ctaUrl: "https://chartersunion.com/apply"
          };
        }
        throw new Error(`Email AI returned invalid JSON: ${e.message}`);
      }
      continue; // retry chain
    }

    const heading = safeText(parsed.heading) || (fallback ? fallback.heading : "Career Acceleration");
    const subject = safeText(parsed.subject) || (fallback ? fallback.subject : "Charters Union Admissions");
    const intro = compactIntro(parsed.intro) || (fallback ? fallback.intro : "");
    const solution = safeText(parsed.solution);
    const bullets = Array.isArray(parsed.bullets) ? parsed.bullets.map(b => cleanBulletText(safeText(b))).filter(Boolean) : [];
    const programDetails = parsed.programDetails && typeof parsed.programDetails === "object" ? parsed.programDetails : {};
    const eventDetails = parsed.eventDetails && typeof parsed.eventDetails === "object" ? parsed.eventDetails : {};
    const tableData = parsed.tableData && typeof parsed.tableData === "object" ? parsed.tableData : null;
    const deadline = safeText(parsed.deadline);
    const closingNotice = safeText(parsed.closingNotice);
    const ctaText = safeText(parsed.ctaText) || "Click to Register";
    const ctaUrl = safeText(parsed.ctaUrl) || "https://chartersunion.com/apply";

    if (!intro || !subject) {
      lastErr = new Error("Email AI returned incomplete content");
      console.warn(`  [EmailContent] ⚠️ ${caller} — attempt ${attempt}: missing intro or subject — retrying...`);
      if (attempt === 2) {
        if (fallback) {
          return { heading, intro: fallback.intro, subject: fallback.subject, solution, bullets, programDetails, eventDetails, tableData, deadline, closingNotice, ctaText, ctaUrl };
        }
        throw lastErr;
      }
      continue;
    }

    console.log(`  [EmailContent] ✅ ${caller} content ready — subject: "${subject.slice(0, 60)}"`);
    return { heading, intro, subject, solution, bullets, programDetails, eventDetails, tableData, deadline, closingNotice, ctaText, ctaUrl };
  }

  throw lastErr || new Error(`Email AI generation failed for ${caller}`);
}

function cleanBulletText(str) {
  return String(str || "")
    .replace(/^\d+[\.\)]\s*/, "") // remove leading "1. " or "1) "
    .replace(/^(Core\s*Point\s*\d+:?|Point\s*\d+:?)\s*/i, "") // strip "Core Point 1:"
    .trim();
}

/* ─────────────────────────────────────────
   KEYWORD BOLDING NORMALIZER
   Deterministically wraps key value phrases in ** ** so bolding is
   consistent even when the AI misses some. Applied to intro/solution/bullets
   after generation. Tokens are escaped and matched case-insensitively.
───────────────────────────────────────── */
const BOLD_KEYWORDS = [
  "Charters Union of Business", "Charters Union", "Certified Business Accountant",
  "Digital Growth & Marketing", "Technology & Business Management",
  "CBA™", "DGM™", "TBM™", "AI Career Engine", "7 countries", "7 Countries",
  "100% In-Class Paid Internships", "in-class paid internships", "in-class paid internship",
  "SAP S/4HANA", "TallyPrime", "GST", "TDS", "GA4", "Meta", "Google Ads", "ROAS",
  "KPMG", "PwC", "EY", "Deloitte", "Saudi Aramco", "₹5,555", "₹16,000",
  "No-Cost EMI", "scholarship", "Scholarship", "success fee", "Success Fee",
  "97.7%", "92%", "98%", "95%", "placement rate", "Placement Rate",
  "26.5 LPA", "24.5 LPA", "38.5 LPA", "CTC", "salary jump", "Salary Jump",
  "3.05x", "3.05X", "KVS"
];

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function boldKeywords(text) {
  if (!text) return text;
  let out = String(text);
  // Longest-first so "100% In-Class Paid Internships" wins over the shorter
  // "in-class paid internships" and both don't get half-bolded.
  const sorted = [...BOLD_KEYWORDS].sort((a, b) => b.length - a.length);
  for (const kw of sorted) {
    // Use word boundaries for short keywords (2-4 chars like "EY", "PwC",
    // "GST", "TDS", "Meta") so "EY" doesn't match inside "KEY"/"THEY", and
    // so "PwC"/"EY" get bolded correctly when adjacent to commas/punctuation.
    const needsWordBoundary = kw.replace(/[^a-zA-Z0-9]/g, "").length <= 4;
    const escaped = escapeRegex(kw);
    // Don't match inside/adjacent to an existing **bold** or *bold* span.
    const pattern = needsWordBoundary ? `(?<![\\w*])${escaped}(?![\\w*])` : escaped;
    const re = new RegExp(`(?<![\\w*])${pattern}(?![\\w*])`, "gi");
    out = out.replace(re, (m) => {
      const clean = m.trim();
      if (!clean) return m;
      return `**${clean}**`;
    });
  }
  // Collapse accidental double-bolds like ****X**** → **X**
  out = out.replace(/\*\*(\*+)/g, "**").replace(/(\*+)\*\*/g, "**");
  return out;
}

function buildDynamicStageEmailData({ slotKey = "", funnelStage = "", course = "CBA", name = "Student", aiHeading = "", aiIntro = "", aiSubject = "", aiBullets = [], aiProgramDetails = null, aiEventDetails = null, aiTableData = null, aiDeadline = "", aiClosingNotice = "", aiSolution = "", aiCtaText = "", aiCtaUrl = "", seed = 0, liveData = null }) {
  const isDGM = String(course).toUpperCase().includes("DGM") || String(course).toUpperCase().includes("MARKETING");
  const isTBM = String(course).toUpperCase().includes("TBM") || String(course).toUpperCase().includes("EXEC");
  const sk = String(slotKey || "").toLowerCase();
  const stage = String(funnelStage || "").toUpperCase();

  // Find matching program from live website data (prefer real CBA entry for accounting)
  const matchedProg = (liveData?.programs || []).find((p) => {
    const id = String(p.id || "").toUpperCase();
    const pName = String(p.name || "").toUpperCase();
    if (isDGM) return id.includes("PGDM") || id.includes("DGM") || pName.includes("MARKETING") || pName.includes("GROWTH");
    if (isTBM) return id.includes("EXEC") || id.includes("TBM") || pName.includes("TECHNOLOGY") || pName.includes("MANAGEMENT");
    return id.includes("CBA") || id.includes("ACCOUNT") || pName.includes("ACCOUNT") || pName.includes("CERTIFIED BUSINESS") || id.includes("MBA") || pName.includes("MBA");
  }) || {};

  const programName = matchedProg.name || (isDGM ? "Digital Growth & Marketing (DGM™)" : (isTBM ? "Technology Business Management (TBM™)" : "Certified Business Accountant (CBA™ / MBA)"));
  const verifiedDuration = matchedProg.duration || (isTBM ? "18 Months" : "2 Years");
  const verifiedMode = matchedProg.format || (isTBM ? "Weekend Classes + Supervised Labs" : "Full Time");
  const verifiedEligibility = matchedProg.eligibility || (isTBM ? "Minimum 3+ years work experience" : "Bachelor's Degree / Final-Year Students");
  const verifiedFee = matchedProg.fees?.emi_start ? `EMI from ${matchedProg.fees.emi_start}` : "Flexible No-Cost EMI financing available";
  const verifiedScholarship = matchedProg.fees?.scholarship || "Up to ₹16,000";

  const liveProgramDetails = {
    duration: verifiedDuration,
    mode: verifiedMode,
    eligibility: verifiedEligibility,
    feeFinancing: verifiedFee,
    scholarship: verifiedScholarship
  };
  const liveStartDate = matchedProg.start_date ? `Upcoming Cohort (${matchedProg.start_date})` : "Upcoming Cohort Briefing";

  // Clean and sanitize bullets
  const cleanedBullets = (Array.isArray(aiBullets) ? aiBullets : []).map(cleanBulletText).filter(Boolean);

  // Determine stage index 1..6
  let stageNumber = 1;
  if (sk.includes("1") || stage.includes("1_AWARENESS") || sk.endsWith("_1")) {
    stageNumber = (sk.includes("2") || sk.endsWith("_2")) ? 2 : 1;
  }
  if (sk.includes("2") || sk.endsWith("_2")) stageNumber = 2;
  if (sk.includes("3") || stage.includes("2_ENGAGEMENT") || sk.endsWith("_3")) {
    stageNumber = (sk.includes("4") || sk.endsWith("_4")) ? 4 : 3;
  }
  if (sk.includes("4") || sk.endsWith("_4")) stageNumber = 4;
  if (sk.includes("5") || stage.includes("3_CONVERSION") || sk.endsWith("_5")) {
    stageNumber = (sk.includes("6") || sk.endsWith("_6")) ? 6 : 5;
  }
  if (sk.includes("6") || sk.endsWith("_6")) stageNumber = 6;

  // FORMAT RULE: comparison/table belongs ONLY to Day 2 (Engagement stage —
  // both slots: email_3 and email_4). Day 1 (Awareness) and Day 3 (Conversion)
  // use their normal formats, NEVER comparison. This keeps each day's layout
  // unique: Day1 = intro/simulation, Day2 = comparison/proof, Day3 = urgency/CTA.
  const isDay2 = stageNumber === 3 || stageNumber === 4;
  const format = isDay2
    ? "table"
    : ["simulation", "webinar", "table", "case_study", "urgency", "final_call"][stageNumber - 1] || "simulation";

  const stageSubjects = isDGM ? [
    "Why your degree isn't enough to land a performance marketing role",
    "How Growth Marketers Scale to 8-Figure Ad Budgets",
    "Upcoming Digital Marketing Labs & Live Pathways",
    "From Zero Ad Experience to High-Growth Performance Marketing",
    "Round 1 Priority Admissions & DGM Merit Scholarships",
    "Round 1 Priority Admissions Deadline Notice"
  ] : (isTBM ? [
    "Why traditional management degrees struggle in tech leadership",
    "Architecting Digital Products and Enterprise Scale",
    "Upcoming Technology Management Pathways & Live Labs",
    "From Software Engineer to Enterprise Product Leader",
    "Round 1 Priority Admissions & Executive Scholarships",
    "Round 1 Priority Admissions Deadline Notice"
  ] : [
    "Why your B.Com degree isn't enough to land a corporate accounting job",
    "The system that turns accounting degrees into Big-4 offers",
    "Upcoming Admissions Events & Practical Lab Pathways",
    "From zero job callbacks to corporate accounting placement",
    "Round 1 Priority Admissions & Scholarship Allocation",
    "Round 1 Priority Admissions Deadline Notice"
  ]);

  const stageHeadings = isDGM ? [
    "Bridging university theory and digital growth",
    "Admissions Masterclass: Learning Outside Traditional Classrooms",
    "Upcoming Admissions & Practical Lab Schedule",
    "Bridging the College Gap into High-Growth Hiring",
    "Zero-Risk Financial Math & Scholarship Allocation",
    "Batch Allocation & Round 1 Priority Closing Notice"
  ] : (isTBM ? [
    "Bridging business management and tech reality",
    "Executive Masterclass: Product & Technology Leadership",
    "Upcoming Technology Pathways & Executive Briefings",
    "Accelerating from Middle Management to C-Suite",
    "Zero-Risk Financial Math & Executive Allocation",
    "Batch Allocation & Round 1 Priority Closing Notice"
  ] : [
    "Bridging university theory and corporate reality",
    "Admissions Masterclass: Learning Outside Traditional Classrooms",
    "Upcoming Admissions & Practical Lab Schedule",
    "Bridging the College Gap into Corporate Hiring",
    "Zero-Risk Financial Math & Scholarship Allocation",
    "Batch Allocation & Round 1 Priority Closing Notice"
  ]);

  const defaultSubject = stageSubjects[stageNumber - 1] || stageSubjects[0];
  const defaultHeading = stageHeadings[stageNumber - 1] || stageHeadings[0];

  const defaultIntro = `At **Charters Union**, our industry-led programs bridge theory with hands-on practice so you secure high-growth corporate careers.`;

  // Fallback bullets derived from the LIVE program data (career roles +
  // placement support) — NOT canned marketing copy. Only used if the AI
  // returns no bullets.
  const liveRoleBullets = [
    ...(matchedProg.career_roles || []).slice(0, 3).map((r) => `**${r}** - career track from the ${matchedProg.name || "program"} programme`),
    ...(matchedProg.placement_support || []).slice(0, 2).map((s) => `**${s}** - included in the ${matchedProg.name || "program"} programme`)
  ];
  const defaultBullets = liveRoleBullets.length
    ? liveRoleBullets
    : [
        `**${matchedProg.name || "Charters Union program"}** - ${matchedProg.duration || "career-focused"} programme with verified outcomes`,
        `**${matchedProg.eligibility || "Open eligibility"}** - designed for your career stage`,
        `**${matchedProg.fees?.emi_start || "No-Cost EMI"}** - flexible financing from the programme`,
        `**${matchedProg.placement?.average_ctc || "Verified placement outcomes"}** - real career growth`
      ];

  const activeBullets = cleanedBullets.length ? cleanedBullets : defaultBullets;

  // Program-specific CTA (CBA → CBA page, DGM → DGM page, TBM → TBM page)
  const { getProgramLinks } = require("./programLinks");
  const programLinks = getProgramLinks(course);
  const defaultSolution = `Join Charters Union to fix the gap — the AI Career Engine scores your skills, 100% in-class paid internships place you with real clients across 7 countries, and verified placement outcomes get you hired.`;

  return {
    format,
    subject: aiSubject || defaultSubject,
    heading: aiHeading || defaultHeading,
    intro: aiIntro || defaultIntro,
    bullets: activeBullets,
    simulations: activeBullets,
    programDetails: liveProgramDetails,
    eventDetails: aiEventDetails && Object.keys(aiEventDetails).length ? aiEventDetails : { date: liveStartDate },
    tableData: aiTableData || null,
    deadline: aiDeadline || liveStartDate,
    closingNotice: aiClosingNotice || "",
    solution: aiSolution || defaultSolution,
    ctaText: aiCtaText || "Click to Register",
    ctaUrl: aiCtaUrl || programLinks.pageUrl,
    brochureUrl: programLinks.brochureUrl,
    programName,
    course
  };
}

async function getIntroContent(name, viewerLevel = "NO_ACTIVITY", email = "", externalContext = {}) {
  const viewer = getViewerProfile(viewerLevel);
  const firstName = titleCase(name || "there").split(" ")[0];
  const seed = buildSeed([name, email, viewerLevel, "INTRO"]);
  const contextSummary = summarizePipelineContext(externalContext);

  const slot = externalContext.slot || {};
  const blueprint = externalContext.blueprint || {};
  const course = externalContext.course || slot.course || "CBA";
  const slotKey = slot.slotKey || "";
  const funnelStage = slot.funnelStage || "";

  // LIVE website data (real programs/fees/placements/testimonials)
  const courseCode = safeText(slot.course || externalContext.course || "CBA");
  let websiteContextText = "";
  try {
    const { getWebsiteContext } = require("./websiteContext");
    const website = await getWebsiteContext(courseCode);
    websiteContextText = website?.context
      ? "\n=== LIVE WEBSITE DATA (Charters Union) - USE THIS AS THE PRIMARY SOURCE OF TRUTH ===\n" + website.context + "\n"
      : "";
  } catch (_) {}

  const approvedSubject = safeText(slot.subjectLine || slot.title || "");
  const angleHint = safeText(slot.coreAngle || blueprint.contentDirection || blueprint.emotionalHook);

  const fallback = {
    subject: approvedSubject || (firstName + ", is your career on the growth track?"),
    heading: "Your Next Career Move, Simplified",
    intro: firstName + ", at Charters Union, our industry-led programs bridge theory with hands-on practice so you secure high-growth corporate careers."
  };

  const approvedSubjectClause = approvedSubject
    ? "\n*** MANDATORY: THE APPROVED SUBJECT BELOW IS LAW ***\nYou MUST use the approved subject line VERBATIM as the email subject. Do NOT invent, rephrase, or drift to a different topic. Write the email BODY around this exact subject and angle.\nApproved subject: \"" + approvedSubject + "\"\nApproved angle/topic: \"" + angleHint + "\"\n"
    : "";

  const subjectJsonPrompt = approvedSubject
    ? '"EXACTLY the approved subject line above, verbatim, no changes"'
    : '"an irresistible, curiosity-driven subject line under 8 words"';

  const constraintClause = approvedSubject
    ? '- The "subject" field MUST equal "' + approvedSubject + '" exactly. No deviations.\n'
    : "";

  const prompt = [
    "You are Priya Sharma, Admissions Counselor at Charters Union.",
    "Write a personalized introductory email to " + firstName + ".",
    "",
    emailStageFramework(slot.funnelStage),
    "",
    approvedSubjectClause,
    "",
    "Return JSON only:",
    "{",
    '  "subject": ' + subjectJsonPrompt + ",",
    '  "heading": "a short, hook-filled heading under 6 words that matches the subject",',
    '  "intro": "two or three conversational, high-value paragraphs under 60 words total using markdown **bolding** on key value phrases (e.g. **Certified Business Accountant (CBA™)**, **hands-on simulations**, **KPMG, PwC, Goldman Sachs**)",',
    '  "solution": "one sentence: the concrete fix for the problem raised — naming Charters Union, the AI Career Engine, and the 100% in-class paid internships across 7 countries, grounded in LIVE WEBSITE DATA",',
    '  "bullets": [',
    '    "**Real Skill/Module from LIVE WEBSITE DATA** - concrete detail from the PROGRAMME PAGE DATA (curriculum/career outcomes), not invented",',
    '    "**Real Skill/Module from LIVE WEBSITE DATA** - concrete detail from the PROGRAMME PAGE DATA (curriculum/career outcomes), not invented",',
    '    "**Real Skill/Module from LIVE WEBSITE DATA** - concrete detail from the PROGRAMME PAGE DATA (curriculum/career outcomes), not invented",',
    '    "**Real Skill/Module from LIVE WEBSITE DATA** - concrete detail from the PROGRAMME PAGE DATA (curriculum/career outcomes), not invented"',
    '  ],',
    '  "programDetails": { "duration": "2 Years", "mode": "Full Time", "eligibility": "Bachelor\'s Degree", "feeFinancing": "EMI from ₹5,555/month", "scholarship": "Up to ₹16,000" },',
    '  "eventDetails": { "topic": "session topic", "date": "real event date from LIVE WEBSITE DATA, or \\"Upcoming\\"", "time": "real time from LIVE WEBSITE DATA, or omit", "platform": "real platform from LIVE WEBSITE DATA, or omit", "speakers": "real speakers from LIVE WEBSITE DATA, or omit" },',
    '  "tableData": { "headers": ["Event Type", "Event Focus", "Date & Time", "Venue/Platform", "Registration Link"], "rows": [["...", "...", "...", "...", "https://chartersunion.com/apply"]] },',
    '  "deadline": "real cohort start date from LIVE WEBSITE DATA, or \\"Upcoming\\"",',
    '  "closingNotice": "one concise sentence reinforcing cohort seat status or admissions deadline",',
    '  "ctaText": "CTA button label, e.g. \\"Click to Register\\"",',
    '  "ctaUrl": "https://chartersunion.com/apply"',
    "}",
    "",
    "Constraints:",
    constraintClause,
    '- Mention "Charters Union" in the intro.',
    "- Ground EVERY claim in the LIVE WEBSITE DATA below - use real programs (CBA/DGM/TBM), real fees, real placement figures, real dates.",
    "- Use ONLY the LIVE WEBSITE DATA for all facts. If a fact is NOT in the data, write \"Upcoming\" or omit it - NEVER invent dates, fees, percentages, or recruiters.",
    "- KEYWORDS TO BOLD (wrap EVERY occurrence in ** ): program names (CBA™, DGM™, TBM™), fees (₹5,555, No-Cost EMI, ₹16,000, scholarship), placement (97.7%, 92%, 98%, placement rate, ₹26.5 LPA, ₹24.5 LPA, CTC, salary jump), tools (SAP S/4HANA, TallyPrime, GST, TDS, GA4, Meta, Google Ads), USPs (AI Career Engine, 100% In-Class Paid Internships, 7 countries), recruiters (KPMG, PwC, EY, Deloitte, Saudi Aramco).",
    "- HUMAN TONE: Write like a real admissions counselor — warm, direct, specific. Short sentences. Contractions OK. No corporate filler.",
    "- BANNED (never use): \"I hope this email finds you\", \"world-class\", \"state-of-the-art\", \"cutting-edge\", \"elevate\", \"unlock\", \"seamless\", \"I am excited\", \"we look forward\", \"kindly\", \"please find attached\", \"as per our records\", \"kindly revert\", emojis, excessive exclamation marks.",
    "- SOLUTION: Every problem you raise in the intro MUST be answered with an explicit SOLUTION (the \"solution\" field) naming Charters Union, the AI Career Engine, and the 100% in-class paid internships across 7 countries — pulled from LIVE WEBSITE DATA. Never leave a problem unanswered.",
    "- In the intro and throughout the text, use markdown **bolding** on key value phrases (e.g. **program names**, **cohorts**, **practical skills**, **top recruiters/companies like Bain & Company, Goldman Sachs, KPMG, PwC**, and **salary metrics**).",
    "- In the bullets, NEVER write 'Core Point 1', 'Point 1', or generic numbered labels. Write the bolded skill/module title followed by a dash and the concrete detail — pulled ONLY from the PROGRAMME PAGE DATA (real curriculum terms/courses, career outcomes, skills/tools) in the LIVE WEBSITE DATA below. Do NOT reuse generic marketing bullets; use the actual course/skill names from the data.",
    "- FRESH OPENING HOOK (NO CANNED REPETITION): Do NOT reuse the same generic 'You stare at your B.Com marksheet...' or similar boilerplate opener. The opening sentence of the 'intro' MUST directly address the specific topic, challenge, or question raised in the approved subject line (e.g. if the subject is 'Tally vs SAP S/4HANA', open directly with the gap between local bookkeeping software and enterprise ERPs; if it is a real student story, open directly with their specific background and placement).",
    "- NO GREETING IN INTRO: Do NOT include 'Dear [Name],' or 'Dear Student,' or 'Hi' in the 'intro' field — start directly with the first sentence of body copy. The layout template adds the greeting automatically.",
    "- TABLE FORMAT DATA PURITY: When format is table (Day 2), generate a clean 3-column comparison table (e.g. headers: ['Dimension / Focus', 'Traditional College / Degree', 'Charters Union Practical Track']). Do NOT include webinar columns like 'Venue', 'Zoom', or 'Registration Link' inside a comparison table.",
    "- MANDATORY PERSON-NAME STORY INTEGRATION: If the approved subject line or heading contains a person's name (e.g. 'Ravi Patel', 'Sunita Das', 'Afreen Khan'), the VERY FIRST SENTENCE of the 'intro' MUST explicitly name that person and describe their specific starting dilemma, how they joined Charters Union, and how they secured their named placement role. NEVER write generic text without introducing the named person.",
    "- Use real FACULTY names/credentials from the REAL FACULTY section when mentioning mentors/instructors (e.g. CA Sudip Banarjee — MD Morgan Stanley). Never invent faculty.",
    "- Do NOT use a placeholder \"Link\" for the Registration Link - write the real CTA URL (https://chartersunion.com/apply).",
    websiteContextText,
    "- Tone: " + viewer.tone,
    "- Pipeline brief: " + contextSummary,
    "- The email MUST follow the EMAIL STAGE framework above.",
    "- The bullets MUST directly elaborate on the approved angle/topic instead of generic lists.",
    "- No placeholders."
  ].join("\n");

  const ai = await tryAiVariation(prompt, fallback, 50, approvedSubject ? null : 55, "intro-email");

  let liveData = null;
  try {
    const { fetchWebsiteData } = require("./websiteContext");
    liveData = await fetchWebsiteData();
  } catch (_) {}

  const dynamicData = buildDynamicStageEmailData({
    slotKey,
    funnelStage,
    course,
    name,
    aiHeading: ai.heading,
    aiIntro: ai.intro,
    aiSubject: ai.subject,
    aiBullets: Array.isArray(ai.bullets) ? ai.bullets : [],
    aiProgramDetails: ai.programDetails || null,
    aiEventDetails: ai.eventDetails || null,
    aiTableData: ai.tableData || null,
    aiDeadline: ai.deadline || "",
    aiClosingNotice: ai.closingNotice || "",
    aiSolution: ai.solution || "",
    aiCtaText: ai.ctaText || "",
    aiCtaUrl: ai.ctaUrl || "",
    seed,
    liveData
  });

  return {
    tag: "INTRO",
    subject: dynamicData.subject || ai.subject,
    heading: dynamicData.heading || ai.heading,
    intro: boldKeywords(dynamicData.intro || ai.intro),
    format: dynamicData.format,
    stats: dynamicData.stats || [],
    simulations: (dynamicData.simulations || []).map(boldKeywords),
    programDetails: dynamicData.programDetails || null,
    eventDetails: dynamicData.eventDetails || null,
    tableData: dynamicData.tableData || null,
    deadline: dynamicData.deadline || "",
    closingNotice: boldKeywords(dynamicData.closingNotice || ""),
    bullets: (dynamicData.bullets || []).map(boldKeywords),
    solution: boldKeywords(dynamicData.solution || ""),
    ctaText: dynamicData.ctaText || "Click to Register",
    ctaUrl: dynamicData.ctaUrl || "https://chartersunion.com/apply",
    brochureUrl: dynamicData.brochureUrl || "",
    programs: buildProgramList(seed)
  };
}

async function getFollowupContent(name, course, viewerLevel = "NO_ACTIVITY", session = 1, question = null, email = "", externalContext = {}) {
  const normalizedQuestion = cleanQuestion(question);
  const inferredProgram = findProgram(normalizedQuestion) || findProgram(course);
  const viewer = getViewerProfile(viewerLevel);
  const detectedIntent = normalizedQuestion
    ? String(await detectIntent(normalizedQuestion) || "OTHER").toUpperCase()
    : "OTHER";
  const seed = buildSeed([name, email, course, viewerLevel, session, normalizedQuestion]);
  const contextSummary = summarizePipelineContext(externalContext);
  const firstName = titleCase(name || "there").split(" ")[0];

  // LIVE website data (real programs/fees/placements/testimonials)
  const followSlot = externalContext.slot || {};
  const followCourse = safeText(followSlot.course || course || externalContext.course || "CBA");
  let websiteContextText = "";
  try {
    const { getWebsiteContext } = require("./websiteContext");
    const website = await getWebsiteContext(followCourse);
    websiteContextText = website?.context
      ? "\n=== LIVE WEBSITE DATA (Charters Union) - USE THIS AS THE PRIMARY SOURCE OF TRUTH ===\n" + website.context + "\n"
      : "";
  } catch (_) {}

  const resolvedQuestion = resolveQuestionInsight(detectedIntent, inferredProgram, normalizedQuestion);
  const intent = resolvedQuestion.intent;
  const insight = resolvedQuestion.insight;

  let fallback;

  // Slot-aware override: if the calendar gave us an approved subject/title,
  // prefer it so follow-ups stay on the slot's topic even when AI fails.
  const followSubject = safeText(followSlot.subjectLine || followSlot.title || "");
  const followAngle = safeText(followSlot.coreAngle || "");

  const progName = inferredProgram?.name || "Charters Union";
  const intentTopic = getIntentTopic(intent);

  if (normalizedQuestion) {
    fallback = {
      subject: pickVariant([
        "Regarding your question about " + intentTopic,
        "Answering your query on " + progName,
        firstName + ", quick details regarding your question"
      ], seed),
      heading: pickVariant([
        resolvedQuestion.usedFallback ? "How I Can Help" : "Your Question, Answered Clearly",
        insight.heading,
        "Here Are the Key Details",
        "More on " + titleCase(intentTopic)
      ], seed),
      intro: resolvedQuestion.usedFallback
        ? (firstName + ", I could not find that exact detail in our current records. I have shared the main areas I can help with from Charters Union below.")
        : (firstName + ", thanks for your question. Here is a brief answer first, followed by a few additional details from Charters Union that may help with your decision.")
    };
  } else if (session === 1) {
    fallback = {
      subject: pickVariant([
        "A quick follow-up on " + progName,
        firstName + ", did you have any questions about the program?",
        "Highlights you might like: " + progName
      ], seed),
      heading: pickVariant([
        "A Short Follow-Up",
        "A Better Look at the Program",
        "Why Students Review Us Closely"
      ], seed),
      intro: firstName + ", I wanted to share a quick follow-up from Charters Union. These are the main points students usually review early."
    };
  } else if (session === 2) {
    fallback = {
      subject: pickVariant([
        "Placement highlights and career outcomes: " + progName,
        firstName + ", a quick look at program ROI and CTC stats",
        "Where our alumni work - " + progName
      ], seed),
      heading: pickVariant([
        "A Closer Look at Outcomes",
        "Career Outcome Highlights",
        "A Quick ROI Snapshot"
      ], seed),
      intro: firstName + ", here is a short follow-up focused on the main outcome details from Charters Union. I have kept it brief and practical."
    };
  } else {
    fallback = {
      subject: pickVariant([
        "Final batch details and application steps for " + progName,
        "Important final update regarding " + progName,
        "Last opportunity to join the upcoming cohort"
      ], seed),
      heading: pickVariant([
        normalizedQuestion ? "Important Final Details" : "Final Key Details",
        normalizedQuestion ? "Final Next-Step Information" : "Important Next-Step Details",
        normalizedQuestion ? "Final Follow-Up on Your Question" : "A Quick Last Look"
      ], seed),
      intro: normalizedQuestion
        ? (firstName + ", I wanted to send one final follow-up based on your question. Along with the brief answer, I have included the main next-step details that may help you decide.")
        : (firstName + ", this is a final follow-up from Charters Union. Based on your interest, these are the main details to review before completing the next step.")
    };
  }

  const followSubjectClause = followSubject
    ? "\n*** MANDATORY: THE APPROVED SUBJECT BELOW IS LAW ***\nYou MUST use the approved subject line VERBATIM as the email subject. Do NOT invent, rephrase, or drift to a different topic. Write the email BODY around this exact subject and angle.\nApproved subject: \"" + followSubject + "\"\nApproved angle/topic: \"" + followAngle + "\"\n"
    : "";

  const followSubjectJsonPrompt = followSubject
    ? '"EXACTLY the approved subject line above, verbatim, no changes"'
    : '"a catchy, click-worthy email subject line under 8 words, utilizing their name if natural"';

  const followConstraintClause = followSubject
    ? '- The "subject" field MUST equal "' + followSubject + '" exactly. No deviations.\n'
    : "";

  const prompt = [
    "You are Priya Sharma, Admissions Counselor at Charters Union.",
    "Write a catchy, highly engaging follow-up email to " + firstName + ".",
    "",
    emailStageFramework(followSlot.funnelStage),
    "",
    followSubjectClause,
    "",
    "Return JSON only:",
    "{",
    '  "subject": ' + followSubjectJsonPrompt + ",",
    '  "heading": "a short, hook-filled heading under 6 words that matches the subject",',
    '  "intro": "two or three conversational, value-focused sentences under 50 words total, opening the topic and highlighting program value. Use markdown **bolding** on key value phrases (program names, fees, placement %, CTC, tools, recruiters).",',
    '  "solution": "one sentence: the concrete fix for the problem raised — naming Charters Union, the AI Career Engine, and the 100% in-class paid internships across 7 countries, grounded in LIVE WEBSITE DATA"',
    "}",
    "",
    "Context:",
    "- Session: " + session,
    "- Viewer level: " + viewerLevel,
    "- Question: " + (normalizedQuestion || "none"),
    "- Course/Program: " + (inferredProgram?.name || course || "our programs"),
    "- Tone: " + viewer.tone,
    "- Ground every claim in the LIVE WEBSITE DATA below - use the real programs (CBA/DGM/TBM).",
    websiteContextText,
    "- KEYWORDS TO BOLD (wrap EVERY occurrence in ** ): program names (CBA™, DGM™, TBM™), fees (₹5,555, No-Cost EMI, ₹16,000, scholarship), placement (97.7%, 92%, 98%, placement rate, ₹26.5 LPA, ₹24.5 LPA, CTC, salary jump), tools (SAP S/4HANA, TallyPrime, GST, TDS, GA4, Meta, Google Ads), USPs (AI Career Engine, 100% In-Class Paid Internships, 7 countries), recruiters (KPMG, PwC, EY, Deloitte, Saudi Aramco).",
    "- HUMAN TONE: Write like a real admissions counselor — warm, direct, specific. Short sentences. Contractions OK. No corporate filler.",
    "- BANNED (never use): \"I hope this email finds you\", \"world-class\", \"state-of-the-art\", \"cutting-edge\", \"elevate\", \"unlock\", \"seamless\", \"I am excited\", \"we look forward\", \"kindly\", \"please find attached\", \"as per our records\", \"kindly revert\", emojis, excessive exclamation marks.",
    "- SOLUTION: Every problem you raise MUST be answered with an explicit SOLUTION (the \"solution\" field) naming Charters Union, the AI Career Engine, and the 100% in-class paid internships across 7 countries — pulled from LIVE WEBSITE DATA. Never leave a problem unanswered.",
    "- FRESH OPENING (NO REPETITION): Open directly on the specific topic and value proposition of the approved subject without reusing canned boilerplate openers.",
    "- ZERO FAKE NAMES: Use only verified alumni/students from REAL STUDENT STORIES in the LIVE WEBSITE DATA below. Never invent names or unverified outcomes.",
    "- Pipeline and campaign brief: " + contextSummary,
    "- The email MUST follow the EMAIL STAGE framework above.",
    followConstraintClause,
    "- Do not invent any statistics or claims."
  ].join("\n");

  const ai = await tryAiVariation(prompt, fallback, 50, null, "followup-email");

  const { getProgramLinks } = require("./programLinks");
  const programLinks = getProgramLinks(course || "CBA");

  return {
    tag: normalizedQuestion ? "FOLLOWUP_QUESTION" : "FOLLOWUP",
    subject: ai.subject,
    heading: ai.heading,
    intro: boldKeywords(
      normalizedQuestion
        ? buildQuestionFollowupIntro({
            firstName,
            session,
            insight,
            intent,
            program: inferredProgram,
            aiIntro: ai.intro
          })
        : ai.intro
    ),
    solution: boldKeywords(ai.solution || ""),
    ctaText: ai.ctaText || "Click to Register",
    ctaUrl: programLinks.pageUrl,
    brochureUrl: programLinks.brochureUrl,
    stats: getProgramStats(inferredProgram),
    program: summarizeProgram(inferredProgram),
    bullets: buildFollowupBullets({
      session,
      viewerLevel,
      program: inferredProgram,
      question: normalizedQuestion,
      intent,
      seed
    }).map(boldKeywords)
  };
}

async function getReplyContent(userMessage, intent = "OTHER", options = {}) {
  const normalizedIntent = safeText(intent || "OTHER").toUpperCase() || "OTHER";
  const question = cleanQuestion(userMessage);
  const program = findProgram(question) || findProgram(options.course);
  const resolvedQuestion = resolveQuestionInsight(normalizedIntent, program, question);
  const insight = resolvedQuestion.insight;
  const seed = buildSeed([options.userKey, options.email, question, normalizedIntent]);
  const firstName = titleCase(options.name || "there").split(" ")[0];

  const fallback = {
    heading: pickVariant([
      resolvedQuestion.usedFallback ? "How I Can Help" : "Answering Your Question",
      insight.heading,
      "Here Are the Main Details"
    ], seed),
    intro: resolvedQuestion.usedFallback
      ? (firstName + ", I could not find that exact detail in our current records. I can best help with Charters Union program-related queries, so I have shared the relevant areas below.")
      : normalizedIntent === "IRRELEVANT"
      ? (firstName + ", thank you for your message. I can best help with Charters Union program-related queries, so I have shared the relevant areas below.")
      : (firstName + ", thanks for reaching out. I have shared the most relevant details from Charters Union below.")
  };

  const prompt = [
    "You are Priya Sharma from Charters Union.",
    "",
    "Return JSON only:",
    "{",
    '  "heading": "short heading",',
    '  "intro": "exactly two short sentences, under 34 words total, factual and natural"',
    "}",
    "",
    "Context:",
    "- Intent: " + normalizedIntent,
    "- Question: " + question,
    "- Do not invent any statistics or claims."
  ].join("\n");

  const ai = await tryAiVariation(prompt, fallback, 34, null, "reply-email");

  return {
    tag: "REPLY_" + resolvedQuestion.intent,
    heading: ai.heading,
    intro: ai.intro,
    stats: getProgramStats(program),
    program: summarizeProgram(program),
    bullets: insight.bullets.slice(0, 4)
  };
}

async function buildReplyContent(userMessage, intent = "OTHER", options = {}) {
  return getReplyContent(userMessage, intent, options);
}

module.exports = {
  buildDynamicStageEmailData,
  getIntroContent,
  getFollowupContent,
  getReplyContent,
  buildReplyContent
};
