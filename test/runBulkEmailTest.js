/**
 * CLI entry point for the bulk email test.
 *
 * Reads recipients from the "Test Leads" tab (Channel = EMAIL or BOTH) and
 * sends the approved drip (3 days x 2 slots) to each with human-like delays.
 *
 * Usage:
 *   npm run bulk:email
 *   npm run bulk:email -- --course=CBA --delay=45 --max=10
 *   npm run bulk:email -- --once          # one email per recipient (first unsent slot)
 *   npm run bulk:email -- --day=1 --slot=1
 */
require("dotenv").config();
const { runBulkEmailTest } = require("../services/bulkTestRunner");

async function main() {
  const args = process.argv.slice(2);
  const options = {
    course: process.env.BULK_EMAIL_COURSE || "",
    delaySec: Number(process.env.BULK_EMAIL_DELAY_SEC || 45),
    max: process.env.BULK_EMAIL_MAX_PER_RUN || 30,
    once: false,
    stages: 0,
    day: null,
    slot: null,
  };

  for (const arg of args) {
    if (arg.startsWith("--course=")) options.course = arg.split("=")[1].trim().toUpperCase();
    else if (arg.startsWith("--delay=")) options.delaySec = Number(arg.split("=")[1].trim());
    else if (arg.startsWith("--max=")) options.max = Number(arg.split("=")[1].trim());
    else if (arg.startsWith("--stages=")) options.stages = Number(arg.split("=")[1].trim());
    else if (arg.startsWith("--day=")) options.day = Number(arg.split("=")[1].trim());
    else if (arg.startsWith("--slot=")) options.slot = Number(arg.split("=")[1].trim());
    else if (arg === "--once" || arg === "-1") options.once = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(`Usage: npm run bulk:email -- [--course=CBA|DGM|ALL] [--delay=45] [--max=30] [--once] [--stages=6] [--day=1] [--slot=1]`);
      process.exit(0);
    }
  }

  if (options.delaySec > 0) {
    // env is in seconds for the CLI; the runner reads ms internally
    process.env.BULK_EMAIL_DELAY_MS = String(options.delaySec * 1000);
  }
  if (options.max) process.env.BULK_EMAIL_MAX_PER_RUN = String(options.max);

  console.log(`=====================================================`);
  console.log(`🚀 BULK EMAIL TEST TRIGGER`);
  console.log(`📚 Course       : ${options.course || "ALL (from Test Leads rows)"}`);
  console.log(`⏱️  Delay        : ${options.delaySec}s between emails`);
  console.log(`👥 Max recipients: ${options.max}`);
  console.log(`🎯 Mode         : ${options.once ? "ONE email per recipient" : "Full approved drip (6 slots)"}`);
  console.log(`=====================================================\n`);

  const result = await runBulkEmailTest({
    course: options.course,
    once: options.once,
    stages: options.stages || undefined,
    day: options.day,
    slot: options.slot,
    max: options.max,
  });

  if (!result.success) {
    console.error(`\n⚠️  ${result.message || result.error || "Bulk email test finished with issues."}`);
    process.exit(result.message ? 0 : 1);
  }

  // Force exit — the MongoDB connection + SMTP pool keep the event loop alive
  // and would otherwise hang the CLI (and block run-all.sh from reaching
  // the WhatsApp step).
  setTimeout(() => process.exit(0), 1000);
}

main().catch((err) => {
  console.error("Runner error:", err.message);
  process.exit(1);
});
