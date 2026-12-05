// Lets the web page switch the lights between the setups listed in
// package.json under warroLight.switchableSetups ({setup name: label}).
//
// Switching saves the pick in server/picked-setup.txt (kept out of git) and
// exits. The server loop in tmux-session.sh (`while true; do yarn start; done`)
// starts it again on the picked setup, and so does every later `yarn start`,
// reboots included. A setup named on the command line turns the switch off.
const fs = require("fs");
const path = require("path");
const { warroLight = {} } = require("../package.json");

const PICKED_FILE = path.join(__dirname, "..", "picked-setup.txt");
const labels = warroLight.switchableSetups || {};
const isListed = (name) =>
  typeof name === "string" && Object.prototype.hasOwnProperty.call(labels, name);

let current = null;
let switchable = false;

// The setup to load: the one on the command line, else the one picked in the
// web page, else package.json's warroLight.setup.
function chooseSetup(fromCommandLine) {
  switchable = !fromCommandLine;
  const name = fromCommandLine || readPicked() || warroLight.setup || "sample";
  current = name.replace(/\.json$/, "");
  return current;
}

function readPicked() {
  let name;
  try {
    name = fs.readFileSync(PICKED_FILE, "utf8").trim();
  } catch (err) {
    return null; // Nothing picked yet.
  }
  if (!isListed(name)) {
    console.warn(`Ignoring ${PICKED_FILE}: "${name}" is not in warroLight.switchableSetups`);
    return null;
  }
  return name;
}

// For the web page: the setup running now and the ones it can switch to.
function state() {
  const options = switchable
    ? Object.entries(labels).map(([name, label]) => ({ name, label }))
    : [];
  return { current, options };
}

// Saves the pick and exits, so the server loop starts again on it.
function switchTo(name, beforeExit) {
  if (!switchable || !isListed(name) || name === current) {
    console.warn(`Not switching to setup "${name}"`);
    return;
  }
  fs.writeFileSync(PICKED_FILE, `${name}\n`);
  console.log(`Switching the lights to ${labels[name]} (setup ${name}): restarting the server`);
  beforeExit();
  // A moment for the web pages to hear about it.
  setTimeout(() => process.exit(0), 500);
}

module.exports = { chooseSetup, state, switchTo };
