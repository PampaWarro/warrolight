import { MicConfig, ConfigValue, ShockwaveAction } from "./types";
import { EventEmitter } from "events";
import ReconnectingWebSocket from "reconnecting-websocket";

export class API extends EventEmitter {
  ws: ReconnectingWebSocket;

  constructor() {
    super();

    // Grab host from current page, so that it works from other devices
    const ws = new ReconnectingWebSocket(`ws://${window.location.hostname}:8080/`, "warro");
    this.emit("connecting");

    ws.addEventListener("open", () => {
      this.emit("connect");
    });

    ws.addEventListener("close", () => {
      this.emit("disconnect");
    });

    ws.addEventListener("message", e => {
      const [event, data] = JSON.parse(e.data);
      this.emit(event, data);
    });

    this.ws = ws;
  }

  setCurrentProgram(name: string) {
    this.send("setCurrentProgram", name);
  }

  setPreset(preset: string) {
    this.send("setPreset", preset);
  }

  savePreset(programName: string, presetName: string, currentConfig: { [param: string]: ConfigValue }) {
    this.send("savePreset", {programName, presetName, currentConfig});
  }

  deletePreset(programName: string, presetName: string) {
    this.send("deletePreset", {programName, presetName});
  }

  restartProgram() {
    this.send("restartProgram");
  }

  updateConfigParam(config: { [name: string]: ConfigValue }) {
    this.send("updateConfigParam", config);
  }

  setGlobalBrightness(value: number) {
    this.send("setGlobalBrightness", value);
  }

  setMicConfig(config: Partial<MicConfig>) {
    this.send("setMicConfig", config);
  }

  // fps: frames per second to send; leave it out for every frame.
  startSamplingLights(fps?: number) {
    this.send("startSamplingLights", fps ? { fps } : undefined);
  }

  toggleBlackout() {
    this.send("toggleBlackout");
  }

  toggleFavorite(programName: string) {
    this.send("toggleFavorite", programName);
  }

  // The drop button: a ring of light bursts out over the effect. Held, it
  // charges a bigger one (see ShockwaveAction).
  shockwave(action?: ShockwaveAction) {
    this.send("shockwave", action);
  }

  // Scale every effect to about the same light as the Joya show.
  setEvenBrightness(on: boolean) {
    this.send("setEvenBrightness", on);
  }

  stopSamplingLights() {
    this.send("stopSamplingLights");
  }

  switchSetup(name: string) {
    this.send("switchSetup", name);
  }

  private send(event: string, data?: object | string | number | boolean) {
    if (this.ws.readyState !== 1 /* OPEN */) {
      console.warn("websocket not ready when attempting to send message");
      return;
    }
    this.ws.send(JSON.stringify([event, data]));
  }
}
