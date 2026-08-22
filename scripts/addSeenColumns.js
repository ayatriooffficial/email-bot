require("dotenv").config();
const { GoogleSpreadsheet } = require("google-spreadsheet");
const { JWT } = require("google-auth-library");

function cleanPrivateKey(key) {
  if (!key) return "";
  let cleaned = String(key).trim();
  if ((cleaned.startsWith('"') && cleaned.endsWith('"')) || 
      (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
    cleaned = cleaned.slice(1, -1);
  }
  return cleaned.replace(/\\n/g, "\n");
}

const serviceAccountAuth = new JWT({
  email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
  key: cleanPrivateKey(process.env.GOOGLE_PRIVATE_KEY),
  scopes: ["https://www.googleapis.com/auth/spreadsheets"]
});

const doc = new GoogleSpreadsheet(process.env.SHEET_ID, serviceAccountAuth);

const DESIRED_COURSE_HEADERS = [
  "User ID",
  "Name",
  "Email",
  "Phone Number",
  "Course Interested",
  "Stage",
  "Day",
  "Slot",
  "Status",
  "Messages Sent",
  "Last Sent At",
  "Added By",
  "Sent Today",
  "Email Sent",
  "WhatsApp Seen",
  "Email Seen"
];

async function main() {
  console.log("Connecting to Google Sheets ID:", process.env.SHEET_ID);
  await doc.loadInfo();
  console.log("Document Title:", doc.title);

  const tabs = ["CBA", "DGM", "TBM"];

  for (const tabTitle of tabs) {
    const sheet = doc.sheetsByTitle[tabTitle];
    if (!sheet) {
      console.log(`Tab ${tabTitle} not found, skipping.`);
      continue;
    }
    await sheet.loadHeaderRow();
    console.log(`Current headers in ${tabTitle}:`, sheet.headerValues);

    await sheet.setHeaderRow(DESIRED_COURSE_HEADERS);
    console.log(`✅ Successfully updated headers in ${tabTitle} to:`, DESIRED_COURSE_HEADERS);
  }

  console.log("All course tabs updated successfully!");
}

main().catch(err => {
  console.error("Error updating sheet headers:", err);
  process.exit(1);
});
