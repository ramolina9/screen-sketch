<p align="center">
  <img src="docs/images/hero.png" alt="Screen Sketch: a painter annotating a screenshot on an easel" width="320">
</p>

# Screen Sketch

A small macOS app to capture your screen, annotate it and share it in seconds.

Capture an area or the full screen, add arrows, boxes, highlights, text or pixelation, then copy the result to the clipboard or save it as a PNG. Screen Sketch also reads the text in a capture (on-device, with Apple Vision), so you can select it and copy it like in Preview.

![Editor with annotations](docs/screenshots/editor.png)

## Why I built this

I built Screen Sketch for two reasons. The first was to learn. The second was that I couldn't find a free tool that did what I needed.

I built it with the help of AI. That was the real discovery for me: in AI I found a tool that lets me build my own tools. For a nerd like me, that is priceless.

## Features

- **Capture** a screen area, the full screen, or paste an image from the clipboard.
- **Annotate** with arrows, rectangles, highlights, text, free-hand pen and pixelation (to hide sensitive data).
- **Text from captures**: the text in the image is recognized on your Mac (Apple Vision, nothing leaves your computer). Drag over it to select and copy it, or copy all of it at once — tables keep their columns when pasted into a spreadsheet.
- **Capture text** directly (⌃⇧T): select an area of the screen and its text goes straight to the clipboard.
- **Copy or save**: copy the annotated image (⌘C) or save it as a PNG (⌘S).
- Global shortcuts and a menu bar icon, so captures work even when the window is hidden.
- Light and dark themes.
- Available in English, Spanish and Portuguese (Brazil).

![Selecting recognized text](docs/screenshots/text-selection.png)

## Requirements

- macOS 13 (Ventura) or later.
- Apple Silicon (M1 or later).

## Install

1. Download the latest `.dmg` from the [Releases](https://github.com/ramolina9/screen-sketch/releases) page.
2. Open the DMG and drag **Screen Sketch** to **Applications**.
3. Open the app.

**The app is not notarized by Apple**, so the first time you open it macOS will say it can't verify the developer and won't open it. To open it anyway:

1. Try to open **Screen Sketch** once and close the warning.
2. Go to **System Settings → Privacy & Security**, scroll down to the message about Screen Sketch and click **Open Anyway**, then confirm.

On macOS 14 (Sonoma) and earlier you can also right-click (or Control-click) the app in Applications, choose **Open**, and confirm with **Open**. On macOS 15 and later this shortcut no longer works; use **Open Anyway**.

Alternatively, remove the quarantine flag in Terminal:

```sh
xattr -dr com.apple.quarantine "/Applications/Screen Sketch.app"
```

You only need to do this once.

**Screen Recording permission.** The first time you capture, macOS asks for permission to record the screen. Allow it in **System Settings → Privacy & Security → Screen Recording**, and restart Screen Sketch if macOS asks you to.

## Keyboard shortcuts

Global (work from any app, even with the window hidden):

| Shortcut | Action |
|---|---|
| ⌃⇧C | Capture area |
| ⌃⇧T | Capture text |

In the editor:

| Shortcut | Action |
|---|---|
| ⌘C | Copy (the image, or the selected text) |
| ⌘⇧C | Copy all text |
| ⌘V | Paste image |
| ⌘S | Save as PNG |
| ⌘Z | Undo |
| ⇧⌘Z | Redo |
| ⌫ | Delete the selected annotation |

Tools:

| Key | Tool |
|---|---|
| V | Select |
| A | Arrow |
| R | Rectangle |
| H | Highlight |
| T | Text |
| P | Pen |
| X | Pixelate |

The full list is also in the app: **⋯ → Keyboard shortcuts…**

## Languages

Screen Sketch follows the language of your Mac (English, Spanish or Portuguese; any other language falls back to English). You can choose a different one in **⋯ → Language**.

## About and third-party licenses

**⋯ → About Screen Sketch** (also in the app menu and the menu bar icon) shows the version, the license and the licenses of all the open-source code bundled in the app.

![About Screen Sketch](docs/screenshots/about.png)

## Build from source

Requirements:

- [Node.js](https://nodejs.org/) 22 or later
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- Xcode Command Line Tools: `xcode-select --install`
- [cargo-about](https://github.com/EmbarkStudios/cargo-about), used to generate the third-party licenses on every build:

  ```sh
  cargo install cargo-about --locked --features cli
  ```

Then:

```sh
git clone https://github.com/ramolina9/screen-sketch.git
cd screen-sketch
npm ci
npm run tauri build
```

The app and the DMG are written to `src-tauri/target/release/bundle/`. To build only the DMG for Apple Silicon:

```sh
npm run tauri build -- --target aarch64-apple-darwin --bundles dmg
```

For development, `npm run tauri dev` starts the app with hot reload. Tests: `npm test` (frontend) and `cargo test` in `src-tauri` (Rust).

## License

[MIT](LICENSE) © 2026 Ricardo Molina.

## Disclaimer

This software is provided "as is", without warranty of any kind, express or implied. Use it at your own risk. See [LICENSE](LICENSE) for the full terms.
