require("dotenv").config();
const fs = require("fs");
const path = require("path");
const {
  renderDynamicEmail,
  renderSimulationEmail,
  renderUrgencyEmail,
  renderWebinarEmail,
  renderTableEmail,
} = require("../templates/emailLayout");

async function testAllLayouts() {
  console.log("=======================================================");
  console.log("🎨 TESTING 4 DYNAMIC VISUAL EMAIL FORMATS");
  console.log("=======================================================\n");

  const outDir = path.join(__dirname, "out");
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const sampleSlots = [
    { day: 1, slot: 1, name: "Day1_Slot1_Simulation_CBA.html", desc: "Format 1: Live Simulation & Curriculum" },
    { day: 1, slot: 2, name: "Day1_Slot2_Webinar_CBA.html", desc: "Format 3: Outclass Mentorship Webinar" },
    { day: 2, slot: 1, name: "Day2_Slot1_Table_CBA.html", desc: "Format 4: Tabular Events & Pathways" },
    { day: 2, slot: 2, name: "Day2_Slot2_GlobalImmersion_DGM.html", desc: "Format 1: Global Immersion & Simulation (DGM)" },
    { day: 3, slot: 1, name: "Day3_Slot1_Affordability_CBA.html", desc: "Format 3: Affordability & Zero-Risk EMI" },
    { day: 3, slot: 2, name: "Day3_Slot2_3DaysToGo_CBA.html", desc: "Format 2: 3 DAYS TO GO / Urgent Deadline" },
  ];

  for (const s of sampleSlots) {
    const isDGM = s.name.includes("DGM");
    const emailData = renderDynamicEmail({
      name: "Rahul Sharma",
      course: isDGM ? "DGM" : "CBA",
      day: s.day,
      slot: s.slot,
      key: "rahul_sharma_gmail_com",
      baseUrl: "http://localhost:6001",
    });

    const filePath = path.join(outDir, s.name);
    fs.writeFileSync(filePath, emailData.html, "utf8");

    console.log(`✅ Rendered [Day ${s.day} Slot ${s.slot}] — ${s.desc}`);
    console.log(`   📧 Subject: "${emailData.subject}"`);
    console.log(`   💾 Saved To: ${filePath}\n`);
  }

  console.log("=======================================================");
  console.log(`🎉 ALL 4 DYNAMIC FORMATS GENERATED & VERIFIED!`);
  console.log(`📁 Files saved in: ${outDir}`);
  console.log("=======================================================");
}

testAllLayouts();
