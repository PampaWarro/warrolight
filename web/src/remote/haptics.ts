// A short tap on the phone where the browser allows it: the Vibration API on
// Android, and on iPhone (iOS 18 and later) the haptic Safari plays when a
// native switch toggles. Elsewhere it does nothing.
let iosSwitch: HTMLLabelElement | null = null;

export const haptic = (kind: "tick" | "press" = "tick") => {
  if (typeof navigator.vibrate === "function") {
    navigator.vibrate(kind === "tick" ? 5 : 12);
    return;
  }
  if (!iosSwitch) {
    iosSwitch = document.createElement("label");
    iosSwitch.setAttribute("aria-hidden", "true");
    iosSwitch.style.cssText =
      "position:fixed;left:-100px;top:0;opacity:0;pointer-events:none";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.tabIndex = -1;
    input.setAttribute("switch", "");
    iosSwitch.appendChild(input);
    document.body.appendChild(iosSwitch);
  }
  iosSwitch.click();
};
