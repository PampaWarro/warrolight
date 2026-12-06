import React from "react";
import { Device } from "../types";

interface Props {
  devices: Device[];
  connection: string;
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

interface RowProps {
  tone: string;
  title: string;
  state: string;
  detail?: string | null;
}

const Row = ({ tone, title, state, detail }: RowProps) => (
  <li className="remote-conn">
    <i className={`remote-conn-dot is-${tone}`} aria-hidden="true" />
    <span className="remote-conn-title">{title}</span>
    <span className={`remote-conn-state is-${tone}`}>{state}</span>
    {detail ? <span className="remote-conn-detail">{detail}</span> : null}
  </li>
);

export const ConnectionsSheet = ({ devices, connection, remotes, onClose }: Props) => {
  const server = serverState(connection);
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
            A box that isn't online: check its power and its Ethernet cable, and that the Mac mini is on
            the joyalights&nbsp;Wi-Fi.
          </p>
        ) : null}
      </div>
    </div>
  );
};
