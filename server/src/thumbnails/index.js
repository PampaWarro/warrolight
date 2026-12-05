// Renders the effect snapshots in a child process (render.js) and hands them
// to onReady as { [program name]: { src, dark, broken } } once they are all
// done. A program that throws while rendering is marked broken, so the remote
// can keep it out of reach: it would throw on the lights too.
const { fork } = require("child_process");
const path = require("path");

exports.renderThumbnails = function renderThumbnails(setupName, onReady) {
  const startedAt = Date.now();
  const thumbnails = {};
  const child = fork(path.join(__dirname, "render.js"), [setupName], {
    // Only ts-node from the server's flags: no inspector port, no GC traces.
    execArgv: ["-r", "ts-node/register"],
    env: { ...process.env, TS_NODE_TRANSPILE_ONLY: "true" },
    stdio: ["ignore", "ignore", "pipe", "ipc"]
  });
  // Programs warn a lot (missing shapes...); keep only the end, for errors.
  let errorTail = "";
  child.stderr.on("data", (data) => {
    errorTail = (errorTail + data).slice(-2000);
  });
  child.on("message", ({ name, src, dark, error }) => {
    if (error) {
      console.warn(`No snapshot for ${name}: ${error}`);
      thumbnails[name] = { src: null, dark: true, broken: true };
    } else {
      thumbnails[name] = { src, dark, broken: false };
    }
  });
  child.on("exit", (code) => {
    const count = Object.keys(thumbnails).length;
    if (code !== 0) {
      console.warn(`Effect snapshots stopped early (exit ${code}), ${count} rendered:\n${errorTail}`);
    } else {
      console.log(`Effect snapshots ready: ${count} in ${Date.now() - startedAt} ms`);
    }
    if (count) {
      onReady(thumbnails);
    }
  });
};
