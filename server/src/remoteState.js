// What the phone remote remembers between restarts and reboots: the brightness
// for the whole show, the level Off goes back to, whether effects are evened
// out to the same brightness, and the starred effects.
// Kept in server/remote-state.json, out of git.
const fs = require("fs");
const path = require("path");
const _ = require("lodash");

const FILE = path.join(__dirname, "..", "remote-state.json");
const DEFAULT_FAVORITES = ["Joya_BM23_art"];

const level = (value, fallback) =>
  Number.isFinite(value) ? _.clamp(value, 0, 1) : fallback;

function load() {
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch (err) {
    // First start, or a broken file: start from the defaults.
  }
  return {
    globalBrightness: level(saved.globalBrightness, 1),
    brightnessBeforeOff: level(saved.brightnessBeforeOff, 1) || 1,
    evenBrightness: saved.evenBrightness !== false,
    favorites: Array.isArray(saved.favorites)
      ? saved.favorites.filter((name) => typeof name === "string")
      : DEFAULT_FAVORITES
  };
}

const state = load();

// At most twice a second while someone drags the brightness. Written to a
// temporary file first so a crash never leaves half a file behind.
const save = _.throttle(() => {
  const tmp = `${FILE}.tmp`;
  fs.writeFile(tmp, JSON.stringify(state, null, 2) + "\n", (err) => {
    if (err) {
      console.warn(`Could not save ${FILE}: ${err.message}`);
      return;
    }
    fs.rename(tmp, FILE, (err) => err && console.warn(`Could not save ${FILE}: ${err.message}`));
  });
}, 500);

module.exports = { state, save };
