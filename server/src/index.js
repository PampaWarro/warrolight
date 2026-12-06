const { startServer } = require("./server");
const { loadSetup } = require("./setup");
const setupSwitch = require("./setupSwitch");
const audioEmitter = require("./audioEmitter");
const {AudioInput, listDevices} = require("../../audio/input");
const nowPlaying = require("./nowPlaying");
const _ = require('lodash');
const logger = require("pino")(require('pino-pretty')());

const setupFile = setupSwitch.chooseSetup(process.argv[2]);
const setupPath = `../setups/${setupFile}`;

console.log(`Loading setup from ${setupPath}`)
const setup = require(setupPath);

const controller = loadSetup(setup);

// TODO: Development hack to reload programs module on restart
require('./hackProgramReloadOnRestart')(controller);

controller.start();

// Effect snapshots for the phone remote, and how much light each effect gives
// off (to even out their brightness), measured in a separate process.
require("./thumbnails").renderThumbnails(
  setupFile,
  (thumbnails) => controller.setThumbnails(thumbnails),
  (levels) => controller.setLevels(levels)
);

console.log('Available audio devices:\n', listDevices());
//
const audioInput = new AudioInput({deviceIndex: null});
audioInput.on('audioframe', audioEmitter.updateFrame.bind(audioEmitter));

nowPlaying.start();
nowPlaying.on("trackchange", (title) => logger.info(`New track: "${title}"`));

// const audioInput2 = new AudioInput({deviceIndex: 3,});
// audioInput2.on('audioframe', (frame) => {
//   audioEmitter.frame2 = frame;
// });
// audioInput2.start();
//
// // Second audio input test
// audioInput.on('audioframe', (frame) => {
//   audioEmitter.currentFrame = frame;
//   audioEmitter.ready = true;
//   audioEmitter.emit('audioframe', audioEmitter.currentFrame);
// });
audioInput.start();


startServer(controller);

// Phones that join the lights Wi-Fi open the remote by themselves, once the
// router hands out this computer as DNS (see captivePortal.js).
require("./captivePortal").startCaptivePortal();
