# Joya Uruguay 2026

What runs the jewel and the totems this year, and what broke on the way.

To set up the phone remote on another show computer and other lights, follow [JOYA-REMOTE-INSTALL.md](JOYA-REMOTE-INSTALL.md).

## What runs

- **Show computer:** the Mac mini (user `joya`), repo in `~/Documents/projects/warrolight`, branch `joya-uruguay`. It starts by itself at login (`tmux-session.sh`); the server reads its setup from `server/package.json`, set to `joya-uruguay-300`.
- **Network:** the Mac mini runs the show over its **Ethernet cable** into the joyalights router (no internet), with the joyalights Wi-Fi as a backup (see The lights router).
- **Rib Teensy (`joya-r`, port 8888):** 8 outputs × 300 LEDs. Outputs 1 to 6 are the ribs (each on the first 258 of its 300), 7 and 8 the totems (all 300 LEDs), leaving the box in order from left to right (see Output order). Firmware: `arduino/teensy-eth`, env `joya-r-300` (the f19d826 firmware with 300 per output).
- **Horizontals Teensy (`joya-h`, port 8887):** 3 outputs × 285 LEDs. Still on its 2023 firmware, untouched.

## The Mac mini

What brings everything back by itself after a power cut (checked 8-Dec-2026):

- **Power and login:** it starts up after a power failure (`pmset -g`: `autorestart 1`), the computer never sleeps (`sleep 0`), and it logs in as `joya` by itself (`autoLoginUser` set, FileVault off).
- **The show:** at login, iTerm opens `tmux-session.sh`, which starts the server loop and the phone page in the tmux session `warrolight` (windows `server` and `web`).
- **Keep-awake:** `server/tools/joya.keep-awake.plist` is a LaunchAgent that runs `caffeinate -dis` from login on, and again if it stops. The computer doesn't sleep anyway; this keeps the screen on and unlocked, so Screen Sharing works without a password. To install it: `cp server/tools/joya.keep-awake.plist ~/Library/LaunchAgents/`, then `launchctl bootstrap gui/$UID ~/Library/LaunchAgents/joya.keep-awake.plist`. `launchctl bootout gui/$UID/joya.keep-awake` stops it until the next login; deleting the file from `~/Library/LaunchAgents` stops it for good.

## Phone remote

On the joyalights Wi-Fi, open `http://joya.local:3000` on a phone or tablet: it shows a remote with a big live preview, one brightness for the whole show, and the effects as snapshot tiles. Computers open the full editor. A button in each one switches, and the browser remembers. On iPhone, Share, then Add to Home Screen, opens it full screen.

- **Brightness:** drag the bar (it snaps at 25, 50 and 75%). Off goes dark and On brings back the last level. The level and the starred effects live in `server/remote-state.json` (out of git), so they survive restarts and reboots. The editor has the same brightness as a slider on top of its preview (JC's change from master, f355363).
- **Effects:** tap to play, hold to star. Starred ones come first on every phone, then the ones that light up without music, then the ones that need music: their snapshots are dark, since the Mac mini has no microphone input yet. The snapshots render in a separate process for about 5 seconds after the server starts. An effect that crashes while rendering (today `stripe-patterns`) is left out of the remote.
- **Preview:** phones get 20 frames a second instead of 60, to keep the Wi-Fi light.
- **Page:** the Mac mini serves a built copy of the page (`BROWSER=none yarn serve` in the tmux web window): about 350 KB for a phone instead of 1.1 MB, and quicker to start. After a pull that changes `web/`, press Ctrl+C in that window and run it again (it rebuilds in about 10 seconds). If the build fails, it falls back to the development server.
- **Even brightness** (a switch in the remote, on by default): every effect is scaled to give off as much light as the Joya show does on average (7.5% of full white, measured over 10-minute runs), so changing effects keeps the room at the same light. Brighter effects come down; dimmer ones come up as far as 3x, never past a channel's full value, so colors keep their hue. Each effect starts from the level measured at start and keeps adjusting over about 8 seconds. The Joya show keeps its own ups and downs, and All white, All off and the debug programs stay as they are.
- **Connections:** tap the status pill (`2 of 2 boxes online`) to see what's connected: the Mac mini, each light box (Online or Searching, its LEDs, and while it's online its frame rate and address), the music input, and how many phones and computers have the remote or editor open. Box names come from `label` in the setup's `outputDevices`.
- **Music:** the Connections row for the sound input says No input (no audio arrives: the Mac mini has no microphone yet), Silent (an input, but quieter than about -50 dBFS for 3 seconds) or Receiving, with its level. `server/src/audioStatus.js` measures the raw samples, sent to every remote once a second; the input's own levels are scaled to its recent loudest, so they can't tell silence from music. While it's Receiving, the row also shows the bass, mid and high bands scrolling by (red, green and blue, as in the editor's mic view, `web/src/remote/SoundBands.tsx`); the phone asks the server for them only while they're on screen.
- **Drop button** (the round button in the preview's corner): each tap sends a shockwave through the lights, on top of the effect, for a big moment in the music. A white ring bursts out from the middle of the jewel, reaches the ends of the totems in about 0.75 seconds and is gone by 1.2; fast taps stack, up to 4 at once. It fires on touch down, so it lands on the beat. Hold it and the explosions keep coming, with no build-up: from a third of a second in, a ring every third of a second (4 on their way out at once, with a ring and a light haptic tick on the button for each) until you let go, about 18% of full white on average at full brightness. A hold the phone interrupts (locked, switched away, closed) stops, and the server stops a hold after 60 seconds. It follows the brightness bar (nothing with Off) and lights only wired LEDs, passing them at a steady pace, so the jewel doesn't flash all at once: at full brightness it adds at most 12% of full white, about 0.1 seconds in, as it crosses the jewel. `server/src/shockwave.js` draws it after the brightness and even-brightness scaling, which measure the frame without it.

## Wi-Fi pop-up

Phones that join joyalights can open the remote by themselves, the way hotel Wi-Fi opens its sign-in page. The server answers DNS on port 53 (every name is the Mac mini) and web requests on port 80 (every page goes on to the remote), so a phone checking "am I online?" lands on the remote. The server log says `Wi-Fi pop-up: DNS on port 53` and `Wi-Fi pop-up: web page on port 80` when both are up.

It works because the joyalights router hands out the Mac mini's address, 192.168.0.100, as the DNS server (set on 6-Dec-2026, see The lights router).

On iPhone the remote opens in the Wi-Fi sign-in window; to close it, tap Cancel, then Use Without Internet (Use Other Network leaves joyalights). Android shows a "Sign in to network" notification to tap. Anyone who joins joyalights gets the remote, so the Wi-Fi password is the only lock. On any other network nobody asks the Mac mini, so nothing changes.

## Triangle (branch joya-triangle)

Branch `joya-triangle` is `joya-uruguay` plus a second shape for the same lights, a standing triangle made of 3 strips (setup `triangle`), and a switch between them, **Joya with totems** and **Triangle**, at the top of both the editor and the phone remote.

- **Switching:** click the other button and confirm. The server saves the pick in `server/picked-setup.txt` and restarts on it; the lights pause for a few seconds. The pick holds after a reboot. The list of setups behind the buttons is `warroLight.switchableSetups` in `server/package.json`.
- **Needs the server loop** from `tmux-session.sh` (`while true; do yarn start; done`): to switch, the server exits and the loop starts it again. A server started with a setup name (`node src/index.js joyahd`) hides the buttons.
- **Triangle wiring:** one strip per side, on the horizontals Teensy (`joya-h`): left side on output 1, right side on output 2, base on output 3. 285 LEDs each (4.75 m at 60 LEDs per meter). The sides carry data from the bottom corners up to the tip, the base from left to right; a strip wired the other way gets `"reverse": true` in `server/setups/triangle.json`. Longer strips light only their first 285 LEDs unless `joya-h` is reflashed.
- **Rib Teensy:** the triangle setup sends it black, so the ribs and totems stay dark while the triangle runs (it has no lights mapped to it in `triangle.json`). Its `numberOfLights` there (2400, 8 × 300) has to match the Teensy's firmware, or the LEDs past the end of the frame keep the last colors of the Joya show.

## The lights router

A TP-Link Archer A5 at 192.168.0.1, reset and set up again on 6-Dec-2026 because nobody had its admin password. Ale has the new one; it isn't in this repo.

- **Wi-Fi:** joyalights on both 2.4 and 5 GHz, WPA2-PSK with AES, with the same password as before, so saved phones join as they did.
- **DHCP:** hands out 192.168.0.101 to .199, with 192.168.0.100 (the Mac mini) as the DNS server for the Wi-Fi pop-up. 192.168.0.100 is also reserved for the Mac mini's Ethernet (4C:20:B8:E7:9A:7C).
- **Mac mini:** its cable goes into a numbered port, not the blue Internet one. Its Ethernet takes its settings from the router (DHCP), so it always gets 192.168.0.100 from the reservation. Ethernet comes before Wi-Fi in its network order, so the lights and the phones go through the cable, and its Wi-Fi still joins joyalights by itself as a backup: if the cable comes out, the lights move to the Wi-Fi on their own (phones reopen the remote at `http://joya.local:3000`). While the lights router is on, the Mac mini's internet goes through it, and it has none: to update the Mac mini, switch the router off or unplug the cable first.
- **Why the pool starts at .101:** until 6-Dec it started at .100, so a Teensy could get .100 too (the rib Teensy on 24-Nov, the horizontals one on 25-Nov). With the cable in, the Mac mini then kept every frame for .100 to itself: that box showed connected in WarroLight, its lights stayed in security mode, and the server log filled with `UNEXPECTED MSG` lines (its own frames). That's why the cable stayed out until 6-Dec.
- **After another reset:** set the Wi-Fi name and password on both bands; in DHCP, the start address .101, the DNS server 192.168.0.100 and the reservation; then reboot the router.

## Firmware fix (f19d826)

The server stops sending to a controller after 3 s without hearing from it. Before 24593fd (2023), WarroUDP broadcast `YEAH` every second, plus `PERF` while frames arrived; that refactor dropped both, so a Teensy flashed from this tree went dark 3 s after connecting. `teensy-eth` now sends them again.

## Reflashing the rib Teensy

USB cable from the rib Teensy to the Mac mini, then in `arduino/teensy-eth`: `pio run -e joya-r-300 -t upload`. If the Teensy Loader window doesn't program it by itself, press its Program button, then Reboot. Without the physical button: `stty -f /dev/cu.usbmodem129095701 134` puts the Teensy in program mode. The loader's log is under Help, Verbose Info.

Two of the firmware's libraries are gone from the PlatformIO registry (QNEthernet 0.15.0-snapshot and TeensyID 1.3.3, checked 7-Dec-2026), so `arduino/teensy-eth/lib/` keeps exact copies of both, taken on 8-Dec-2026 from the Mac mini's `.pio/libdeps/joya-r` (its November 2023 build; MIT licenses inside). Any computer with PlatformIO builds every env from them, and only OctoWS2811 and FastLED still come from the registry. The firmware is the same: built from the copies, `joya-r-300` is byte for byte what the Mac mini's libdeps give, once lwIP's assert messages carry the same file paths. The first build after pulling this removes the old copies from `.pio/libdeps` by itself.

## Output order

The rib box's cable glands are outputs 1 to 8 from left to right: ribs 1 to 6, then totems 1 and 2. Inside the box they're wired to the Teensy's channels in the order 3 4 2 1 8 7 6 5, so its firmware renumbers them: `OUTPUT_ORDER=3,4,2,1,8,7,6,5` in the `joya-r` envs of `platformio.ini` (see `include/output_order.h`). To check the labels, power the box on: for 30 seconds each output lights as many red LEDs as its number, 1 to 8 from left to right. A Teensy flashed without `OUTPUT_ORDER` counts in channel order instead, and the old tape read 3 4 2 1 8 7 6 5. A wrong list (a channel twice or missing) stops the build.

## Totems at 300 LEDs

The rib Teensy sends 300 LEDs per output (env `joya-r-300`) and the server runs setup `joya-uruguay-300`, so each totem lights all 300 of its LEDs and each rib its 258 at the start of its output. Before, the Teensy sent 258 per output (env `joya-r`, setup `joya-uruguay`), and the totems lit only their first 258.

Frames are 2400 LEDs, still 5 network packets and one packet per frame (plain UDP). The 24-Nov attempt at 300 went dark because of the missing keepalive, fixed since in f19d826, and its chunked variant could never work (the Teensy reads one packet per frame and its network chip holds 5). The mapping puts all 300 LEDs of each totem on outputs 7 and 8 and each rib on the first 258 of its 300, and the server sends 7202-byte frames.

The firmware and the server's setup have to agree: when a frame brings fewer LEDs than the Teensy drives, the rest keep their last colors. To go back to 258: `pio run -e joya-r -t upload`, then `setup` back to `joya-uruguay` in `server/package.json` (on joya-triangle, also the `switchableSetups` key, and `joya-r` in `triangle.json` back to 2064 lights and 258 per output), and restart the server loop.

## Checking the wiring

The effect **Debug LED numbers** (at the end of the effect list) shows how the strips are wired:

- **Colors:** every strip has its own color, picked to stay apart on screen and on the LEDs: ribs 1 to 6 red, cyan, yellow, blue, green, pink (rib box outputs 1 to 6), totem 1 mint and totem 2 purple (outputs 7 and 8), horizontals 1 to 3 orange, white, sky (horizontals box outputs 1 to 3). On the triangle, its left side, right side and base are red, cyan, yellow.
- **Counting:** the LEDs are counted like a tape measure. LED 1 is a mark, then one LED every 10, three around every 50 and five around every 100. Marks are white, and dark on the white strip. The last LED the output drives blinks, so the white start shows the direction and the blink shows where the output stops (LED 300 on the totems, 285 on the horizontals; a rib's output runs past the end of its 258 LEDs, so the ribs don't blink).
- **One LED:** in the editor, `showLed` lights one LED number on every output, with a dark LED on each side, and `colorBrightness` sets how bright the colors are next to the white marks.
- **One strip:** its chips in the remote (All, the ribs, the horizontals, then the totems) keep one strip lit and turn the rest off (`onlyStrip` in the editor).
- **Setup:** in each of the setup's `outputDevices`, `ledsPerOutput` says how many LEDs one output drives (258 or 300 on the rib Teensy, 285 on the horizontals one) and `outputNames` names its strips; the setup's `stripOrder` lists strips in the order they take colors and appear as chips. Without them, a whole box counts as one strip, named after its `label`.

## Diagnostics

`server/tools/joya-scan.sh` records for 5 minutes, into `~/joya-scan.log`, every controller announcing itself on the WarroLight ports (`YEAH` = waiting, `PERF` = getting frames) and every device on 192.168.0.x. Start it with the Mac mini's cable in the lights router, then read the log. `server/tools/joya-listen.js` is just the listener part.
