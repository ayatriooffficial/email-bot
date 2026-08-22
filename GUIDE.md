# Charters Email Bot — Complete Master Guide

Everything you need to run, configure, test in sandbox mode, and manage the automated Email Bot (`email-bot`) — with 4 dynamic visual layouts and Google Sheets synchronization.

---

## 1. Core Capabilities

1. **4 Dynamic Visual Email Layouts (Tier-1 EdTech Design)**:
   - **Format 1: Live Simulations & Practical Curriculum**: Hero banner, 2-line problem intro with bold keywords, 5 numbered practical simulation modules (SAP S/4HANA, GST/TDS Filing, Financial Modelling, Global AP/AR, Spoken English), boxed program details, and red-bordered `[ Click to Register ]` CTA button.
   - **Format 2: 3 Days To Go / Urgent Round 1 Deadline**: "3 DAYS TO GO" deadline banner, priority placement & ₹16,000 scholarship access, program cards with `[ Learn more ]`, and `[ Submit Your Application Now ]` button.
   - **Format 3: Outclass Learning & Mentorship Webinar**: "How Students Learn Outside the Classroom" banner, mentor credentials (top 1% CA/CMA/CFA leaders + Fortune 500 CXOs), webinar outline, and `[ Reserve Your Seat Now ]` button.
   - **Format 4: Tabular Events & Curriculum Comparison**: Clean, bordered HTML Table (`Event Type | Event | Date & Time | Platform | Registration Link`) with direct red link buttons.
2. **Click & Open Tracking to Google Sheets**:
   - Every CTA button and link routes through `${BASE_URL}/a/:key` or `/w/:key`.
   - Clicking redirects to `https://chartersunion.com/apply` and instantly updates the Google Sheet (`cookie_import`, `CBA`, `DGM`), recording the open/click timestamp.
3. **Sandbox Test Mode (`SANDBOX=true`)**:
   - Allows testing all 6 emails (3 Days × 2 Slots) fast-track on a single Gmail address in 10-second intervals without messaging real leads.

---

## 2. Configuration (`.env`)

File: [`email-bot/.env`](file:///Users/omshukla/Documents/devlopment-coding/notdeploy-chaterbussiness/email-bot/.env)

```env
# --- Server ---
PORT=6001
BASE_URL=http://localhost:6001
NODE_ENV=development

# --- SMTP (Company Gmail) ---
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
GMAIL_USER=chartersunion@gmail.com
GMAIL_APP_PASSWORD="whlq qkqq cacd lsmd"
FROM_NAME="Charters Union Admissions"
FROM_ADDRESS=chartersunion@gmail.com
BOUNCE_ADDRESS=chartersunion@gmail.com

# --- Google Sheets ---
SHEET_ID=1bAO5B_OEQGWpFNLIJKLvj0ju0ogGk85N7NmNU6DORv4

# --- SANDBOX TEST MODE ---
SANDBOX=true
SANDBOX_EMAIL=omshukla@chartersunion.com   # <-- Put your test email here
SANDBOX_COURSE=ALL                       # "ALL" (delivers both CBA & DGM = 12 emails), or "CBA", "DGM"
SANDBOX_FAST_DELAY_SEC=8                 # Delay in seconds between emails
SANDBOX_NAME=Candidate                   # Name for personalization

# --- Website & Helplines ---
WEBSITE_BASE_URL=https://chartersunion.com
HELPLINE_PHONE=+91 9836465083
SUPPORT_EMAIL=admissions@chartersunion.com
```

---

## 3. How to Run Email Sandbox Testing

### 3.1 Start the Email Bot Server
```bash
cd /Users/omshukla/Documents/devlopment-coding/notdeploy-chaterbussiness/email-bot
npm start
```

### 3.2 Trigger the Combined 12-Email Fast-Track Campaign
While the server is running:

**Option A — Via Web Browser:**
Open: `http://localhost:6001/sandbox/run`  
*(Or with custom parameters: `http://localhost:6001/sandbox/run?email=your_email@gmail.com&course=ALL&delay=8`)*

**Option B — Via Terminal:**
```bash
npm run sandbox
# Or with CLI flags:
node test/runSandboxEmail.js --email=your_email@gmail.com --course=ALL --delay=8
```
The runner delivers all **12 emails** (6 for CBA + 6 for DGM) across the 4 dynamic layouts directly to your test email.

### 3.3 Test Rendered HTML Layouts Locally
To view the generated HTML templates in your browser:
```bash
npm run test:layouts
```
Rendered HTML files will be saved in `email-bot/test/out/`.

---

## 4. 3-Day × 2-Slot Email Rotation Schedule

| Day & Slot | Visual Layout | Subject Line | Core Focus |
| :--- | :--- | :--- | :--- |
| **Day 1 Slot 1** | **Format 1** (Live Simulation) | *Degree took 3 yrs. Interview takes 30 min* | Exposing degree vs practical skills gap, 5 live corporate simulations. |
| **Day 1 Slot 2** | **Format 3** (Mentorship Webinar) | *The system that turns degrees into Big-4 offers* | AI Career Engine + 100% in-class paid internships in 7 countries. |
| **Day 2 Slot 1** | **Format 4** (Tabular Events Table) | *Upcoming Admissions Events & Curriculum Pathways* | Clean HTML comparison table of curriculum and admissions webinars. |
| **Day 2 Slot 2** | **Format 1** (Global Immersion) | *1:1 Mentorship from top 1% CA/CMA Leaders* | Top 1% mentorship, spoken English mastery, Big 4 placement records. |
| **Day 3 Slot 1** | **Format 3** (Affordability) | *No-Cost EMI from ₹5,555/mo + ₹16,000 Scholarship* | De-risking: ₹5,555/mo EMI, ₹16,000 scholarship, success-fee model. |
| **Day 3 Slot 2** | **Format 2** (3 Days To Go) | *3 DAYS TO GO — Round 1 Admissions Deadline* | Urgent countdown, priority seat allocation, fast-track application CTA. |

---

## 5. Production Deployment

When ready for live leads from Google Sheets:
1. Set `SANDBOX=false` in [`email-bot/.env`](file:///Users/omshukla/Documents/devlopment-coding/notdeploy-chaterbussiness/email-bot/.env).
2. Restart the email bot (`npm start`).
3. Scheduled sends will automatically fire at slot times (`10:00` and `18:00`) for all leads in the `CBA`, `DGM`, and `TBM` tabs.
