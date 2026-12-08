import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LightsSimulator } from "../LightsSimulator";
import { AudioStatus, Device, MicSample, Program, ShockwaveAction, Thumbnails } from "../types";
import { BrightnessSlider } from "./BrightnessSlider";
import { ConnectionsSheet } from "./Connections";
import { DropButton } from "./DropButton";
import { AllEffectsSheet, EffectList, PresetChips } from "./Effects";
import { haptic } from "./haptics";
import { effectName } from "./names";
import "./remote.scss";

interface Props {
  programs: { [name: string]: Program };
  current: string | null;
  currentPreset?: string | null;
  favorites: string[];
  thumbnails: Thumbnails;
  globalBrightness: number;
  devices: Device[];
  // Open remotes and editors, this page included.
  remotes: number;
  connection: string;
  // Whether sound reaches the show computer; null until the server says.
  audio: AudioStatus | null;
  receivingLights: boolean;
  simulator: React.RefObject<LightsSimulator>;
  title?: React.ReactNode;
  onPlay(name: string): void;
  onPreset(name: string): void;
  onBrightness(value: number): void;
  onToggleOff(): void;
  onToggleFavorite(name: string): void;
  onShockwave(action?: ShockwaveAction): void;
  // Hears the mic's bands until the returned function is called.
  listenToMic(listener: (samples: MicSample[]) => void): () => void;
  evenBrightness: boolean;
  onToggleEven(): void;
  onStartPreview(): void;
  onStopPreview(): void;
  onEditor(): void;
}

// Starred first, then the effects that light up without music, then the ones
// that wait for music, and the debug programs last. Broken ones stay out.
const effectOrder = (programs: Props["programs"], favorites: string[], thumbnails: Thumbnails) => {
  const playable = (name: string) => programs[name] && !thumbnails[name]?.broken;
  const rest = Object.keys(programs).filter((name) => playable(name) && !favorites.includes(name));
  const debug = (name: string) => name.startsWith("debug");
  return [
    ...favorites.filter(playable),
    ...rest.filter((name) => !debug(name) && !thumbnails[name]?.dark),
    ...rest.filter((name) => !debug(name) && thumbnails[name]?.dark),
    ...rest.filter(debug)
  ];
};

// short: what fits next to the shape switch on a narrow phone.
const boxesStatus = (connection: string, devices: Device[]) => {
  if (connection === "connecting") {
    return { tone: "warn", label: "Connecting", short: "…" };
  }
  if (connection !== "connected") {
    return { tone: "bad", label: "Server offline", short: "Offline" };
  }
  const online = devices.filter((device) => device.status === "running").length;
  const tone = online === devices.length ? "ok" : online ? "warn" : "bad";
  return { tone, label: `${online} of ${devices.length} boxes online`, short: `${online}/${devices.length}` };
};

// Size of the preview in device pixels, following its box on the page.
const usePreviewSize = () => {
  const box = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ width: 640, height: 480 });
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(element.clientWidth * ratio);
      const height = Math.round(element.clientHeight * ratio);
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { box, size };
};

export const Remote = (props: Props) => {
  const { programs, current, currentPreset, favorites, thumbnails, receivingLights } = props;
  const { box, size } = usePreviewSize();
  const [allOpen, setAllOpen] = useState(false);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const names = effectOrder(programs, favorites, thumbnails);
  const status = boxesStatus(props.connection, props.devices);
  const list = { names, current, favorites, thumbnails, onPlay: props.onPlay, onToggleFavorite: props.onToggleFavorite };

  useEffect(() => {
    if (!allOpen && !connectionsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAllOpen(false);
        setConnectionsOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [allOpen, connectionsOpen]);

  return (
    <div className={`remote${props.title ? " has-title" : ""}`}>
      <header className="remote-top">
        {props.title ?? <h1 className="remote-title">Joya</h1>}
        <div className="remote-top-right">
          <button
            type="button"
            className={`remote-pill is-${status.tone}`}
            aria-label={status.label}
            aria-haspopup="dialog"
            onClick={() => setConnectionsOpen(true)}
          >
            <i aria-hidden="true" />
            <span className="remote-pill-long" aria-hidden="true">{status.label}</span>
            <span className="remote-pill-short" aria-hidden="true">{status.short}</span>
          </button>
          <button type="button" className="remote-link" onClick={props.onEditor}>
            Editor
          </button>
        </div>
      </header>
      <main className="remote-body">
        <section className="remote-preview" ref={box} aria-label="Live preview">
          <LightsSimulator
            ref={props.simulator}
            width={size.width}
            height={size.height}
            receivingData={receivingLights}
            onStart={props.onStartPreview}
            onStop={props.onStopPreview}
            pausedText="Preview paused. Tap to resume."
            real3d={true}
          />
          <span className={`remote-live${receivingLights ? "" : " is-paused"}`}>
            {receivingLights ? <i aria-hidden="true" /> : null}
            {receivingLights ? "LIVE" : "PAUSED"}
          </span>
          {current ? (
            <span className="remote-now">
              {effectName(current)}
              {currentPreset ? ` · ${currentPreset}` : ""}
            </span>
          ) : null}
          <DropButton disabled={props.connection !== "connected"} onShockwave={props.onShockwave} />
        </section>
        <section className="remote-controls">
          <BrightnessSlider
            value={props.globalBrightness}
            onChange={props.onBrightness}
            onToggleOff={props.onToggleOff}
          />
          <PresetChips
            presets={(current && programs[current]?.presets) || []}
            current={currentPreset}
            onSelect={props.onPreset}
          />
          <div className="remote-label">
            <span>Effects</span>
            <span className="remote-label-actions">
              <button
                type="button"
                role="switch"
                aria-checked={props.evenBrightness}
                className={`remote-even${props.evenBrightness ? " is-on" : ""}`}
                onClick={() => {
                  haptic("tick");
                  props.onToggleEven();
                }}
              >
                <span className="remote-even-track" aria-hidden="true">
                  <span className="remote-even-knob" />
                </span>
                Even brightness
              </button>
              <button type="button" className="remote-link remote-all" onClick={() => setAllOpen(true)}>
                All {names.length}
              </button>
            </span>
          </div>
          <EffectList className="remote-effects" {...list} />
        </section>
      </main>
      {allOpen ? <AllEffectsSheet onClose={() => setAllOpen(false)} {...list} /> : null}
      {connectionsOpen ? (
        <ConnectionsSheet
          devices={props.devices}
          connection={props.connection}
          audio={props.audio}
          listenToMic={props.listenToMic}
          remotes={props.remotes}
          onClose={() => setConnectionsOpen(false)}
        />
      ) : null}
    </div>
  );
};
