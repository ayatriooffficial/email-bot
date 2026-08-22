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
    return [
      maybeStat("Highest CTC", home?.placement_highlights?.highest_ctc),
      maybeStat("Average CTC", home?.placement_highlights?.average_ctc),
      maybeStat("Placement Rate", "95%"),
      maybeStat("Recruiters", home?.placement_highlights?.recruiters)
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
      intro: `I can help with **programs**, **fees**, **eligibility**, **admissions**, and **placements** related to Charters Union of Business.`,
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
    "2_ENGAGEMENT": `EMAIL STAGE: Engagement (${stage})
- Deliver proof: placements, faculty, ROI, testimonials (LIVE website data only).
- Contrast before/after in one tight line.
- INVITE A REPLY or a question at the end ('Want the breakdown? Just reply.').
- Tone: credible, concrete, peer-to-peer.`,
    "3_CONVERSION": `EMAIL STAGE: Conversion (${stage})
- Drive action: upcoming batch, deadlines, seats, scholarship, EMI.
- Remove friction: EMI, duration, application steps.
- Clear single CTA: apply / talk to a counselor. Honest urgency — no fake scarcity.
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
    "**Placement rate:** 95%",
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

async function tryAiVariation(prompt, fallback, maxWords = 50, maxSubjectChars = null, caller = "email") {
  // NO hardcoded fallback — if AI fails, throw so the caller marks the
  // slot GENERATION FAILED visibly instead of sending canned content.
  console.log(`  [EmailContent] 🚀 Generating ${caller} content via provider router...`);

  let lastErr = null;
  // Retry the whole chain up to 2x — a provider that returns <think>/garbage
  // on attempt 1 often gives clean JSON on attempt 2 (different provider).
  for (let attempt = 1; attempt <= 2; attempt++) {
    const raw = await askAI(prompt, 600, { json: true, temperature: 0.7, caller });
    // Strip <think>...</think> reasoning blocks + anything before the first {
    let clean = safeText(raw)
      .replace(/<think>[\s\S]*?<\/think>/g, "")
      .replace(/<think>[\s\S]*/g, "")
      .replace(/```json|```/g, "")
      .trim();
    const firstBrace = clean.indexOf("{");
    if (firstBrace > 0) clean = clean.slice(firstBrace);

    let parsed;
    try {
      parsed = JSON.parse(clean);
    } catch (e) {
      lastErr = e;
      console.warn(`  [EmailContent] ⚠️ ${caller} — attempt ${attempt}: JSON parse failed (${e.message}). Raw:`, raw.slice(0, 120));
      if (attempt === 2) {
        console.error(`  [EmailContent] ❌ ${caller} — both attempts failed. Last raw:`, raw.slice(0, 400));
        throw new Error(`Email AI returned invalid JSON: ${e.message}`);
      }
      continue; // retry chain
    }

    const heading = safeText(parsed.heading);
    const subject = safeText(parsed.subject);
    const intro = compactIntro(parsed.intro);

    if (!intro || !subject || !heading || intro.split(/\s+/).length > maxWords) {
      lastErr = new Error("Email AI returned incomplete content");
      console.warn(`  [EmailContent] ⚠️ ${caller} — attempt ${attempt}: incomplete content — retrying...`);
      if (attempt === 2) throw lastErr;
      continue;
    }

    if (maxSubjectChars && subject.length > maxSubjectChars) {
      lastErr = new Error("Email AI subject too long");
      if (attempt === 2) throw lastErr;
      continue;
    }

    console.log(`  [EmailContent] ✅ ${caller} content ready — subject: "${subject.slice(0, 60)}"`);
    return { heading, intro, subject };
  }

  throw lastErr || new Error(`Email AI generation failed for ${caller}`);
}

function buildDynamicStageEmailData({ slotKey = "", funnelStage = "", course = "CBA", name = "Student", aiHeading = "", aiIntro = "", aiSubject = "", seed = 0 }) {
  const isDGM = String(course).toUpperCase().includes("DGM") || String(course).toUpperCase().includes("MARKETING");
  const programName = isDGM ? "Digital Growth & Marketing (DGM™)" : "Certified Business Accountant (CBA™ / MBA)";
  const sk = String(slotKey || "").toLowerCase();
  const stage = String(funnelStage || "").toUpperCase();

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

  // Format 1: Simulations & Curriculum
  if (stageNumber === 1) {
    return {
      format: "simulation",
      heading: aiHeading || "Experience Careers Through Live Simulations",
      intro: aiIntro || ("At Charters Union of Business, admissions are now open for the " + programName + ", bridging theory with hands-on practice."),
      stats: [
        { label: "HIGHEST CTC", value: isDGM ? "₹24.50 LPA" : "₹26.50 LPA" },
        { label: "AVERAGE CTC", value: isDGM ? "₹8.50 LPA" : "₹10.20 LPA" },
        { label: "PLACEMENT RATE", value: isDGM ? "92%" : "97.7%" },
        { label: "RECRUITERS", value: "1500+" }
      ],
      simulations: isDGM ? [
        "Performance Advertising: Run live Meta & Google ad campaigns with real budgets & ROAS targets",
        "AI Marketing Automations: Build automated content engines & full-funnel lead tracking workflows",
        "Search Engine Optimization: Conduct enterprise technical SEO audits & programmatic ranking",
        "Data Analytics & Storytelling: Analyze customer retention & acquisition in Mixpanel & GA4",
        "Global Brand Strategy: Grow revenue and market share for high-growth tech brands in 7 countries"
      ] : [
        "Corporate Accounting & ERP: Run end-to-end ledger closing in SAP S/4HANA & TallyPrime",
        "Tax Compliance & Return Filing: Live corporate GST filing, TDS reconciliations & audit defense",
        "Financial Modelling & Valuation: Build dynamic 3-statement models, DCF & M&A valuations",
        "Global Financial Operations: Process cross-border AP/AR for MNC clients across 7 countries",
        "Corporate Communication: Master boardroom presentations, 1:1 negotiation & English interviews"
      ],
      bullets: isDGM ? [
        "**Performance Advertising:** Run live Meta & Google ad campaigns with real budgets & ROAS targets",
        "**AI Marketing Automations:** Build automated content engines & full-funnel lead tracking workflows",
        "**Search Engine Optimization:** Conduct enterprise technical SEO audits & programmatic ranking",
        "**Data Analytics & Storytelling:** Analyze customer retention & acquisition in Mixpanel & GA4",
        "**Global Brand Strategy:** Grow revenue and market share for high-growth tech brands in 7 countries"
      ] : [
        "**Corporate Accounting & ERP:** Run end-to-end ledger closing in SAP S/4HANA & TallyPrime",
        "**Tax Compliance & Return Filing:** Live corporate GST filing, TDS reconciliations & audit defense",
        "**Financial Modelling & Valuation:** Build dynamic 3-statement models, DCF & M&A valuations",
        "**Global Financial Operations:** Process cross-border AP/AR for MNC clients across 7 countries",
        "**Corporate Communication:** Master boardroom presentations, 1:1 negotiation & English interviews"
      ],
      programDetails: {
        duration: "7 Months (3 Months Foundation + 4 Months In-Class Paid Internship)",
        mode: "In-Class (Kolkata Hub) / Hybrid (Live Supervised Labs)",
        eligibility: "Final-Year Students / Graduates / Working Professionals",
        feeFinancing: "INR 35,000 – 50,000 | No-Cost EMI from INR 5,555/mo",
        scholarship: "Up to INR 16,000 (Round 1 Intake)"
      }
    };
  }

  // Format 2: Masterclass & Faculty Webinar
  if (stageNumber === 2) {
    return {
      format: "webinar",
      heading: aiHeading || "Admissions Masterclass: Learning Outside Traditional Classrooms",
      intro: aiIntro || "Join our Admissions Leadership and recent alumni placed at KPMG, PwC, and top digital agencies to understand our practical learning model.",
      eventDetails: {
        topic: ("Inside the Curriculum: Real-world mastery for " + programName),
        date: "Upcoming Cohort Briefing",
        time: "10:00 AM – 11:30 AM",
        platform: "Campus & Live Interactive Zoom",
        speakers: "Industry Mentors & Admissions Leadership (Top 1% CXOs & Big 4 Alumni)"
      },
      stats: [
        { label: "AVERAGE SALARY", value: isDGM ? "₹14.20 LPA" : "₹26.50 LPA" },
        { label: "SALARY JUMP", value: "3.05x" },
        { label: "BATCH SIZE", value: "Limited 40" },
        { label: "GLOBAL REACH", value: "7 Countries" }
      ],
      bullets: [
        "**In-Class Paid Internships:** How students execute real corporate mandates under faculty supervision.",
        "**Hands-on Simulations:** Live roleplay as financial analysts, controllers, and growth strategists.",
        "**AI Career Engine:** Real-time skill gap scoring and automated mock interviews.",
        "**Global Immersions:** International project exposure and alumni networks across 7 countries."
      ]
    };
  }

  // Format 3: Tabular Comparison & Events
  if (stageNumber === 3) {
    return {
      format: "table",
      heading: aiHeading || "Upcoming Admissions & Practical Lab Events Schedule",
      intro: aiIntro || "Round 1 Applications for Charters Union Career Programmes are now open. Explore our upcoming live sessions below.",
      tableData: {
        headers: ["Event Type", "Event Topic", "Date & Time", "Platform", "Registration"],
        rows: [
          ["Admissions Webinar", isDGM ? "Performance Marketing & AI Workflows" : "Inside the Curriculum for CBA with CA/CFA Pathways", "Thursday, 7 PM – 8 PM", "Live Zoom", "Free Access"],
          ["Campus Immersion", isDGM ? "Live Ad Budget & Creative Studio Tour" : "Live ERP & Financial Modelling Lab Tour", "Saturday, 11 AM – 1 PM", "Kolkata Hub / Zoom", "Free Access"],
          ["Career Masterclass", isDGM ? "Landing High-Paying Agency & Brand Roles" : "Degree vs Job-Readiness: Securing Big 4 Offers", "Sunday, 11 AM – 12 PM", "Live Zoom", "Free Access"]
        ]
      },
      bullets: [
        "**Admissions Webinar:** Deep-dive into curriculum and career roadmaps with admissions deans.",
        "**Campus Immersion:** Walk through our live ERP & Digital Advertising lab facilities.",
        "**Career Masterclass:** How to bypass ATS filters and secure direct interviews with Big 4 recruiters."
      ]
    };
  }

  // Format 4: Case Study & Career ROI
  if (stageNumber === 4) {
    return {
      format: "case_study",
      heading: aiHeading || "From 40 Rejections to a Big 4 Corporate Offer",
      intro: aiIntro || "Discover how recent graduates bridge the gap between traditional college degrees and high-paying corporate roles through paid internships.",
      stats: [
        { label: "STARTING SALARY", value: isDGM ? "₹14.20 LPA" : "₹26.50 LPA" },
        { label: "SALARY HIKE", value: "3.05x" },
        { label: "PLACEMENT RATE", value: isDGM ? "92%" : "97.7%" },
        { label: "HIRING FIRM", value: isDGM ? "Google Partner" : "PwC / KPMG" }
      ],
      bullets: [
        "**Background:** Trapped with traditional theory and getting zero corporate callbacks.",
        "**Intervention:** 4 months of intensive ERP / live advertising campaign execution with real tools.",
        "**Milestone:** 100% In-class paid corporate internship delivering for MNC clients.",
        "**Outcome:** 3.05x salary jump and offer from Tier 1 multinational corporation."
      ]
    };
  }

  // Format 5: Urgency & Scholarship Deadline
  if (stageNumber === 5) {
    return {
      format: "urgency",
      heading: aiHeading || "3 Days Left: Priority Consideration & Scholarship Deadline",
      intro: aiIntro || "Only 3 days left to complete your priority application for Round 1 admissions to the Charters Union Career Programs.",
      deadline: "Upcoming Batch Intake (Strict Deadline)",
      stats: [
        { label: "SCHOLARSHIP", value: "Up to ₹16,000" },
        { label: "SEAT BOOKING", value: "₹2,000 Lock" },
        { label: "EMI OPTION", value: "₹5,555/mo" },
        { label: "RECRUITERS", value: "1500+" }
      ],
      bullets: [
        "**Priority consideration** in the placement & corporate allocation process.",
        "**Exclusive scholarship opportunities** up to ₹16,000 for Round 1 applicants.",
        "**Zero-risk seat booking** locked at just ₹2,000.",
        "**Real-world learning** from Top 1% Industry leaders and Fortune 500 CXOs."
      ]
    };
  }

  // Format 6: Final Admissions Office Notice
  return {
    format: "final_call",
    heading: aiHeading || "Final Admissions Notice: Batch Intake Closing",
    intro: aiIntro || "Round 1 Admissions for Charters Union will officially close this week. All remaining corporate placement seats are allocated on a first-interview basis.",
    closingNotice: "This is the final confirmation notice for the upcoming cohort. Seats and scholarship allocations will expire upon batch closing.",
    stats: [
      { label: "REMAINING SEATS", value: "Last 6 Seats" },
      { label: "ADMISSIONS DESK", value: "Active Now" },
      { label: "HELPLINE", value: "+91 9836465083" },
      { label: "ENROLLMENT", value: "Zero Paperwork" }
    ],
    bullets: [
      "**Application Review:** Final intake cohort evaluation in progress.",
      "**Admissions Helpline:** Immediate counseling support at +91 9836465083.",
      "**Direct Student Portal:** Complete your enrollment online with zero paperwork."
    ]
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
  let websiteContextText = "";
  try {
    const { getWebsiteContext } = require("./websiteContext");
    const website = await getWebsiteContext();
    websiteContextText = website?.context
      ? "\n=== LIVE WEBSITE DATA (Charters Union) - USE THIS AS THE PRIMARY SOURCE OF TRUTH ===\n" + website.context + "\n"
      : "";
  } catch (_) {}

  const approvedSubject = safeText(slot.subjectLine || slot.title || "");
  const angleHint = safeText(slot.coreAngle || blueprint.contentDirection || blueprint.emotionalHook);

  const fallback = {
    subject: approvedSubject || (firstName + ", is your career on the growth track?"),
    heading: "Your Next Career Move, Simplified",
    intro: firstName + ", at Charters Union of Business, our industry-led programs bridge theory with hands-on practice so you secure high-growth corporate careers."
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
    "You are Priya Sharma, Admissions Counselor at Charters Union of Business.",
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
    '  "intro": "two or three conversational, high-value sentences under 50 words total that open the topic and create genuine interest"',
    "}",
    "",
    "Constraints:",
    constraintClause,
    '- Mention "Charters Union of Business" in the intro.',
    "- Ground every claim in the LIVE WEBSITE DATA below - use real programs (CBA/DGM/TBM).",
    websiteContextText,
    "- Tone: " + viewer.tone,
    "- Pipeline brief: " + contextSummary,
    "- The email MUST follow the EMAIL STAGE framework above.",
    "- No placeholders."
  ].join("\n");

  const ai = await tryAiVariation(prompt, fallback, 50, approvedSubject ? null : 55, "intro-email");

  const dynamicData = buildDynamicStageEmailData({
    slotKey,
    funnelStage,
    course,
    name,
    aiHeading: ai.heading,
    aiIntro: ai.intro,
    aiSubject: ai.subject,
    seed
  });

  return {
    tag: "INTRO",
    subject: ai.subject,
    heading: dynamicData.heading,
    intro: dynamicData.intro,
    format: dynamicData.format,
    stats: dynamicData.stats || [],
    simulations: dynamicData.simulations || [],
    programDetails: dynamicData.programDetails || null,
    eventDetails: dynamicData.eventDetails || null,
    tableData: dynamicData.tableData || null,
    deadline: dynamicData.deadline || "",
    closingNotice: dynamicData.closingNotice || "",
    bullets: dynamicData.bullets || [],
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
  let websiteContextText = "";
  try {
    const { getWebsiteContext } = require("./websiteContext");
    const website = await getWebsiteContext();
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
  const followSlot = externalContext.slot || {};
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
        ? (firstName + ", I could not find that exact detail in our current records. I have shared the main areas I can help with from Charters Union of Business below.")
        : (firstName + ", thanks for your question. Here is a brief answer first, followed by a few additional details from Charters Union of Business that may help with your decision.")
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
      intro: firstName + ", I wanted to share a quick follow-up from Charters Union of Business. These are the main points students usually review early."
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
      intro: firstName + ", here is a short follow-up focused on the main outcome details from Charters Union of Business. I have kept it brief and practical."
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
        : (firstName + ", this is a final follow-up from Charters Union of Business. Based on your interest, these are the main details to review before completing the next step.")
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
    "You are Priya Sharma, Admissions Counselor at Charters Union of Business.",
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
    '  "intro": "two or three conversational, value-focused sentences under 50 words total, opening the topic and highlighting program value."',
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
    "- Pipeline and campaign brief: " + contextSummary,
    "- The email MUST follow the EMAIL STAGE framework above.",
    followConstraintClause,
    "- Do not invent any statistics or claims."
  ].join("\n");

  const ai = await tryAiVariation(prompt, fallback, 50, null, "followup-email");

  return {
    tag: normalizedQuestion ? "FOLLOWUP_QUESTION" : "FOLLOWUP",
    subject: ai.subject,
    heading: ai.heading,
    intro: normalizedQuestion
      ? buildQuestionFollowupIntro({
          firstName,
          session,
          insight,
          intent,
          program: inferredProgram,
          aiIntro: ai.intro
        })
      : ai.intro,
    stats: getProgramStats(inferredProgram),
    program: summarizeProgram(inferredProgram),
    bullets: buildFollowupBullets({
      session,
      viewerLevel,
      program: inferredProgram,
      question: normalizedQuestion,
      intent,
      seed
    })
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
      ? (firstName + ", I could not find that exact detail in our current records. I can best help with Charters Union of Business program-related queries, so I have shared the relevant areas below.")
      : normalizedIntent === "IRRELEVANT"
      ? (firstName + ", thank you for your message. I can best help with Charters Union of Business program-related queries, so I have shared the relevant areas below.")
      : (firstName + ", thanks for reaching out. I have shared the most relevant details from Charters Union of Business below.")
  };

  const prompt = [
    "You are Priya Sharma from Charters Union of Business.",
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
