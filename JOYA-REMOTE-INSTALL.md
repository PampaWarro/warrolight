# Install the Joya phone remote: a guide for Joya Argentina's agent

Updated 9 December 2026.

## Read this first

The phone remote is part of WarroLight on branch `joya-uruguay` of [github.com/PampaWarro/warrolight](https://github.com/PampaWarro/warrolight), not on master yet. Installing it means running that branch on your show computer with a setup that describes your lights.

What you get:

- **Phone page** at `http://<show computer>:3000`: a big live preview, one brightness for the whole show (snaps at 25, 50 and 75%, plus Off), effects as picture tiles (tap to play, hold to star), and a pill showing boxes online and open remotes.
- **Drop button:** the round button on the preview sends a white ring from the middle of the lights out to their ends, on top of the effect. A tap fires one ring the moment the finger lands; hold it and a ring fires every third of a second until you let go.
- **Music:** tap the pill and its Music row says whether sound reaches the show computer (No input, Silent or Receiving, with its level). While it's Receiving, the row shows the bass, mid and high bands scrolling by. It needs the optional audio step in section 3.
- **Even brightness:** every effect comes out at about the same amount of light. On by default.
- **Debug LED numbers:** an effect that gives each strip its own color and marks its LEDs, with one chip per strip to light it alone.
- **Wi-Fi pop-up:** phones that join the lights Wi-Fi open the remote by themselves, once the router is set up (section 5).
- **Editor:** computers still get the full editor, with a button to switch.

Which branch:

| Branch | What it has | Use it when |
| --- | --- | --- |
| `joya-uruguay` | The remote and everything above, one shape | You want the remote for your lights |
| `joya-triangle` | The same, plus a button that switches between two shapes | You also want a second shape on the same lights |
| `master` | No remote. 57 commits behind `joya-uruguay` on 9 December 2026 | Not for this install |

Rules for the installing agent:

1. Ask the humans before you flash firmware, change router settings, change macOS settings (login, sleep, startup items) or push to the shared repo.
2. Never put passwords in the repo, in a setup file or in this doc.
3. Keep their current software and setup untouched until the new one works, so they can go back.
4. Run each section's check before moving on. The order is sections 2 to 7; section 8 only if they reflash boxes.

## Ask the humans first

Get these answers before you install anything. Most of the work in sections 4 and 5 depends on them.

| Ask | Why it matters | Used in |
| --- | --- | --- |
| Which computer runs the show: Mac or Linux, model, OS version, user account | Install steps and the start-at-login setup differ | 3, 6 |
| Do they already run WarroLight? Where is the repo, which branch and commit, how does it start? | You keep it as the way back, and may reuse its setup file | 3, 4 |
| The lights: how many strips, what each one is (rib, totem, horizontal), LEDs per strip | The setup file lists every strip and its length | 4 |
| The controllers: what boards (Teensy 4.1 boxes like Uruguay, ESP32, other), how many, which output carries which strip, UDP port of each | The setup maps lights to boxes and outputs; the debug chips name each strip | 4, 8 |
| Is their structure the same Joya as Uruguay (jewel of 6 ribs, 3 horizontals, 2 wired totems)? | If yes, the Uruguay setup works with few changes | 4 |
| The router: model, who has its admin login, Wi-Fi name | The pop-up needs two router settings, entered by the person with the login | 5 |
| How the show computer connects: cable to the router or Wi-Fi, and its MAC address on that link | The router reserves that computer's address | 5 |
| One shape or a shape switch? | Picks `joya-uruguay` or `joya-triangle` | 3 |
| Who should control the lights? | Anyone on the lights Wi-Fi can use the remote; the Wi-Fi password is the only lock | 5 |

If they can't say which strip is on which output, install anyway with your best guess and use Debug LED numbers (section 7) to find out.

## Install the software

Clone the repo into a new folder on the show computer, check out the branch, install with Node 16 and yarn 1, then build the phone page. Leave any existing WarroLight folder as it is.

1. Install the tools. On macOS: [nvm](https://github.com/nvm-sh/nvm), then `nvm install 16 && nvm alias default 16`, then `npm install -g yarn` and `brew install cmake tmux`. On Linux, the same with your package manager.
2. Clone and pick the branch:

```bash
git clone https://github.com/PampaWarro/warrolight.git ~/warrolight-remote
cd ~/warrolight-remote
git checkout joya-uruguay   # or joya-triangle for the shape switch
```

3. Install the server: `cd server && yarn`
4. Build and serve the phone page: `cd ../web && yarn && BROWSER=none yarn serve`. It prints `Built page on http://localhost:3000`. Stop it with Ctrl+C once you have seen that.
5. Optional, for effects that react to music: `cd ../audio && yarn`. It needs cmake; on a Raspberry Pi use the `CFLAGS` line in the README. Without it the server still runs and keeps retrying the audio input.

Why Node 16: `web/` builds with node-sass 7.0.3, which ships ready builds only up to Node 17; on a newer Node it tries to compile itself and often fails. If only a newer Node is possible, run `yarn remove node-sass && yarn add -D sass` in `web/` and build again; the page comes out the same. Keep that change local unless the humans want it pushed.

**Check:** `cd ../server && yarn start` runs without errors, and `http://localhost:3000` loads (a computer shows the editor; a phone, or the remote button, shows the remote). Until section 4 the server runs the Uruguay setup and looks for Uruguay's boxes, so no lights move yet. Stop it with Ctrl+C.

## Point it at their lights

The server drives the setup that `server/package.json` names under `warroLight.setup`. Make a setup file for their lights in `server/setups/`, for example `joya-argentina.json`, and point `setup` at it.

Where to start:

| Their lights | Start from | What to change |
| --- | --- | --- |
| Same as Uruguay: Teensy 4.1 boxes, a rib box (8 outputs of 300) and a horizontals box (3 outputs of 285) | `joya-uruguay-300.json` | Box names and ports if different; strip names |
| The 2024 Joya with totems: ESP32 boxes `joya-r1`, `joya-r2`, `joya-h` and a totems gateway | `joyahdtotems.json` | Add the three strip fields below |
| Anything else | The closest file in `server/setups/`, with its geometry and shape mapping | A new geometry if the shape differs |

The fields, as in `joya-uruguay-300.json`:

- `geometry`, `shapeMapping`, `presetsFile`: file names in `setups/geometries/`, `setups/shape-mappings/` and `setups/program-presets/`. The geometry places every LED in 3D; the mapping names the groups effects use.
- `lights`: how many LEDs the geometry has (4203 for the Joya drawn with 6 totems).
- `outputDevices`: one entry per box. `type` is `udp` for teensy-eth boxes, `udp-chunked` for the 2024 ESP32 boxes (also `udp-wled`, `serial`). `params` holds `name` (its `.local` name), `udpPort` and `numberOfLights`. `label` is the box name the remote shows.
- `lightsToDevicesMapping`: which geometry LEDs go to which box, as `{from, to, baseIndex, deviceName}`. In Uruguay, geometry LEDs 258 to 516 (rib 2) go to `joya-r` starting at its LED 300.
- Strip names for Debug LED numbers: `ledsPerOutput` and `outputNames` inside each box, plus a top-level `stripOrder` listing strip names in the order they take colors and appear as chips. Without them a whole box counts as one strip, named after its `label`.

Then select it in `server/package.json`:

```json
"warroLight": {
  "setup": "joya-argentina"
}
```

On `joya-triangle`, also list it in `switchableSetups` with the name its button shows, next to `"triangle": "Triangle"`.

The box firmware and the setup must agree on LEDs per output: when a frame brings fewer LEDs than a box drives, the rest keep their last colors. The Uruguay drawing has 6 totems but only 2 wired, so 4 stay dark; if all 6 are wired at their show, map all 6.

**Check:** restart the server. The remote's pill says every box is online (for example "2 of 2 boxes online"), and Debug LED numbers shows one chip per strip with their names.

## Router settings for the phone pop-up

Two router settings make phones open the remote by themselves: the router hands out the show computer as the Wi-Fi's DNS server, and keeps a fixed address for that computer. Without them the remote still works, typed by hand at `http://<show computer address>:3000`.

The person with the router login enters these. Uruguay's values are the example:

1. **Reserve an address** for the show computer, by the MAC address of the link it uses (cable or Wi-Fi). Uruguay: 192.168.0.100 for the Mac mini's Ethernet.
2. **Start the DHCP pool after it**, so no box can get that address. Uruguay: 192.168.0.101 to .199. When a box once got the computer's address there, the computer kept that box's frames and its lights froze.
3. **Set the DHCP DNS server** to the reserved address. Uruguay: 192.168.0.100.
4. Reboot the router.
5. Plug the show computer's cable into a numbered port, not the Internet one. If it also has Wi-Fi, put Ethernet first in its network order so the lights go over the cable.

How it works: the server answers DNS on port 53 (every name is the show computer) and web requests on port 80 (every page goes on to the remote). A phone that checks whether it is online lands on the remote. On any other network nobody asks, so nothing changes.

- **Ports 53 and 80:** macOS lets a normal user open them. On Linux, run `sudo setcap 'cap_net_bind_service=+ep' "$(which node)"` once, or the pop-up stays off; the server still runs and logs a warning.
- **No internet:** the lights router has none, so the show computer has no internet while that's its only network. To update it, switch the router off or unplug the cable.
- **Anyone on the lights Wi-Fi can control the show.** The Wi-Fi password is the only lock.
- **On the phone:** iPhone opens the remote in the sign-in window; tap Cancel, then Use Without Internet (Use Other Network leaves the Wi-Fi). Android shows a "Sign in to network" notification. To reopen later: `http://<computer name>.local:3000` or the reserved address.

**Check:** the server log shows `Wi-Fi pop-up: DNS on port 53` and `Wi-Fi pop-up: web page on port 80`. A phone that forgets the lights Wi-Fi and joins it again gets the remote by itself.

## Run it and make it start by itself

`tmux-session.sh`, at the repo's root, runs the show: it opens a tmux session named `warrolight` with a `server` window (a loop that restarts the server whenever it stops) and a `web` window (the phone page). The loop matters: the shape switch on `joya-triangle` restarts the server by exiting.

On the show Mac, with the humans' OK for each setting:

1. **Start at login:** make `~/Desktop/warrolight.command` containing `~/warrolight-remote/tmux-session.sh`, run `chmod +x` on it, and add it in System Settings > General > Login Items. Uruguay's Mac mini does the same with iTerm.
2. **Log in by itself:** System Settings > Users & Groups > Automatically log in as the show user. This needs FileVault off.
3. **Power on after an outage and never sleep:** `sudo pmset -a autorestart 1 sleep 0`. A human types the password.
4. **Keep the screen on and unlocked**, so remote access keeps working. From the repo's root:

```bash
cp server/tools/joya.keep-awake.plist ~/Library/LaunchAgents/
launchctl bootstrap gui/$UID ~/Library/LaunchAgents/joya.keep-awake.plist
```

It runs `caffeinate -dis` from every login on, and again if it stops. `launchctl bootout gui/$UID/joya.keep-awake` stops it until the next login.

On Linux, start `tmux-session.sh` from a systemd user service or the desktop's autostart, turn on auto-login, and set the BIOS to power on after an outage.

**Check:** restart the computer and touch nothing. Within about two minutes the remote loads and the boxes show online. `pmset -g` lists `autorestart 1` and `sleep 0`, and `launchctl list joya.keep-awake` shows a PID.

## Check it works

The install is done when every box reports `running`, Debug LED numbers lights each strip in the right place, and a phone joining the lights Wi-Fi gets the remote by itself.

1. **Boxes and chips, without a phone.** Save this as `check.js` in `server/` and run `node check.js` (or `node check.js <show computer address>` from another computer on the network). It reads the server; it changes nothing.

```js
const WebSocket = require("ws");
const ws = new WebSocket("ws://" + (process.argv[2] || "localhost") + ":8080/", "warro");
const out = {};
ws.on("message", (m) => {
  const [event, data] = JSON.parse(m);
  if (event === "completeState") {
    const debug = (data.programs || []).find((p) => p.name === "debugLedNumbers");
    out.chips = debug ? debug.presets : "no debugLedNumbers";
  }
  if (event === "devicesStatus") out.boxes = data.map((d) => `${d.label || d.name}: ${d.status}`);
  if (out.chips && out.boxes) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
});
setTimeout(() => { console.log(JSON.stringify(out, null, 1)); process.exit(1); }, 20000);
```

Uruguay's answer: `"Ribs and totems: running"`, `"Horizontals: running"`, and the chips `All`, `Rib 1 red` to `Rib 6 pink`, `Horizontal 1 orange` to `Horizontal 3 sky`, `Totem 1 mint`, `Totem 2 purple`. A box stuck at `connecting` means the server never heard from it: check its power, its cable and its port in the setup.

2. **Every strip in its place.** With the humans at the lights, play Debug LED numbers from the remote. Strips take colors in `stripOrder` order: red, cyan, yellow, blue, green, pink, orange, white, sky, mint, purple. A color in the wrong place means a strip in the wrong output, or a wrong `outputNames` or mapping entry. Tapping a chip lights that strip alone.
3. **Counting along a strip.** LED 1 and every 10th LED are white, with 3 white LEDs around every 50th and 5 around every 100th. The last LED an output drives blinks once a second. A strip that ends before the blink is shorter than its output.
4. **The phone pop-up:** the check in section 5.

When done, play their usual effect again: Debug LED numbers stays on until someone picks another.

## Firmware, only for Teensy boxes

The remote needs no new firmware. Flash only if they use Teensy 4.1 boxes with `arduino/teensy-eth` and need a different LED count or output order, and only with the humans' OK.

- **Flash from the Joya branch, never from master.** The server drops a box after 3 seconds of silence. The `teensy-eth` firmware on the Joya branches reports in every second (fix f19d826); boxes built from master's copy can go dark 3 seconds after connecting.
- **Envs** in `arduino/teensy-eth/platformio.ini`: `joya-r` (8 outputs of 258), `joya-r-300` (8 of 300), `joya-h` (3 of 285). For their boxes, copy an env and set `LEDS_PER_STRIP`, `UDP_PORT`, `HOSTNAME` and, if the cables leave the box out of order, `OUTPUT_ORDER` (the channel behind each cable gland, left to right).
- **Libraries:** QNEthernet 0.15.0-snapshot and TeensyID 1.3.3 are gone from the PlatformIO registry, so `arduino/teensy-eth/lib/` keeps exact copies. OctoWS2811 and FastLED still come from the registry. Any computer with PlatformIO builds it.
- **Flashing:** USB cable from the Teensy to the computer, then in `arduino/teensy-eth`: `pio run -e <env> -t upload`. If the Teensy Loader doesn't program it, press the Teensy's Program button. Unplug the USB before power-cycling the box: a Teensy powered by USB stays in its loader.
- **Match the setup:** the env's LEDs per output must equal the setup's `ledsPerOutput` for that box (section 4).

**Check:** for 30 seconds after the box powers on, output 1 lights 1 red LED at its start, output 2 lights 2, and so on, in cable order when `OUTPUT_ORDER` is right. Then `check.js` shows the box `running`.

## Known problems and where things live

Each of these happened in Uruguay in November and December 2026.

| What you see | Cause | Fix |
| --- | --- | --- |
| A box shows connected, its lights stay in their startup pattern, and the log fills with `UNEXPECTED MSG` | The box got the show computer's address | Start the DHCP pool after the reserved address (section 5) |
| A box goes dark about 3 seconds after connecting | Its firmware was built without the report-in fix | Flash it from the Joya branch (section 8) |
| The last LEDs of a strip keep old colors | The setup sends fewer LEDs per output than the box drives | Match `ledsPerOutput` and the firmware env |
| `yarn` fails in `web/` on node-sass | Node 18 or newer | Node 16, or swap node-sass for sass (section 3) |
| Phones don't get the pop-up | Router DNS not set, ports 53 and 80 not open, or the iPhone left with Use Other Network | Sections 5 and 6 |
| The remote says Server offline | The server window stopped | `tmux attach -t warrolight`; the loop restarts the server by itself |
| The show computer has no internet | The lights router has none | Expected; switch the router off to update |
| 4 totems stay dark with the Uruguay drawing | Only 2 of its 6 drawn totems are wired | Expected; map them if theirs are wired |
| The effect stripe-patterns shows as broken | It crashes on every setup | Known; the remote leaves it out |

Where things live, on the Joya branches:

| Path | What it is |
| --- | --- |
| `tmux-session.sh` | Starts the server loop and the phone page |
| `server/package.json` | `warroLight.setup` (and `switchableSetups` on `joya-triangle`) |
| `server/setups/` | Setups, with `geometries/`, `shape-mappings/`, `program-presets/` |
| `server/src/captivePortal.js` | The Wi-Fi pop-up: DNS on port 53, web on port 80 |
| `server/src/light-programs/programs/debugLedNumbers.js` | Debug LED numbers |
| `server/remote-state.json` | Brightness, Off level and starred effects; not in git |
| `web/src/remote/` | The phone remote |
| `web/serve-build.js` | Builds and serves the phone page on port 3000 |
| `server/tools/joya.keep-awake.plist` | The keep-awake for macOS |
| `arduino/teensy-eth/` | Box firmware, its envs, and `lib/` with the exact libraries |
| [JOYA-URUGUAY.md](https://github.com/PampaWarro/warrolight/blob/joya-uruguay/JOYA-URUGUAY.md) | Uruguay's full notes: network, router, wiring, firmware history |
