// Plays every program in a child process (render.js) and hands back:
// - onThumbnails({ [program]: { src, dark, broken } }) after a few seconds;
//   a program that throws while rendering comes back broken;
// - onLevels({ [program]: { level, presets: { [preset]: level } } }) once
//   every preset is measured too: the light each one gives off.
const _ = require("lodash");
const { fork } = require("child_process");
const path = require("path");

exports.renderThumbnails = function renderThumbnails(setupName, onThumbnails, onLevels) {
  const startedAt = Date.now();
  let count = 0;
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
  child.on("message", (message) => {
    if (message.thumbnails) {
      const thumbnails = _.mapValues(message.thumbnails, ({ error, ...thumbnail }, name) => {
        if (error) {
          console.warn(`No snapshot for ${name}: ${error}`);
        }
        return thumbnail;
      });
      count = _.size(thumbnails);
      console.log(`Effect snapshots ready: ${count} in ${Date.now() - startedAt} ms`);
      onThumbnails(thumbnails);
    }
    if (message.levels) {
      const presets = _.sumBy(_.values(message.levels), (entry) => _.size(entry.presets));
      console.log(`Effect levels measured: ${_.size(message.levels)} effects and ${presets} presets in ${Date.now() - startedAt} ms`);
      onLevels(message.levels);
    }
  });
  child.on("exit", (code) => {
    if (code !== 0) {
      console.warn(`Effect snapshots stopped early (exit ${code}), ${count} rendered:\n${errorTail}`);
    }
  });
};
