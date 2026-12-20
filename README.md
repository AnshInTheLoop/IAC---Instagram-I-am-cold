# IAC — Instagram I am cold

Browse Instagram on desktop with an **Xbox**, **PlayStation (DualShock 4 / DualSense / DualSense Edge / PS3)**, or any DirectInput gamepad in Chrome, Brave, Edge, or other Chromium browsers.

No build step, no external servers, no tracking.

## Features
- Works out of the box with **Xbox** and **PlayStation** controllers (standard mapping and Windows DirectInput DS4/DualSense)
- Automatically switches in-page guide labels to PlayStation (`✕ ○ □ △ L1 R1 L2 R2 Share Options`) or Xbox (`A B X Y LB RB LT RT Back Start`)
- Full navigation across **Reels**, **Home**, **Explore**, **Profile**, **Post modals**, **Comments**, **Share**, and **Direct Messages**
- **Auto-scroll** on Reels (`L3`), **persistent volume** (`LT/RT` or `L2/R2`), and smooth **ad scrolling**
- **Portrait-mode Reels fix**: displays one centered Reel per page on `/reels/` only, clearing the left tabs rail without touching Home or other tabs
- Includes a built-in **controller setup / remap wizard** for non-standard controllers

## Install
1. Clone or download this repository and unzip it.
2. Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select this folder.
4. Reload `https://www.instagram.com/` (both the content script and the `Permissions-Policy` header override apply on page load).
5. Click anywhere on the Instagram page, then press any button on your controller.

Two translucent pills appear at the top-right: controller connection status (click it anytime to remap buttons) and the auto-scroll indicator.

## Controls
| Context | Xbox | PlayStation | Action |
|---|---|---|---|
| Anywhere | `LB` / `RB` | `L1` / `R1` | Switch between Home, Reels, Messages, Explore & Profile |
| Anywhere | `Back` / `View` | `Share` / `Create` | Open / close the controls guide (`B` / `○` also closes it) |
| Reels | Sticks ↕ / D-pad ↕ | Sticks ↕ / D-pad ↕ | Next / previous reel |
| Reels | `L3` | `L3` | Toggle auto-scroll when a reel finishes |
| Reels | `A` / `X` / `Y` | `✕` / `□` / `△` | Like / mute / save |
| Home Feed | Sticks ↕ / D-pad ↕ | Sticks ↕ / D-pad ↕ | Step post by post |
| Home Feed | `A` / `B` | `✕` / `○` | Like post / open full post & comments popup |
| Home Feed | D-pad ◀ ▶ | D-pad ◀ ▶ | Carousel prev / next (or seek video ±5s) |
| Explore / Profile | D-pad / Sticks ↕ | D-pad / Sticks ↕ | Move highlight across the post grid |
| Explore / Profile | `A` / `B` | `✕` / `○` | Open highlighted post or reel |
| Comments & Post Popup | `B` | `○` | Open / close comments or post popup |
| Comments & Post Popup | D-pad ↕ | D-pad ↕ | Highlight each comment |
| Comments & Post Popup | `A` | `✕` | Like / unlike highlighted comment (or post if none picked) |
| Comments & Post Popup | Sticks ↕ | Sticks ↕ | Smoothly scroll comments |
| Share | `R3` | `R3` | Open / close share panel |
| Share | D-pad | D-pad | Highlight people in the grid |
| Share | `B` / `A` | `○` / `✕` | Select person / send to all selected |
| Direct Messages | D-pad ↕ / `A` | D-pad ↕ / `✕` | Pick & open conversation · in chat: pick message or shared reel |
| Direct Messages | `A` (in chat) | `✕` (in chat) | Like / unlike highlighted message, or open shared reel |
| Direct Messages | `B` / Sticks ↕ | `○` / Sticks ↕ | Back to DM inbox / scroll chat or inbox |
| Playback & Audio | `Start` | `Options` | Play / pause |
| Playback & Audio | `LT` / `RT` | `L2` / `R2` | Volume down / up (hold to repeat; saved across reels) |
| Playback & Audio | D-pad ◀ ▶ | D-pad ◀ ▶ | Seek video ±5s |

## PlayStation Controller Notes
- **USB & Bluetooth**: Most DualShock 4 and DualSense controllers work immediately over USB or Bluetooth in Chromium browsers with no extra tools (no DS4Windows or Steam required).
- **DirectInput fallback**: Windows DirectInput DS4/DualSense layouts (10+ axes, D-pad on axis 9) are mapped automatically (`✕` = button 1, `○` = button 2, `□` = button 0, `△` = button 3, right stick on axis 5).
- **Linux / third-party pads**: If a controller reports a different non-standard layout, the setup wizard walks you through remapping it once and saves it per controller.

## Settings Popup
Click the extension icon in your browser toolbar to:
- Toggle the extension, rumble feedback, on-screen popups, or live input debug overlay
- Adjust analog stick sensitivity
- Start or reset custom controller mapping

## How It Works
Instagram sends a `Permissions-Policy: gamepad=()` header that blocks the browser Gamepad API. `rules.json` uses Chrome's `declarativeNetRequest` API to append `gamepad=(self)` only for `https://www.instagram.com/`, keeping Instagram's other policy restrictions intact. `bridge.js` syncs settings with `chrome.storage`, and `content.js` runs in the page's main world to handle gamepad input and navigation.

## Privacy
- Runs strictly on `https://www.instagram.com/*`.
- Stores settings and custom mappings locally in browser storage (`chrome.storage`).
- No analytics, no telemetry, no remote requests.

## Troubleshooting
- **Gamepad API blocked**: Reload the extension card in `chrome://extensions` / `brave://extensions`, hard-refresh Instagram (`Ctrl+Shift+R`), and on Brave try lowering Shields for `instagram.com`.
- **Buttons feel swapped or stick doesn't register**: Enable **Show live input (debug)** in the popup or click the top-right controller pill to remap.
- **No rumble over Bluetooth**: Some controllers (especially DualShock 4 / DualSense over Bluetooth) don't expose browser rumble haptics; controls still work normally.

## Contributing
Issues and pull requests are welcome. Please test changes against `https://www.instagram.com/` and keep changes minimal.

## License
[MIT](LICENSE)
