const _ = require("lodash");
const SoundListener = require("./SoundListener");
const audioEmitter = require("./audioEmitter");
const setupSwitch = require("./setupSwitch");
const audioStatus = require("./audioStatus");
const {getGradientsByNameCss} = require('./light-programs/utils/gradients')

function lightsToByteString(ledsColorArray) {
  // Note: this function is in a hot code path. If you're tempted to change this
  // (e.g. simplify using _.flatten), run some profiling to make sure there
  // isn't a CPU time or memory allocation regression.
  const buffer = Buffer.allocUnsafe(ledsColorArray.length * 3);
  for (let i = 0; i < ledsColorArray.length; i++) {
    const offset = i * 3;
    const led = ledsColorArray[i];
    buffer[offset] = led[0];
    buffer[offset + 1] = led[1];
    buffer[offset + 2] = led[2];
  }
  return buffer.toString("base64");
}

let lightServicesCounter = 0;

module.exports = class LightsService {
  constructor(controller, send, broadcast) {
    this.controller = controller;
    this.micConfig = {sendingMicData: false, metric: "rms", input: ''};
    this.broadcast = broadcast;
    this.send = send;
    this.simulating = false;
    this.id = `${lightServicesCounter++}`;
    this.soundListener = new SoundListener(audioEmitter, this.micConfig);
    this.soundListener.start(lastVolumes => {
      if (this.micConfig.sendingMicData) {
        this.send("micSample", lastVolumes);
      }
    });

    this.sendLightsSample = this.sendLightsSample.bind(this);

    this.sendDeviceStatus =  devicesStatus => this.send("devicesStatus", devicesStatus);
    this.sendThumbnails = thumbnails => this.send("thumbnails", thumbnails);
    // Whether sound comes in, every second (see audioStatus.js).
    this.sendAudioStatus = status => this.send("audioStatus", status);
    // Frames per second of the preview for this page; 0 sends every frame.
    this.maxPreviewFps = 0;
    this.lastPreviewAt = 0;

    controller.on("lights", this.sendLightsSample);
    controller.on('deviceStatus', this.sendDeviceStatus);
    controller.on("thumbnails", this.sendThumbnails);
    audioStatus.on("status", this.sendAudioStatus);
  }

  connect() {
    console.log(`[ON] Remote control ${this.id} connnected`.green);

    const controller = this.controller;

    this.send("completeState", {
      programs: controller.getProgramsSchema(),
      currentProgramName: controller.currentProgramName,
      currentConfig: controller.getCurrentConfig(),
      globalBrightness: controller.globalBrightness,
      favorites: controller.favorites,
      evenBrightness: controller.evenBrightness,
      currentDebugHelpers: this.controller.currentDebugHelpers,
      globalConfig: {
        gradientsLibrary: getGradientsByNameCss(),
        shapes: _.keys(controller.shapeMapping())
      },
      micConfig: this.micConfig,
      setupSwitch: setupSwitch.state()
    });
    if (controller.thumbnails) {
      this.sendThumbnails(controller.thumbnails);
    }
    this.sendAudioStatus(audioStatus.current());
  }

  sendLightsSample(lights) {
    if (!this.simulating) {
      return;
    }
    // Phones ask for fewer frames: the preview shares the Wi-Fi with the lights.
    const now = Date.now();
    if (this.maxPreviewFps && now - this.lastPreviewAt < 1000 / this.maxPreviewFps) {
      return;
    }
    this.lastPreviewAt = now;
    this.send("lightsSample", lightsToByteString(lights));
  }

  broadcastStateChange(completeState = false) {
    if(completeState) {
      this.send("completeState", {
        programs: this.controller.getProgramsSchema(),
        currentProgramName: this.controller.currentProgramName,
        currentConfig: this.controller.getCurrentConfig(),
        globalBrightness: this.controller.globalBrightness,
        favorites: this.controller.favorites,
        evenBrightness: this.controller.evenBrightness,
        currentDebugHelpers: this.controller.currentDebugHelpers,
        globalConfig: {
          gradientsLibrary: getGradientsByNameCss(),
          shapes: _.keys(this.controller.shapeMapping())
        },
        micConfig: this.micConfig,
        setupSwitch: setupSwitch.state()
      });
    } else {
      this.broadcast("stateChange", {
        currentProgramName: this.controller.currentProgramName,
        currentConfig: this.controller.getCurrentConfig(),
        globalBrightness: this.controller.globalBrightness,
        currentDebugHelpers: this.controller.currentDebugHelpers,
        micConfig: this.micConfig
      });
    }
  }



  setMicConfig(newMicConfig) {
    if (newMicConfig.sendingMicData === true) {
      console.log(`[ON] Web client ${this.id} receiving MIC data`.green);
    } else if (newMicConfig.sendingMicData === false) {
      console.log(`[OFF] Web client ${this.id} stopped receiving MIC data`.gray);
    }

    Object.assign(this.micConfig, newMicConfig);

    this.send("stateChange", {
      currentProgramName: this.controller.currentProgramName,
      currentConfig: this.controller.getCurrentConfig(),
      globalBrightness: this.controller.globalBrightness,
      micConfig: this.micConfig
    });
  }

  setPreset(presetName) {
    this.controller.setPreset(presetName);
    this.broadcastStateChange();
  }

  savePreset({programName, presetName, currentConfig}) {
    this.controller.savePreset(programName, presetName, currentConfig);
    this.setPreset(presetName)
    this.broadcastStateChange(true);
    console.log("Saved new preset", programName, presetName, currentConfig)
  }

  deletePreset({programName, presetName}) {
    this.controller.deletePreset(programName, presetName);
    this.broadcastStateChange(true);
    console.log("Deleted preset", programName, presetName)
  }

  setGlobalBrightness(value) {
    this.controller.setGlobalBrightness(value);
    this.broadcastStateChange();
  }

  toggleBlackout() {
    this.controller.toggleBlackout();
    this.broadcastStateChange();
  }

  setEvenBrightness(on) {
    this.controller.setEvenBrightness(on);
    this.broadcast("evenBrightness", this.controller.evenBrightness);
  }

  // The phone's drop button: a tap, or a hold that charges ("charge", then
  // "release" or "cancel"). A phone that goes away mid-charge cancels it.
  shockwave(action) {
    if (action === "charge") {
      this.charging = true;
    } else if (action === "release" || action === "cancel") {
      this.charging = false;
    }
    this.controller.shockwave(action);
  }

  toggleFavorite(programName) {
    this.controller.toggleFavorite(programName);
    this.broadcast("favorites", this.controller.favorites);
  }

  setCurrentProgram(programKey) {
    this.controller.setCurrentProgram(programKey);
    this.broadcastStateChange();
  }

  updateConfigParam(config) {
    this.controller.updateConfigOverride(config);

    this.broadcast("stateChange", {
      currentProgramName: this.controller.currentProgramName,
      currentConfig: this.controller.getCurrentConfig(),
      globalBrightness: this.controller.globalBrightness,
      micConfig: this.micConfig,
      currentDebugHelpers: this.controller.currentDebugHelpers
    });
  }

  startSamplingLights(options) {
    console.log(`[ON] Web client ${this.id} sampling lights data`.green);
    this.simulating = true;
    this.maxPreviewFps = Math.max(0, Number(options && options.fps) || 0);
    this.send("layout", {geometry: this.controller.geometry});
  }

  stopSamplingLights() {
    console.log(`[OFF] Web client ${this.id} stopped sampling lights`.gray);
    this.simulating = false;
  }

  restartProgram() {
    this.controller.restart();
  }

  switchSetup(name) {
    setupSwitch.switchTo(name, () => this.broadcast("switchingSetup", name));
  }

  disconnect() {
    console.log(`[OFF] Remote control ${this.id} DISCONNNECTED`.gray);
    this.controller.off("lights", this.sendLightsSample);
    this.controller.off('deviceStatus', this.sendDeviceStatus);
    this.controller.off("thumbnails", this.sendThumbnails);
    audioStatus.off("status", this.sendAudioStatus);
    this.soundListener.stop();
    if (this.charging) {
      this.controller.shockwave("cancel");
    }
  }
};
