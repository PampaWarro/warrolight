const _ = require("lodash");
const EventEmitter = require("events");
const fs = require("fs");
const moment = require("moment");
const logger = require("pino")(require('pino-pretty')());

const ProgramScheduler = require("./ProgramScheduler");
const remoteState = require("./remoteState");
const { Shockwaves } = require("./shockwave");

// Evening out the brightness of effects (see effectGain). A level is the mean
// luminance of all the LEDs: 0 is dark, 1 is every LED at full white.
// Every effect is scaled to give off as much light as the Joya show does on
// average: 6.4 to 8.4% in three 10-minute runs on the jewel.
const EVEN_LEVEL = 0.075;
// The Joya show keeps its own ups and downs (it is what the level is taken
// from), and tools stay as they are: a work light, a blackout, tests.
const keepsItsBrightness = (name) =>
  name.startsWith("Joya_BM23") || name === "all-white" || name === "all-off" || name.startsWith("debug");
const MIN_GAIN = 0.05;
const MAX_GAIN = 3;
// An effect this dim is waiting for music: nothing to even out.
const WAITING_LEVEL = 0.002;
// How long the effect's level is averaged over, and how fast the gain follows.
const LEVEL_AVERAGING_SECONDS = 8;
const GAIN_EASING_SECONDS = 0.25;
// Moves from toward to, about 63% of the way every timeConstant seconds.
const ease = (from, to, seconds, timeConstant) =>
  from === undefined ? to : from + (to - from) * (1 - Math.exp(-seconds / timeConstant));
const {makeFXProgram} = require("./light-programs/base-programs/FX");

// TODO: move this to some configuration file
const programNames = [
  "Joya_BM23_art",
  "Joya_BM23_music",
  "mix",
  // "congaShooting2",
  // "congaScore",
  // "congaShooting",
  // "congaRope",
  // "PROGRAM_Triangulo",
  // "PROGRAM_Transition",
  "aliveDots",
  "aliveDotsSpeed",
  "all-white",
  "all-off",
  "hsv",
  "bandParticles",
  "bassWarpGrid",
  "bombs",
  "ca",
  "circles",
  "debugSetup",
  "debugShapes",
  "debugLedNumbers",
  "dynamicMask",
  "frequencyActivation",
  "gradientSphere",
  "lineal",
  "musicFlow",
  "music-flow-waves",
  "musicFlash",
  "musicFrequencyDot",
  "musicExplosions",
  "musicVolumeBars",
  "musicVolumeDot",
  "musicVolumeDotRandom",
  "noise",
  "polar",
  "randomShapes",
  "radial",
  "radial3d",
  "radialSun",
  "radialWarp",
  "rainbow",
  "rays",
  "relampejo",
  "shapes",
  "sound-waves",
  "stars",
  "stripe-patterns",
  "vertexGlow",
  "warroBass",
  "water-flood",
  "waveform",
  "waveform2",
];

module.exports = class LightController extends EventEmitter {
  constructor(multiplexer, geometry, shapeMapping, presetsFile) {
    super();
    this.savedPresetsFilePath = `${__dirname}/../setups/program-presets/${presetsFile}.json`;
    if (!fs.existsSync(this.savedPresetsFilePath)) {
      fs.writeFileSync(this.savedPresetsFilePath, "{}");
    }
    this.savedPresets = require(this.savedPresetsFilePath)
    logger.info(`Loaded presets from ${presetsFile}.`);

    this.multiplexer = multiplexer;
    this.geometry = geometry;
    this.shapeMapping = shapeMapping;

    this.leds = new Array(geometry.leds).fill([0, 0, 0]);
    this.globalBrightness = remoteState.state.globalBrightness;
    // The drop button's rings, over the wired lights only.
    const targetDevice = multiplexer.targetDevice;
    this.shockwaves = new Shockwaves(
      geometry,
      targetDevice ? (i) => targetDevice[i] >= 0 : undefined
    );
    this.thumbnails = null;
    this.levels = null;

    this.programs = _.keyBy(_.map(programNames, this.loadProgram), "name");
    this.setCurrentProgram(programNames[0]);

    this.multiplexer.onDeviceStatus((...args) => this.emit('deviceStatus', ...args));

    this.lastLightsUpdate = Date.now();
    this.lastDroppedFrame = Date.now();
  }

  getProgramsSchema() {
    return _.map(this.programs, p => {
      return {
        name: p.name,
        config: p.configSchema,
        presets: _.keys(this.getProgramPresets(p.name))
      };
    });
  }

  getCurrentConfig() {
    if (this.programScheduler) {
      return this.currentConfig
    } else {
      return {}
    }
  }

  getProgramPresets(programName) {
    const program = this.programs[programName];
    if(program) {
      let presets = this.savedPresets[programName] || {};

      if(program.generator.presets) {
        // Programs that show the wiring build their presets from it.
        presets = { ... program.generator.presets(this.multiplexer), ... presets };
      }
      return presets;
    } else {
      return {}
    }
  }

  getProgramDefaultParams(programName) {
    let configSchema = this.programs[programName].configSchema;
    return _.mapValues(configSchema, 'default')
  }

  getCurrentPresets() {
    if (this.programScheduler) {
      return this.getProgramPresets(this.currentProgramName);
    } else {
      return {};
    }
  }

  start() {
    if (this.programScheduler) {
      this.currentConfig = this.buildParameters(this.programs[this.currentProgramName].configSchema);
      this.currentDebugHelpers = this.programScheduler.getDebugHelpers();
      this.programScheduler.start();
      this.running = true;
    }
  }

  restart() {
    this.programScheduler.restart();
  }

  stop() {
    this.running = false;
    if (this.programScheduler) {
      this.programScheduler.stop();
    }
  }

  setLights(colorArray) {
    this.multiplexer.setLights(colorArray);
  }

  getConfig({ defaults, presetOverrides, overrides, currentPreset }) {
    return { ...defaults, ...presetOverrides, ...overrides };
  }

  buildParameters(configSchema, presetOverrides = {}, presetName = null, overrides = {}) {
    let defaults = {};

    for (let paramName in configSchema) {
      if (defaults[paramName] === undefined && configSchema[paramName].default !== undefined) {
        defaults[paramName] = configSchema[paramName].default;
      }
    }
    return { defaults, presetOverrides, currentPreset: presetName, overrides };
  }

  updateConfigOverride(config) {
    let configSchema = this.programs[this.currentProgramName].configSchema;
    let { presetOverrides, currentPreset, overrides } = this.currentConfig;
    this.currentConfig = this.buildParameters(configSchema, presetOverrides, currentPreset, { ...overrides, ...config })
    this.programScheduler.updateConfig(this.getConfig(this.currentConfig));
    this.currentDebugHelpers = this.programScheduler.getDebugHelpers();
  }

  setPreset(presetName) {
    const presets = this.getCurrentPresets();

    const presetOverrides = presets[presetName];
    if (!presetOverrides) {
      console.warn(`Selected preset ${presetName} not found.`)
      return;
    }

    let configSchema = this.programs[this.currentProgramName].configSchema;

    this.currentConfig = this.buildParameters(configSchema, presetOverrides, presetName, {})
    this.resetEffectLevel();
    this.programScheduler.updateConfig(this.getConfig(this.currentConfig));
    this.currentDebugHelpers = this.programScheduler.getDebugHelpers();
  }

  savePreset(programName, presetName, config) {
    this.savedPresets[programName] = this.savedPresets[programName] || {}
    this.savedPresets[programName][presetName] = config;

    this.savePresetsToDisk();
  }

  deletePreset(programName, presetName) {
    this.savedPresets[programName] = this.savedPresets[programName] || {}
    delete this.savedPresets[programName][presetName];
    this.savePresetsToDisk();

    this.currentConfig.currentPreset = null;
  }

  savePresetsToDisk() {
    fs.writeFile(this.savedPresetsFilePath, JSON.stringify(this.savedPresets, true, 4), (err) => {
      if (err) {
        console.error(err);
      } else {
        console.log(`Updated presets file ${this.savedPresetsFilePath}`)
      }
    });
  }

  instanciateProgram(name, extraConfig) {
    let program = this.programs[name];
    let config = this.getConfig(this.buildParameters(program.configSchema, {}, null, extraConfig));
    return new program.generator(
      config,
      this.geometry,
      this.shapeMapping,
      this
    )
  }

  setCurrentProgram(name) {
    let selectedProgram = this.programs[name];
    if (!selectedProgram) {
      console.warn(`Selected program ${name} not found.`)
      return;
    }

    if (this.running && this.programScheduler) {
      this.programScheduler.stop();
    }
    this.currentProgramName = name;
    let program = this.programs[name];

    this.currentConfig = this.buildParameters(program.configSchema)
    let config = this.getConfig(this.currentConfig);
    this.resetEffectLevel();

    this.programScheduler = new ProgramScheduler(
      new program.generator(
        config,
        this.geometry,
        this.shapeMapping,
        this
      ),
      config,
      this.leds,
      this.updateLeds.bind(this),
      () => this.globalBrightness,
      (frameLevel) => this.effectGain(frameLevel),
      (leds) => this.shockwaves.draw(leds, this.globalBrightness)
    );
    if (this.running) {
      this.start();
    }
  }

  setGlobalBrightness(value) {
    this.globalBrightness = _.clamp(Number(value) || 0, 0, 1);
    remoteState.state.globalBrightness = this.globalBrightness;
    if (this.globalBrightness > 0) {
      remoteState.state.brightnessBeforeOff = this.globalBrightness;
    }
    remoteState.save();
  }

  // The drop button: a ring of light bursts out over the effect. Held, it
  // sends "charge", then "release" for a bigger blast or "cancel".
  shockwave(action) {
    if (action == null) {
      this.shockwaves.trigger();
    } else if (["charge", "release", "cancel"].includes(action)) {
      this.shockwaves[action]();
    }
  }

  // Off, or back to the brightness from before Off.
  toggleBlackout() {
    this.setGlobalBrightness(
      this.globalBrightness > 0 ? 0 : remoteState.state.brightnessBeforeOff
    );
  }

  get favorites() {
    return remoteState.state.favorites.filter((name) => this.programs[name]);
  }

  toggleFavorite(name) {
    if (!this.programs[name]) {
      return;
    }
    const favorites = remoteState.state.favorites;
    remoteState.state.favorites = favorites.includes(name)
      ? favorites.filter((favorite) => favorite !== name)
      : [...favorites, name];
    remoteState.save();
  }

  get evenBrightness() {
    return remoteState.state.evenBrightness;
  }

  setEvenBrightness(on) {
    remoteState.state.evenBrightness = !!on;
    remoteState.save();
  }

  // How much light each program and preset gives off (see thumbnails/).
  setLevels(levels) {
    this.levels = levels;
  }

  // The scale for this frame of the current effect, given the frame's own
  // level, so the effect gives off as much light as the Joya show: brighter
  // effects come down, dimmer ones come up (3x at most). The effect's level is
  // averaged over the last seconds, starting from the one measured at start,
  // and the gain eases over a quarter second, so switching never jumps.
  effectGain(frameLevel) {
    const now = Date.now();
    const seconds = Math.min(1, (now - (this.gainUpdatedAt || now)) / 1000);
    this.gainUpdatedAt = now;
    if (Number.isFinite(frameLevel)) {
      this.effectLevel = ease(this.effectLevel, frameLevel, seconds, LEVEL_AVERAGING_SECONDS);
    }
    this.gain = ease(this.gain, this.targetGain(), seconds, GAIN_EASING_SECONDS);
    return this.gain;
  }

  targetGain() {
    if (!this.evenBrightness || keepsItsBrightness(this.currentProgramName) || !(this.effectLevel > WAITING_LEVEL)) {
      return 1;
    }
    return _.clamp(EVEN_LEVEL / this.effectLevel, MIN_GAIN, MAX_GAIN);
  }

  // A new effect or preset starts from its measured level, when there is one,
  // so the right gain applies from its first frame.
  resetEffectLevel() {
    const measured = this.levels && this.levels[this.currentProgramName];
    const preset = this.currentConfig && this.currentConfig.currentPreset;
    if (!measured) {
      this.effectLevel = undefined;
    } else if (Object.prototype.hasOwnProperty.call(measured.presets, preset)) {
      this.effectLevel = measured.presets[preset];
    } else {
      this.effectLevel = measured.level;
    }
  }

  // Snapshots of every program, rendered in the background (see thumbnails/).
  setThumbnails(thumbnails) {
    this.thumbnails = thumbnails;
    this.emit("thumbnails", thumbnails);
  }

  loadProgram(name) {
    // const FunctionClass = makeFXProgram(require("./light-programs/programs/" + name));
    const FunctionClass = require("./light-programs/programs/" + name);
    return {
      name: name,
      configSchema: FunctionClass.configSchema(),
      generator: FunctionClass
    };
  }

  updateLeds(leds) {
    this.emit("lights", leds);

    this.setLights(leds);
    let lastUpdateLatency = Date.now() - this.lastLightsUpdate;
    this.lastLightsUpdate = Date.now();

    const frameDurationMS = 1000 / this.programScheduler.config.fps;

    if (lastUpdateLatency > frameDurationMS * 2) {
      console.warn(
        `[${moment().format(
          "HH:mm:ss"
        )}] Dropped frame: Last one took ${lastUpdateLatency}ms (instead of ${Math.round(frameDurationMS)}ms)  [after ${Math.round(
          (Date.now() - this.lastDroppedFrame) / 1000
        ).toString()}s]`.red
      );
      this.lastDroppedFrame = Date.now();
    } else if (lastUpdateLatency > frameDurationMS * 1.5) {
      console.warn(`[${moment().format('HH:mm:ss')}] Dropped frame: Last one took ${lastUpdateLatency}ms (instead of ${Math.round(frameDurationMS)}ms)`.yellow);
    }
  }
};
