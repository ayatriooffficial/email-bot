require("dotenv").config();
const { runEmailSandboxCampaign, getSandboxStatus } = require("../services/sandboxRunner");

async function main() {
  const args = process.argv.slice(2);
  let targetEmail = process.env.SANDBOX_EMAIL || "omshukla@chartersunion.com";
  let course = process.env.SANDBOX_COURSE || "CBA";
  let delaySec = Number(process.env.SANDBOX_FAST_DELAY_SEC || 10);
  let name = process.env.SANDBOX_NAME || "Candidate";
  let approvedOnly = false;
  let stages = 6;

  for (const arg of args) {
    if (arg.startsWith("--email=")) targetEmail = arg.split("=")[1].trim();
    if (arg.startsWith("--course=")) course = arg.split("=")[1].trim().toUpperCase();
    if (arg.startsWith("--delay=")) delaySec = Number(arg.split("=")[1].trim());
    if (arg.startsWith("--name=")) name = arg.split("=")[1].trim();
    if (arg.startsWith("--stages=")) stages = Number(arg.split("=")[1].trim());
    if (arg === "--approvedOnly" || arg === "--approved" || arg === "--published") approvedOnly = true;
    if (arg === "--single" || arg === "-1") stages = 1;
  }

  console.log(`======================================================`);
  console.log(`🚀 CLI EMAIL SANDBOX TEST TRIGGER`);
  console.log(`📧 Target Email : ${targetEmail}`);
  console.log(`🎓 Course       : ${course}`);
  console.log(`⏱️ Fast Delay   : ${delaySec}s between emails`);
  console.log(`👤 Student Name : ${name}`);
  console.log(`🎯 Mode         : ${approvedOnly ? "Approved/Published Campaigns Only" : `Full Drip Sequence (${stages} stages)`}`);
  console.log(`======================================================\n`);

  await runEmailSandboxCampaign({
    email: targetEmail,
    course,
    delaySec,
    name,
    approvedOnly,
    stages
  });

  // Keep process alive while sending in background
  const checkInterval = setInterval(() => {
    const status = getSandboxStatus();
    if (!status.running) {
      clearInterval(checkInterval);
      console.log("🏁 Sandbox runner finished execution.");
      process.exit(0);
    }
  }, 1000);
}

main().catch((err) => {
  console.error("Runner error:", err);
  process.exit(1);
});
