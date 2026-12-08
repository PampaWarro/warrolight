export interface Program {
  name: string;
  config: { [name: string]: ConfigDefinition };
  presets: string[];
}

export type ConfigDefinition =
  | { type: string, default: string; values: string[] }
  | { type: string, default: boolean }
  | { type: string, default: number; min: number; max: number; step: number };

export type ConfigValue = any;

export type CurrentProgramParameters = {
  defaults?: { [param: string]: ConfigValue },
  presetOverrides?: { [param: string]: ConfigValue },
  overrides?: { [param: string]: ConfigValue }
  currentPreset?: string | null
}

export interface Device {
  metadata: any;
  deviceId: string;
  status: string;
  lastFps: number;
  // The setup's name for the box (joya-r), the name people know (Ribs and
  // totems), its LED count and the address it answers from.
  name?: string;
  label?: string | null;
  lights?: number;
  address?: string | null;
}

export interface MicConfig {
  sendingMicData: boolean;
  metric: string;
  input: string;
}

export interface MicSample {
  bass: number;
  mid: number;
  high: number;
  all: number;
}

export interface RemoteState {
  programs: Program[];
  currentProgramName: string;
  currentConfig: { [name: string]: ConfigValue };
  currentDebugHelpers?: any[],
  globalConfig: { [name: string]: any };
  globalBrightness?: number;
  micConfig: MicConfig;
  setupSwitch?: SetupSwitchState;
  favorites?: string[];
  evenBrightness?: boolean;
}

export interface SetupSwitchState {
  current: string;
  options: { name: string; label: string }[];
}

// Whether sound reaches the show computer, sent every second: "none" with no
// input at all, "quiet" with an input but silence, "sound" when it hears
// sound. db: its level in dBFS, when there is an input.
export interface AudioStatus {
  state: "none" | "quiet" | "sound";
  db?: number | null;
}

// Holding the drop button: "charge" once it's held, then "release" for the
// bigger blast, or "cancel". A tap sends none.
export type ShockwaveAction = "charge" | "release" | "cancel";

// Snapshot of each effect, rendered by the server for the remote's tiles.
// broken: the program threw while rendering, so the remote leaves it out.
export type Thumbnails = {
  [program: string]: { src: string | null; dark: boolean; broken?: boolean };
};

// TODO: fill complete layout object, also decide if we need to use all of it
export interface RemoteLayout {
  geometry: { x: number[]; y: number[], z: number[] };
}
