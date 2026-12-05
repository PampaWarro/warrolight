import React, { useEffect, useRef } from "react";
import { Thumbnails } from "../types";
import { haptic } from "./haptics";
import { effectName } from "./names";

const LONG_PRESS_MS = 450;
const MOVE_CANCELS_PX = 8;

interface TileProps {
  name: string;
  playing: boolean;
  starred: boolean;
  thumbnail?: Thumbnails[string];
  onPlay(name: string): void;
  onToggleFavorite(name: string): void;
}

// Tap to play it, hold to star it (or press S with the keyboard).
const EffectTile = ({ name, playing, starred, thumbnail, onPlay, onToggleFavorite }: TileProps) => {
  const timer = useRef<number>();
  const start = useRef<{ x: number; y: number } | null>(null);
  const held = useRef(false);
  const cancel = () => {
    window.clearTimeout(timer.current);
    start.current = null;
  };
  const star = () => {
    haptic("press");
    onToggleFavorite(name);
  };
  return (
    <button
      type="button"
      className={`remote-tile${playing ? " is-playing" : ""}`}
      data-effect={name}
      aria-pressed={playing}
      aria-label={`${effectName(name)}${starred ? ", starred" : ""}`}
      onPointerDown={(e) => {
        held.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        timer.current = window.setTimeout(() => {
          held.current = true;
          star();
        }, LONG_PRESS_MS);
      }}
      onPointerMove={(e) => {
        const from = start.current;
        if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > MOVE_CANCELS_PX) cancel();
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => e.key.toLowerCase() === "s" && star()}
      onClick={() => {
        if (held.current) return;
        haptic("tick");
        onPlay(name);
      }}
    >
      <span className="remote-thumb">
        {thumbnail?.src ? <img src={thumbnail.src} alt="" draggable={false} /> : null}
        {starred ? <span className="remote-star" aria-hidden="true">★</span> : null}
      </span>
      <span className="remote-tile-name">{effectName(name)}</span>
    </button>
  );
};

interface ListProps {
  className: string;
  names: string[];
  current: string | null;
  favorites: string[];
  thumbnails: Thumbnails;
  onPlay(name: string): void;
  onToggleFavorite(name: string): void;
}

export const EffectList = ({ className, names, current, favorites, thumbnails, ...actions }: ListProps) => {
  const list = useRef<HTMLDivElement>(null);
  // Keep the playing effect in view when it changes (here or on another
  // phone) and when the order changes, as when the snapshots arrive.
  const order = names.join(",");
  useEffect(() => {
    if (!current) return;
    list.current
      ?.querySelector(`[data-effect="${CSS.escape(current)}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [current, order]);
  return (
    <div ref={list} className={className}>
      {names.map((name) => (
        <EffectTile
          key={name}
          name={name}
          playing={name === current}
          starred={favorites.includes(name)}
          thumbnail={thumbnails[name]}
          {...actions}
        />
      ))}
    </div>
  );
};

interface SheetProps extends Omit<ListProps, "className"> {
  onClose(): void;
}

export const AllEffectsSheet = ({ onClose, ...listProps }: SheetProps) => (
  <div className="remote-sheet" onClick={onClose}>
    <div
      className="remote-sheet-panel"
      role="dialog"
      aria-modal="true"
      aria-label="All effects"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="remote-sheet-head">
        <span>All effects</span>
        <button type="button" className="remote-link" onClick={onClose}>Done</button>
      </div>
      <p className="remote-sheet-hint">
        Hold an effect to star it. Starred ones come first, on every&nbsp;phone.
      </p>
      <EffectList className="remote-grid" {...listProps} />
    </div>
  </div>
);

interface ChipsProps {
  presets: string[];
  current?: string | null;
  onSelect(preset: string): void;
}

export const PresetChips = ({ presets, current, onSelect }: ChipsProps) =>
  presets.length ? (
    <div className="remote-presets" role="group" aria-label="Presets">
      {presets.map((preset) => (
        <button
          key={preset}
          type="button"
          className={`remote-chip${preset === current ? " is-on" : ""}`}
          aria-pressed={preset === current}
          onClick={() => {
            haptic("tick");
            onSelect(preset);
          }}
        >
          {preset}
        </button>
      ))}
    </div>
  ) : null;
