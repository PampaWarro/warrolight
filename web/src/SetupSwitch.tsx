import React from "react";
import { SetupSwitchState } from "./types";

interface Props {
  setupSwitch: SetupSwitchState | null;
  switchingTo: string | null;
  disabled: boolean;
  onSwitch(name: string): void;
}

// Switches the lights between the setups listed in server/package.json under
// warroLight.switchableSetups. The server restarts on the one picked.
export class SetupSwitch extends React.Component<Props> {
  render() {
    const { setupSwitch, switchingTo, disabled, onSwitch } = this.props;
    if (!setupSwitch || setupSwitch.options.length < 2) {
      return null;
    }

    return <div className="btn-group btn-group-sm" role="group" aria-label="Lights setup">
      {setupSwitch.options.map(({ name, label }) => {
        const isCurrent = name === setupSwitch.current;
        const onClick = () => {
          if (!isCurrent && window.confirm(`Switch the lights to ${label}? The server restarts, so the lights pause for a few seconds.`)) {
            onSwitch(name);
          }
        };
        return <button key={name}
                       type="button"
                       className={"btn " + (isCurrent ? "btn-light" : "btn-outline-light")}
                       aria-pressed={isCurrent}
                       disabled={disabled}
                       onClick={onClick}>
          {name === switchingTo ? `Switching to ${label}…` : label}
        </button>;
      })}
    </div>;
  }
}
