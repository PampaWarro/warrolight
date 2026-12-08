import React from "react";
import { AudioStatus, Device, MicSample } from "../types";
import { SoundBands } from "./SoundBands";

interface Props {
  devices: Device[];
  connection: string;
  // Whether sound reaches the Mac mini; null until the server says.
  audio: AudioStatus | null;
  // Hears the mic's bands until the returned function is called.
  listenToMic(listener: (samples: MicSample[]) => void): () => void;
  // Open remotes and editors, this page included.
  remotes: number;
  onClose(): void;
}

const serverState = (connection: string) => {
  if (connection === "connected") {
    return { tone: "ok", label: "Connected" };
  }
  if (connection === "connecting") {
    return { tone: "warn", label: "Connecting" };
  }
  return { tone: "bad", label: "Offline" };
};

// A box is "running" once it answers; it searches again after 3 s of silence.
const boxState = (status: string) => {
  switch (status) {
    case "running":
      return { tone: "ok", label: "Online" };
    case "connecting":
    case "waiting":
      return { tone: "warn", label: "Searching" };
    case "error":
      return { tone: "bad", label: "Error" };
    default:
      return { tone: "warn", label: "Starting" };
  }
};

// "joya-r · 2064 LEDs · 60 fps · 192.168.0.101": the frame rate and address
// only while it's online.
const boxDetail = (device: Device) => {
  const online = device.status === "running";
  const fps = Math.round(Number(device.lastFps));
  return [
    device.label ? device.name : null,
    device.lights ? `${device.lights} LEDs` : null,
    online && fps > 0 ? `${fps} fps` : null,
    online ? device.address : null
  ]
    .filter(Boolean)
    .join(" · ");
};

// The music effects react to the sound input: "Receiving" with its level,
// "Silent" when an input is on but hears nothing, "No input" without one.
const musicState = (audio: AudioStatus) => {
  switch (audio.state) {
    case "sound":
      return {
        tone: "ok",
        label: "Receiving",
        detail: typeof audio.db === "number" ? `Level ${String(audio.db).replace("-", "−")} dB` : null
      };
    case "quiet":
      return { tone: "warn", label: "Silent", detail: "An input is on, but no sound reaches it." };
    default:
      // A no-break space keeps "Mac mini." together on the last line.
      return { tone: "warn", label: "No input", detail: "Plug a microphone or the DJ's line out into the Mac mini." };
  }
};

interface RowProps {
  tone: string;
  title: string;
  state: string;
  detail?: string | null;
  children?: React.ReactNode;
}

const Row = ({ tone, title, state, detail, children }: RowProps) => (
  <li className="remote-conn">
    <i className={`remote-conn-dot is-${tone}`} aria-hidden="true" />
    <span className="remote-conn-title">{title}</span>
    <span className={`remote-conn-state is-${tone}`}>{state}</span>
    {detail ? <span className="remote-conn-detail">{detail}</span> : null}
    {children}
  </li>
);

export const ConnectionsSheet = ({ devices, connection, audio, listenToMic, remotes, onClose }: Props) => {
  const server = serverState(connection);
  const music = audio ? musicState(audio) : null;
  const reached = connection === "connected";
  const missing = devices.some((device) => device.status !== "running");
  return (
    <div className="remote-sheet" onClick={onClose}>
      <div
        className="remote-sheet-panel is-narrow"
        role="dialog"
        aria-modal="true"
        aria-label="Connections"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="remote-sheet-head">
          <span>Connections</span>
          <button type="button" className="remote-link" onClick={onClose}>Done</button>
        </div>
        <ul className="remote-conns">
          <Row
            tone={server.tone}
            title="Mac mini"
            state={server.label}
            detail={reached ? window.location.hostname : "Check that this phone is on the joyalights Wi-Fi."}
          />
        </ul>
        {reached && devices.length ? (
          <>
            <h2 className="remote-conns-label">Light boxes</h2>
            <ul className="remote-conns">
              {devices.map((device) => {
                const state = boxState(device.status);
                return (
                  <Row
                    key={device.deviceId}
                    tone={state.tone}
                    title={device.label || device.name || device.deviceId.replace(/^E /, "")}
                    state={state.label}
                    detail={boxDetail(device)}
                  />
                );
              })}
            </ul>
          </>
        ) : null}
        {reached && music ? (
          <>
            <h2 className="remote-conns-label">Music</h2>
            <ul className="remote-conns">
              <Row tone={music.tone} title="Sound input" state={music.label} detail={music.detail}>
                {audio && audio.state === "sound" ? <SoundBands listen={listenToMic} /> : null}
              </Row>
            </ul>
          </>
        ) : null}
        {reached && remotes > 0 ? (
          <>
            <h2 className="remote-conns-label">Remotes</h2>
            <ul className="remote-conns">
              <Row tone="ok" title="Phones and computers" state={`${remotes} open`} detail="This one included" />
            </ul>
          </>
        ) : null}
        {reached && missing ? (
          <p className="remote-sheet-hint">
            A box that isn't online: check its power and its cable to the router, and the Mac
            mini's&nbsp;cable.
          </p>
        ) : null}
      </div>
    </div>
  );
};
