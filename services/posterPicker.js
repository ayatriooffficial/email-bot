/**
 * Email-bot poster picker — reads the email-bot's OWN posters/ folder.
 * Independent from the WhatsApp bot (they run separately; each channel
 * has its own image set even though the Excel sheet is shared).
 */
const fs = require("fs");
const path = require("path");

const POSTERS_DIR = path.join(__dirname, "..", "posters");
const LEGACY_FALLBACK = path.join(__dirname, "..", "poster.jpeg");

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

function pickPoster() {
  let files = [];
  try {
    files = fs
      .readdirSync(POSTERS_DIR)
      .filter((f) => IMAGE_EXT.test(f))
      .map((f) => path.join(POSTERS_DIR, f));
  } catch (_) {}

  if (files.length === 0 && fs.existsSync(LEGACY_FALLBACK)) {
    return LEGACY_FALLBACK;
  }
  if (files.length === 0) return null;

  return files[Math.floor(Math.random() * files.length)];
}

module.exports = { pickPoster, POSTERS_DIR };
