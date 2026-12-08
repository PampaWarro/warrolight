import React, { RefObject } from "react";
import _ from "lodash";
import { ConnectionStatus } from "./ConnectionStatus";
import { DevicesStatus } from "./DevicesStatus";
import { LightsSimulator } from "./LightsSimulator";
import { MicrophoneViewer } from "./MicrophoneViewer";
import { ProgramList } from "./ProgramList";
import { SetupSwitch } from "./SetupSwitch";
import {
  Program,
  ConfigValue,
  MicConfig,
  MicSample,
  RemoteState,
  RemoteLayout,
  Device,
  CurrentProgramParameters,
  SetupSwitchState,
  Thumbnails,
  AudioStatus,
  ShockwaveAction
} from "./types";
import { API } from "./api";
import { TopProgramConfig } from "./TopProgramConfig";
import { NumberParam } from "./NumberParam";
import { BooleanParam } from "./BooleanParam";
import { Remote } from "./remote/Remote";

type Mode = "remote" | "editor";
const MODE_KEY = "warrolight.mode";
// Phones use a lighter preview: it shares the Wi-Fi with the lights.
const REMOTE_PREVIEW_FPS = 20;

// Phones and tablets open the remote, computers the editor. The button in
// each one switches, and this browser remembers the choice.
const startingMode = (): Mode => {
  try {
    const saved = window.localStorage.getItem(MODE_KEY);
    if (saved === "remote" || saved === "editor") {
      return saved;
    }
  } catch (err) {}
  return window.matchMedia("(pointer: coarse)").matches ? "remote" : "editor";
};

interface Props {}

interface State {
  selected: string | null;
  programs: { [name: string]: Program };
  currentConfig: CurrentProgramParameters;
  globalConfig: { [param: string]: any };
  globalBrightness: number;
  micConfig: MicConfig;
  currentDebugHelpers?: any[],
  remoteChange: boolean;
  receivingLights: boolean;
  devices: Device[];
  connection: string;
  setupSwitch: SetupSwitchState | null;
  switchingTo: string | null;
  mode: Mode;
  favorites: string[];
  thumbnails: Thumbnails;
  evenBrightness: boolean;
  // Open remotes and editors, this page included.
  remotes: number;
  // Whether sound reaches the show computer; null until the server says.
  audio: AudioStatus | null;
}

// Quick and dirty User agent sniffing for desktop detection
const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

export class App extends React.Component<Props, State> {
  api!: API;
  lightsSim: React.RefObject<LightsSimulator>;
  micViewer: React.RefObject<MicrophoneViewer>;
  private pendingAnimationFrame?: number;
  // The remote's sound bands, and whether the mic data was already on for the
  // editor before they asked for it.
  private micListeners = new Set<(samples: MicSample[]) => void>();
  private micWasOn = false;

  constructor(props: Props) {
    super(props);
    const mode = startingMode();

    this.state = {
      selected: null,
      programs: {},
      currentConfig: {},
      globalConfig: {},
      globalBrightness: 1,
      micConfig: {
        sendingMicData: false,
        metric: "",
        input: ""
      },
      remoteChange: false,
      receivingLights: mode === "remote" || !isMobile,
      devices: [],
      connection: "connecting",
      setupSwitch: null,
      switchingTo: null,
      mode,
      favorites: [],
      thumbnails: {},
      evenBrightness: true,
      remotes: 0,
      audio: null
    };

    this.lightsSim = React.createRef();
    this.micViewer = React.createRef();
  }

  _initializeState(state: RemoteState) {
    this.setState({
      programs: _.keyBy(state.programs, "name"),
      selected: state.currentProgramName,
      currentConfig: state.currentConfig,
      globalConfig: state.globalConfig || {},
      globalBrightness: state.globalBrightness ?? 1,
      micConfig: state.micConfig,
      setupSwitch: state.setupSwitch || null,
      switchingTo: null,
      favorites: state.favorites ?? [],
      evenBrightness: state.evenBrightness ?? true
    });
    console.log(state);
  }

  _stateChange(state: RemoteState) {
    this.setState({
      selected: state.currentProgramName,
      currentConfig: state.currentConfig,
      micConfig: state.micConfig,
      globalBrightness: state.globalBrightness ?? this.state.globalBrightness,
      remoteChange: true
    });

    // console.log(state.currentProgramName, state);

    this.lightsSim.current?.updateDebugHelpers(state.currentDebugHelpers);
  }

  componentDidMount() {
    const api = new API();
    this.api = api;

    api.on("connecting", () => this.setState({ connection: "connecting" }));
    api.on("connect", () => {
      this.setState({ connection: "connected" });

      if(this.state.receivingLights) {
        setTimeout(() => api.startSamplingLights(this.previewFps()), 500);
      }
      // A restarted server starts without the mic data the bands asked for.
      if (this.micListeners.size) {
        api.setMicConfig({ sendingMicData: true });
      }
    });
    api.on("disconnect", () => this.setState({ connection: "disconnected" }));
    api.on("error", () => this.setState({ connection: "error" }));

    api.on("completeState", this._initializeState.bind(this));
    api.on("stateChange", this._stateChange.bind(this));
    api.on("switchingSetup", (name: string) => this.setState({ switchingTo: name }));
    api.on("micSample", (samples: MicSample[]) => {
      this.micViewer.current?.update(samples);
      this.micListeners.forEach((listener) => listener(samples));
    });
    api.on("favorites", (favorites: string[]) => this.setState({ favorites }));
    api.on("thumbnails", (thumbnails: Thumbnails) => this.setState({ thumbnails }));
    api.on("evenBrightness", (evenBrightness: boolean) => this.setState({ evenBrightness }));

    api.on("lightsSample", (encodedLights: string) => {
      if (this.pendingAnimationFrame) {
        return;
      }
      this.pendingAnimationFrame = window.requestAnimationFrame(() => {
        delete this.pendingAnimationFrame;
        const lights = decodeLedsColorsFromString(encodedLights);
        this.lightsSim.current?.drawCanvas(lights);
      });
    });

    api.on("layout", (layout: RemoteLayout) => {
      let geometryX = layout.geometry.x;
      let geometryY = layout.geometry.y;
      let geometryZ = layout.geometry.z;
      let minX = _.min(geometryX)!;
      let minY = _.min(geometryY)!;
      let minZ = _.min(geometryZ)!;
      let maxX = _.max(geometryX)!;
      let maxY = _.max(geometryY)!;
      let maxZ = _.max(geometryZ)!;

      const layoutObj = {
        geometryX,
        geometryY,
        geometryZ,
        minX,
        minY,
        minZ,
        maxX,
        maxY,
        maxZ
      };

      this.lightsSim.current?.updateLayout(layoutObj);
    });

    api.on("devicesStatus", (devices: Device[]) => {
      this.setState({ devices });
    });

    api.on("remotes", (remotes: number) => {
      this.setState({ remotes });
    });

    api.on("audioStatus", (audio: AudioStatus) => {
      this.setState({ audio });
    });
  }

  UNSAFE_componentWillUpdate(newProps: Props, newState: State) {
    if (
      this.state.currentConfig !== newState.currentConfig &&
      !newState.remoteChange
    ) {
      // TODO: added to typecheck, check if it's right
      if (newState.currentConfig) {
        console.log("ENTIRE CHANGING TO", newState.currentConfig);
        this.api.updateConfigParam(newState.currentConfig.overrides || {});
      }
    }
  }

  getCurrentProgram() {
    if (this.state.selected) {
      return this.state.programs[this.state.selected];
    }
    return null;
  }

  handleProgramChange = (key: string) => {
    this.setCurrentProgram(key);
  };

  setCurrentProgram = (name: string) => {
    this.api.setCurrentProgram(name);
  };

  selectPreset = (preset: string) => {
    this.api.setPreset(preset);
  };

  restartProgram = () => {
    this.api.restartProgram();
  };

  handleSwitchSetup = (name: string) => {
    this.api.switchSetup(name);
  };

  handleSetMicConfig = (config: Partial<MicConfig>) => {
    this.api.setMicConfig(config);
  };

  handleChangeProgramConfig = (config: { [name: string]: ConfigValue }) => {
    this.api.updateConfigParam(config);
  };

  handleGlobalBrightness = (name: string, value: number) => {
    this.setState({globalBrightness: value});
    this.api.setGlobalBrightness(value);
  };

  handleStartLights = () => {
    this.setState({receivingLights: true});
    this.api.startSamplingLights(this.previewFps());
  };

  previewFps() {
    return this.state.mode === "remote" ? REMOTE_PREVIEW_FPS : undefined;
  }

  handleRemoteBrightness = (value: number) => {
    this.api.setGlobalBrightness(value);
  };

  toggleBlackout = () => {
    this.api.toggleBlackout();
  };

  toggleFavorite = (programName: string) => {
    this.api.toggleFavorite(programName);
  };

  shockwave = (action?: ShockwaveAction) => {
    this.api.shockwave(action);
  };

  // The server sends this page the mic's bands only while something listens:
  // the remote's sound bands, or the editor's mic view.
  listenToMic = (listener: (samples: MicSample[]) => void) => {
    if (!this.micListeners.size) {
      this.micWasOn = this.state.micConfig.sendingMicData;
      if (!this.micWasOn) {
        this.api.setMicConfig({ sendingMicData: true });
      }
    }
    this.micListeners.add(listener);
    return () => {
      this.micListeners.delete(listener);
      if (!this.micListeners.size && !this.micWasOn) {
        this.api.setMicConfig({ sendingMicData: false });
      }
    };
  };

  toggleEvenBrightness = () => {
    this.api.setEvenBrightness(!this.state.evenBrightness);
  };

  switchMode = (mode: Mode) => {
    try {
      window.localStorage.setItem(MODE_KEY, mode);
    } catch (err) {}
    // The new preview needs the layout sent again, at its own frame rate.
    this.setState({ mode, receivingLights: true }, () =>
      this.api.startSamplingLights(this.previewFps())
    );
  };

  handleStopLights = () => {
    this.setState({receivingLights: false});
    this.api.stopSamplingLights();
  };

  handleSaveNewPreset = (programName: string, presetName: string, presetConfig: { [param: string]: ConfigValue }) => {
    this.api.savePreset(programName, presetName, presetConfig);
  }

  handleDeletePreset = (programName: string, presetName: string) => {
    this.api.deletePreset(programName, presetName);
  }

  render() {
    let currentProgram = this.getCurrentProgram();

    if (this.state.mode === "remote") {
      return (
        <Remote
          programs={this.state.programs}
          current={this.state.selected}
          currentPreset={this.state.currentConfig.currentPreset}
          favorites={this.state.favorites}
          thumbnails={this.state.thumbnails}
          globalBrightness={this.state.globalBrightness}
          devices={this.state.devices}
          remotes={this.state.remotes}
          connection={this.state.connection}
          audio={this.state.audio}
          receivingLights={this.state.receivingLights}
          simulator={this.lightsSim}
          onPlay={this.setCurrentProgram}
          onPreset={this.selectPreset}
          onBrightness={this.handleRemoteBrightness}
          onToggleOff={this.toggleBlackout}
          onToggleFavorite={this.toggleFavorite}
          onShockwave={this.shockwave}
          listenToMic={this.listenToMic}
          evenBrightness={this.state.evenBrightness}
          onToggleEven={this.toggleEvenBrightness}
          onStartPreview={this.handleStartLights}
          onStopPreview={this.handleStopLights}
          onEditor={() => this.switchMode("editor")}
          title={
            this.state.setupSwitch && this.state.setupSwitch.options.length > 1 ? (
              <SetupSwitch
                setupSwitch={this.state.setupSwitch}
                switchingTo={this.state.switchingTo}
                disabled={this.state.connection !== "connected" || this.state.switchingTo !== null}
                onSwitch={this.handleSwitchSetup}
              />
            ) : undefined
          }
        />
      );
    }

    return (
      <div>
        <div className="">
          <div className="grid-container">
            <nav className="devicesbar bg-dark d-flex justify-content-between align-items-center p-2">
              <div className="d-flex align-items-center">
                <span className="navbar-brand">WarroLight</span>
                <SetupSwitch
                  setupSwitch={this.state.setupSwitch}
                  switchingTo={this.state.switchingTo}
                  disabled={this.state.connection !== "connected" || this.state.switchingTo !== null}
                  onSwitch={this.handleSwitchSetup}
                />
              </div>
              <DevicesStatus devices={this.state.devices} />
              <div className="d-flex align-items-center">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-light mr-2"
                  onClick={() => this.switchMode("remote")}
                >
                  Remote
                </button>
                <ConnectionStatus status={this.state.connection} />
              </div>
            </nav>
            <nav className="programsbar overflow-auto py-2">
              <ProgramList
                programs={this.state.programs}
                config={this.state.currentConfig}
                selected={this.state.selected}
                onSelectPreset={this.selectPreset}
                onProgramChange={this.handleProgramChange}
              />
            </nav>
            <div className="controlsbar overflow-auto p-3">
              <TopProgramConfig
                program={currentProgram}
                selected={this.state.selected}
                config={this.state.currentConfig}
                globalConfig={this.state.globalConfig}
                programs={this.state.programs}
                onSelectPreset={this.selectPreset}
                onSaveNewPreset={this.handleSaveNewPreset}
                onDeletePreset={this.handleDeletePreset}
                onRestartProgram={this.restartProgram}
                onChangeProgramConfig={this.handleChangeProgramConfig}
                onProgramChange={this.handleProgramChange}
              />
            </div>
            <div className="preview p-2">
              <NumberParam
                name="globalBrightness"
                value={this.state.globalBrightness}
                min={0}
                max={1}
                step={0.01}
                onChange={this.handleGlobalBrightness}
              />
              <BooleanParam
                name="evenBrightness"
                value={this.state.evenBrightness}
                onChange={this.toggleEvenBrightness}
              />
              <LightsSimulator
                ref={this.lightsSim}
                height={900}
                width={1200}
                receivingData={this.state.receivingLights}
                onStart={this.handleStartLights}
                onStop={this.handleStopLights}
                real3d={true}
                stats={true}
              />
            </div>
            <div className="soundbar p-2">
              <MicrophoneViewer
                ref={this.micViewer}
                config={this.state.micConfig}
                onSetConfig={this.handleSetMicConfig}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }
}

function decodeLedsColorsFromString(
  encodedLights: string
): [number, number, number][] {
  const bytes = Uint8Array.from(atob(encodedLights), c => c.charCodeAt(0));

  const byLed = new Array(bytes.length / 3);
  for (let i = 0; i < bytes.length / 3; i += 1) {
    byLed[i] = [bytes[i * 3], bytes[i * 3 + 1], bytes[i * 3 + 2]];
  }
  return byLed;
}
