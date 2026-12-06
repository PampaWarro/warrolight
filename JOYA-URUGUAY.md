# Joya Uruguay 2026

What runs the jewel and the totems this year, and what broke on the way.

## What runs

- **Show computer:** the Mac mini (user `joya`), repo in `~/Documents/projects/warrolight`, branch `joya-uruguay`. It starts by itself at login (`tmux-session.sh`); the server reads its setup from `server/package.json`, set to `joya-uruguay`.
- **Network:** the Mac mini runs the show over the **joyalights Wi-Fi** (no internet). Its Ethernet cable stays **unplugged** (see below).
- **Rib Teensy (`joya-r`, port 8888):** 8 outputs × 258 LEDs. Outputs 1 to 6 are the ribs, 7 and 8 the totems (their first 258 of 300 LEDs). Firmware: `arduino/teensy-eth`, env `joya-r`, from commit f19d826.
- **Horizontals Teensy (`joya-h`, port 8887):** 3 outputs × 285 LEDs. Still on its 2023 firmware, untouched.

## Phone remote

On the joyalights Wi-Fi, open `http://joya.local:3000` on a phone or tablet: it shows a remote with a big live preview, one brightness for the whole show, and the effects as snapshot tiles. Computers open the full editor. A button in each one switches, and the browser remembers. On iPhone, Share, then Add to Home Screen, opens it full screen.

- **Brightness:** drag the bar (it snaps at 25, 50 and 75%). Off goes dark and On brings back the last level. The level and the starred effects live in `server/remote-state.json` (out of git), so they survive restarts and reboots. The editor has the same brightness as a slider on top of its preview (JC's change from master, f355363).
- **Effects:** tap to play, hold to star. Starred ones come first on every phone, then the ones that light up without music, then the ones that need music: their snapshots are dark, since the Mac mini has no microphone input yet. The snapshots render in a separate process for about 5 seconds after the server starts. An effect that crashes while rendering (today `stripe-patterns`) is left out of the remote.
- **Preview:** phones get 20 frames a second instead of 60, since the preview shares the Wi-Fi with the lights.
- **Even brightness** (a switch in the remote, on by default): every effect is scaled to give off as much light as the Joya show does on average (7.5% of full white, measured over 10-minute runs), so changing effects keeps the room at the same light. Brighter effects come down; dimmer ones come up as far as 3x, never past a channel's full value, so colors keep their hue. Each effect starts from the level measured at start and keeps adjusting over about 8 seconds. The Joya show keeps its own ups and downs, and All white, All off and the debug programs stay as they are.
- **Connections:** tap the status pill (`2 of 2 boxes online`) to see what's connected: the Mac mini, each light box (Online or Searching, its LEDs, and while it's online its frame rate and address) and how many phones and computers have the remote or editor open. Box names come from `label` in the setup's `outputDevices`.

## Wi-Fi pop-up

Phones that join joyalights can open the remote by themselves, the way hotel Wi-Fi opens its sign-in page. The server answers DNS on port 53 (every name is the Mac mini) and web requests on port 80 (every page goes on to the remote), so a phone checking "am I online?" lands on the remote. The server log says `Wi-Fi pop-up: DNS on port 53` and `Wi-Fi pop-up: web page on port 80` when both are up.

It needs two settings in the joyalights router, done once, with the Mac mini on joyalights:

1. Reserve the Mac mini's Wi-Fi address (DHCP reservation), so it never changes.
2. Set the DNS server it hands out (DHCP) to that address.

On iPhone the remote opens in the Wi-Fi sign-in window; to close it, tap Cancel, then Use Without Internet (Use Other Network leaves joyalights). Android shows a "Sign in to network" notification to tap. Anyone who joins joyalights gets the remote, so the Wi-Fi password is the only lock. On any other network nobody asks the Mac mini, so nothing changes.

## Triangle (branch joya-triangle)

Branch `joya-triangle` is `joya-uruguay` plus a second shape for the same lights, a standing triangle made of 3 strips (setup `triangle`), and a switch between them, **Joya with totems** and **Triangle**, at the top of both the editor and the phone remote.

- **Switching:** click the other button and confirm. The server saves the pick in `server/picked-setup.txt` and restarts on it; the lights pause for a few seconds. The pick holds after a reboot. The list of setups behind the buttons is `warroLight.switchableSetups` in `server/package.json`.
- **Needs the server loop** from `tmux-session.sh` (`while true; do yarn start; done`): to switch, the server exits and the loop starts it again. A server started with a setup name (`node src/index.js joyahd`) hides the buttons.
- **Triangle wiring:** one strip per side, on the horizontals Teensy (`joya-h`): left side on output 1, right side on output 2, base on output 3. 285 LEDs each (4.75 m at 60 LEDs per meter). The sides carry data from the bottom corners up to the tip, the base from left to right; a strip wired the other way gets `"reverse": true` in `server/setups/triangle.json`. Longer strips light only their first 285 LEDs unless `joya-h` is reflashed.
- **Rib Teensy:** the triangle setup sends it black, so the ribs and totems stay dark while the triangle runs (it has no lights mapped to it in `triangle.json`).

## Keep the Mac mini's Ethernet unplugged

Its Ethernet port has a fixed address, 192.168.0.100 (mask 255.255.0.0). The joyalights router seems to hand out addresses starting at 192.168.0.100, so one Teensy ends up with .100 too (the rib Teensy on 24-Nov, the horizontals one on 25-Nov). With the cable in, the Mac mini keeps every frame for .100 to itself: that Teensy's box shows connected in WarroLight, its lights stay in security mode, and the server log fills with `UNEXPECTED MSG` lines (its own frames). To use that port again, set it to DHCP first.

## Firmware fix (f19d826)

The server stops sending to a controller after 3 s without hearing from it. Before 24593fd (2023), WarroUDP broadcast `YEAH` every second, plus `PERF` while frames arrived; that refactor dropped both, so a Teensy flashed from this tree went dark 3 s after connecting. `teensy-eth` now sends them again.

## Reflashing the rib Teensy

USB cable from the rib Teensy to the Mac mini, then in `arduino/teensy-eth`: `pio run -e joya-r -t upload`. If the Teensy Loader window doesn't program it by itself, press its Program button, then Reboot. Without the physical button: `stty -f /dev/cu.usbmodem129095701 134` puts the Teensy in program mode. The loader's log is under Help, Verbose Info.

## Don't use

- `joya-uruguay-300` (300 LEDs per output, chunked UDP): the Teensy loop reads one packet per frame and its network chip holds 5 packets, so the 8 chunks of each frame never arrive whole. Plain 300 per output would need a reflash and makes frames 5 network fragments, the same as now.

## Diagnostics

`server/tools/joya-scan.sh` records for 5 minutes, into `~/joya-scan.log`, every controller announcing itself on the WarroLight ports (`YEAH` = waiting, `PERF` = getting frames) and every device on 192.168.0.x. Start it, switch the Wi-Fi to joyalights for a minute, switch back, read the log. `server/tools/joya-listen.js` is just the listener part.
