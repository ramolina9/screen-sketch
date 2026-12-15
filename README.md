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
- **Annotate** with arrows, rectangles, highlights, text, free-hand pen and pixelation.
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

## Preferences and editable work

Open **Preferences** with the sliders button or ⌘, to choose the language, theme, default tool, timer, step numbering, pixel size, clipboard behavior, export folder memory and history storage. In **Keyboard shortcuts**, select a binding, press the desired keys and click **Apply**. Global bindings need two or more modifiers and a letter or digit. The shortcuts listed below are the defaults. Quit older copies before launching a new build so they release their global shortcuts.

Use **More → Save editable project** to save a .screensketch file with the source, crop, annotations and undo history. Use **Open project** to resume. **Projects contain the original pixels under redactions.** Share flattened PNG, JPEG or PDF exports instead. For sensitive data, use solid redaction and verify the final image. Automatic clipboard copy includes the unedited capture. The quick area shortcut copies directly without adding a history entry.

In Select mode, right-click a single annotation to duplicate it, change stacking order or delete it. Hold Space and drag to pan a zoomed canvas. Use the star in history to show favorites first and the copy button to copy a flattened image. Favorites share the same retention limits.

## Annotation appearance

Use the palette icon next to the swatches to switch between Pastel, Vivid and Classic. Screen Sketch remembers your last swatch. The contrast icon toggles the white outline for new marks independently for arrows, rectangles, ellipses, highlights, text, pens and numbered steps. Arrows and steps start with the outline enabled.

Select Pixelate to choose a block size directly in the toolbar. Sizes are measured in the original image, independent of the window or zoom. Each block averages its samples. The default is 6 px, and saved size settings are respected. For confidential content use solid redaction, since fine mosaics may leave text readable.

## Scrolling capture

Choose **Scrolling capture** on the welcome screen or under the capture arrow. Mark the content on your main display, excluding static headers and scrollbars. Start, wait for the first counter tick, then scroll downward slowly, keeping at least half of each view in common. Press the global area shortcut to finish or use the menu bar to finish or cancel. No automated scrolling or Accessibility permission is required.

The app samples up to 24 views over about 30 seconds. Limits are 96 MiB of compressed input, 16,384 output rows and 32 million pixels, subject to WebKit canvas limits. If the overlap is unclear, retry with a narrower region or slower scrolling. Inspect seams, particularly in repeated rows, blank areas or moving content.

## Text and tables

Open **Text and tables** (⌘F) to find highlighted matches, drag a region and choose **Read area**, or review the full image. Correct detected cells before copying as tab-separated text for Excel, copying Markdown or saving UTF-8 CSV. Column alignment is estimated from detected text boxes. Corrections apply to that export session. Re-reading or closing the panel clears them. Masked text is excluded. Long images are read in overlapping sections on your Mac.

## Capture history

Open **Capture history** in the top bar to switch between up to 20 recent images. Previews include crops and annotations. Reopening a capture restores editable objects, step numbering, and the undo and redo timeline. Large captures can reduce the number retained. **Keep in history** preserves an editable copy when switching or closing an image. **Discard** removes that capture from history.

By default, history stays in memory until the app quits. To keep it across launches, enable **Keep on this Mac between sessions**. Editable history contains the original image, including areas hidden by redactions and crops. Turning this setting off clears the stored copies and keeps the current session in memory. Removing a capture or clearing history does not delete exported PNG files.

## Timer and image files

Open **Timer** in the top bar, choose 3, 5 or 10 seconds, then choose an area or full screen. Screen Sketch hides the editor and counts down in the macOS menu bar. Press ⌃⇧C during the countdown to cancel. For area captures, select the region when the countdown finishes. Regular captures remain immediate.

Drag one PNG, JPEG, HEIC, HEIF, WebP, TIFF, GIF or BMP file from Finder onto the welcome screen or editor. Screen Sketch opens a still image and leaves the original file unchanged. If the current image has unsaved annotations, choose whether to save, discard or cancel.

## Keyboard shortcuts

Global (work from any app, even with the window hidden):

| Shortcut | Action |
|---|---|
| ⌃⇧C | Capture area |
| ⌃⇧T | Capture text |

In the editor:

| Shortcut | Action |
|---|---|
| ⌘O | Open image |
| ⌘F | Text and tables |
| ⌘D | Duplicate selected annotation |
| ⌘+ / ⌘- / ⌘0 | Zoom in / out / fit |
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
| E | Ellipse |
| H | Highlight |
| T | Text |
| P | Pen |
| N | Number steps |
| X | Pixelate |
| B | Redact |
| C | Crop |

Drag to select a crop, then press **Enter** to apply or **Esc** to cancel. Undo restores the previous bounds and annotations.

Click with **Number steps** to place consecutive markers. Use the reset button to start a new sequence at 1.

**Redact** draws an opaque black rectangle. Overlapping lines are excluded from text copying. The rectangle remains editable until you export the flattened PNG.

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
