// Prevents additional console window on Windows in release — DO NOT REMOVE
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod i18n;
mod import;
mod ocr;
mod scroll;
mod shortcuts;
mod timer;

use base64::Engine;
use i18n::Locale;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{
    menu::{Menu, MenuBuilder, MenuEvent, MenuItemBuilder, SubmenuBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

// ---------------------------------------------------------------------------
// macOS Dock visibility helper
// ---------------------------------------------------------------------------
// Toggles between NSApplicationActivationPolicyRegular (visible in Dock)
// and NSApplicationActivationPolicyAccessory (hidden from Dock).
// MUST be called from the main thread.

#[cfg(target_os = "macos")]
fn set_dock_visible(visible: bool) {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSApplication, NSApplicationActivationPolicy};

    // Safety: this function is only called from contexts guaranteed to be
    // on the main thread (window event handler, tray event handler, setup).
    let mtm = unsafe { MainThreadMarker::new_unchecked() };
    let app = NSApplication::sharedApplication(mtm);
    let policy = if visible {
        NSApplicationActivationPolicy::Regular
    } else {
        NSApplicationActivationPolicy::Accessory
    };
    let _ = app.setActivationPolicy(policy);
}

// ---------------------------------------------------------------------------
// Errores: códigos estables para el frontend, detalle técnico al log
// ---------------------------------------------------------------------------

/// Escribe el detalle técnico (en inglés) en el log y devuelve el código estable que
/// traduce el frontend: `capture_cancelled`, `no_image`, `capture_failed`,
/// `capture_not_created`, `invalid_image`, `write_failed`, `clipboard_failed`,
/// `ocr_failed` o `window_not_found`.
fn error_code(code: &'static str, detail: impl std::fmt::Display) -> String {
    eprintln!("{code}: {detail}");
    code.to_string()
}

// ---------------------------------------------------------------------------
// Screenshot commands
// ---------------------------------------------------------------------------

#[tauri::command]
async fn capture_fullscreen(app: tauri::AppHandle) -> Result<String, String> {
    capture_image(app, false, 0, false, false).await
}

#[tauri::command]
async fn capture_area(app: tauri::AppHandle) -> Result<String, String> {
    capture_image(app, true, 0, false, false).await
}

#[tauri::command]
async fn capture_timed(
    app: tauri::AppHandle,
    interactive: bool,
    seconds: u8,
) -> Result<String, String> {
    if !timer::valid(seconds) {
        return Err("capture_failed".into());
    }
    capture_image(app, interactive, seconds, false, false).await
}

#[tauri::command]
async fn capture_window(app: tauri::AppHandle) -> Result<String, String> {
    capture_image(app, true, 0, true, false).await
}
#[tauri::command]
async fn quick_copy(app: tauri::AppHandle) -> Result<(), String> {
    let data = capture_image(app, true, 0, false, true).await?;
    copy_to_clipboard(data).await
}

async fn capture_image(
    app: tauri::AppHandle,
    interactive: bool,
    seconds: u8,
    window_only: bool,
    quick: bool,
) -> Result<String, String> {
    let _guard = InFlight::try_acquire(&CAPTURING).ok_or("capture_cancelled")?;
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| error_code("window_not_found", "main window not found"))?;
    let stay_hidden =
        quick && (!window.is_visible().unwrap_or(false) || window.is_minimized().unwrap_or(false));
    window
        .hide()
        .map_err(|e| error_code("capture_failed", format!("could not hide the window: {e}")))?;

    let handle = app.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        if seconds > 0 {
            timer::wait(&handle, seconds)?;
        }
        let tmp = TempPng::new("screensketch_cap");
        std::thread::sleep(std::time::Duration::from_millis(250));
        // -m evita que macOS escriba PNG adicionales en equipos con varios monitores.
        let output = std::process::Command::new("screencapture")
            .arg(if window_only {
                "-iW"
            } else if interactive {
                "-i"
            } else {
                "-xm"
            })
            .arg(tmp.path())
            .output()
            .map_err(|e| error_code("capture_failed", e))?;
        if interactive && !tmp.path().exists() {
            return Err("capture_cancelled".into());
        }
        if !output.status.success() {
            return Err(error_code(
                "capture_failed",
                String::from_utf8_lossy(&output.stderr),
            ));
        }
        let bytes = std::fs::read(tmp.path()).map_err(|e| error_code("capture_not_created", e))?;
        Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
    })
    .await;

    if stay_hidden {
        return result.map_err(|e| error_code("capture_failed", e))?;
    }
    // Restaurar también si se cancela, falla el proceso o termina la tarea con error.
    #[cfg(target_os = "macos")]
    if let Err(e) = app.run_on_main_thread(|| set_dock_visible(true)) {
        eprintln!("Could not restore Dock: {e}");
    }
    window
        .show()
        .and_then(|()| window.set_focus())
        .map_err(|e| {
            error_code(
                "capture_failed",
                format!("could not restore the window: {e}"),
            )
        })?;
    result.map_err(|e| error_code("capture_failed", e))?
}

// ---------------------------------------------------------------------------
// Capturar texto: área → OCR → portapapeles
// ---------------------------------------------------------------------------

/// Exclusión compartida por todos los modos de captura.
static CAPTURING: AtomicBool = AtomicBool::new(false);

/// Marca tomada de una bandera de «en curso». Se suelta al salir del alcance (Drop),
/// también si la tarea termina con pánico.
struct InFlight(&'static AtomicBool);

impl InFlight {
    /// Toma la bandera si estaba libre; si ya estaba tomada devuelve `None`.
    fn try_acquire(flag: &'static AtomicBool) -> Option<Self> {
        flag.compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .ok()
            .map(|_| Self(flag))
    }
}

impl Drop for InFlight {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Release);
    }
}

/// PNG temporal con nombre único por llamada, en el directorio temporal del usuario
/// (`$TMPDIR`). Se borra al salir del alcance (Drop), también con pánico.
struct TempPng(PathBuf);

impl TempPng {
    fn new(prefix: &str) -> Self {
        static SEQ: AtomicU64 = AtomicU64::new(0);
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let seq = SEQ.fetch_add(1, Ordering::Relaxed);
        let name = format!("{prefix}-{}-{nanos}-{seq}.png", std::process::id());
        Self(std::env::temp_dir().join(name))
    }

    fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for TempPng {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// Captura un área, reconoce su texto y lo copia al portapapeles.
/// Deja la ventana como estaba: si estaba oculta (o minimizada) no la muestra ni
/// toca el Dock, y avisa con un sonido; si estaba visible, emite "text-captured".
/// Si ya hay una captura de texto en curso, no hace nada (sin aviso).
#[tauri::command]
async fn capture_text(app: tauri::AppHandle) -> Result<(), String> {
    let Some(_in_flight) = InFlight::try_acquire(&CAPTURING) else {
        return Ok(());
    };

    let window = app
        .get_webview_window("main")
        .ok_or_else(|| error_code("window_not_found", "main window not found"))?;

    let was_hidden =
        !window.is_visible().unwrap_or(false) || window.is_minimized().unwrap_or(false);
    if !was_hidden {
        // Hide window (stays on current Space — no space switch)
        window
            .hide()
            .map_err(|e| error_code("capture_failed", format!("could not hide the window: {e}")))?;
    }

    let outcome = tauri::async_runtime::spawn_blocking(capture_and_copy_text)
        .await
        .unwrap_or_else(|e| {
            eprintln!("Capture text: the task failed: {e}");
            ocr::TextCaptureOutcome::Failed
        });

    if !was_hidden {
        // Restore Dock icon on the main thread, then show the window.
        // Best effort: a failure here must not swallow the feedback below.
        #[cfg(target_os = "macos")]
        if let Err(e) = app.run_on_main_thread(|| set_dock_visible(true)) {
            eprintln!("Capture text: run_on_main_thread failed: {e}");
        }
        if let Err(e) = window.show().and_then(|()| window.set_focus()) {
            eprintln!("Capture text: could not restore the window: {e}");
        }
    }

    match ocr::outcome_feedback(&outcome, was_hidden) {
        ocr::Feedback::None => {}
        ocr::Feedback::Toast => {
            let _ = app.emit("text-captured", outcome);
        }
        ocr::Feedback::Sound(name) => play_system_sound(name),
    }
    Ok(())
}

/// Parte bloqueante de `capture_text`: espera a que la ventana se oculte,
/// `screencapture -i`, OCR y `pbcopy`. El PNG temporal (único por llamada) se borra siempre.
fn capture_and_copy_text() -> ocr::TextCaptureOutcome {
    use ocr::TextCaptureOutcome;

    let tmp = TempPng::new("screensketch_text");
    std::thread::sleep(std::time::Duration::from_millis(250));

    match std::process::Command::new("screencapture")
        .arg("-i")
        .arg(tmp.path())
        .output()
    {
        Err(e) => {
            eprintln!("Capture text: screencapture failed to run: {e}");
            TextCaptureOutcome::Failed
        }
        Ok(_) => match std::fs::read(tmp.path()) {
            // Sin archivo: el usuario canceló con Esc
            Err(_) => TextCaptureOutcome::Cancelled,
            Ok(png) => match ocr::recognize_lines(&png) {
                Err(e) => {
                    eprintln!("Capture text: {e}");
                    TextCaptureOutcome::Failed
                }
                Ok(lines) => {
                    let text = ocr::reading_order(&lines);
                    if text.trim().is_empty() {
                        TextCaptureOutcome::Empty
                    } else {
                        match copy_text_to_clipboard(&text) {
                            Ok(()) => TextCaptureOutcome::Copied {
                                lines: ocr::lines_count(&text),
                            },
                            Err(e) => {
                                eprintln!("Capture text: {e}");
                                TextCaptureOutcome::Failed
                            }
                        }
                    }
                }
            },
        },
    }
}

/// Copia texto al portapapeles con `pbcopy`, pasándolo por stdin (nunca interpolado).
fn copy_text_to_clipboard(text: &str) -> Result<(), String> {
    use std::io::Write;
    use std::process::{Command, Stdio};

    let mut child = Command::new("pbcopy")
        .env("LANG", "en_US.UTF-8")
        .stdin(Stdio::piped())
        .spawn()
        .map_err(|e| format!("pbcopy failed to run: {e}"))?;
    let written = child
        .stdin
        .take()
        .ok_or_else(|| "pbcopy has no stdin".to_string())
        .and_then(|mut stdin| {
            stdin
                .write_all(text.as_bytes())
                .map_err(|e| format!("could not write to pbcopy: {e}"))
        });
    // stdin ya se cerró (se soltó arriba): pbcopy termina y se puede esperar.
    let status = child
        .wait()
        .map_err(|e| format!("could not wait for pbcopy: {e}"))?;
    written?;
    if !status.success() {
        return Err(format!("pbcopy failed: {status}"));
    }
    Ok(())
}

/// Reproduce `/System/Library/Sounds/{name}.aiff` sin bloquear.
fn play_system_sound(name: &str) {
    match std::process::Command::new("afplay")
        .arg(format!("/System/Library/Sounds/{name}.aiff"))
        .spawn()
    {
        // Se espera en otro hilo solo para no dejar el proceso zombi.
        Ok(mut child) => {
            std::thread::spawn(move || {
                let _ = child.wait();
            });
        }
        Err(e) => eprintln!("Capture text: afplay failed to run: {e}"),
    }
}

// ---------------------------------------------------------------------------
// Clipboard paste
// ---------------------------------------------------------------------------

/// Reads a PNG image from the macOS clipboard and returns it as base64.
/// Returns Err("no_image") if the clipboard contains no image.
#[tauri::command]
async fn paste_from_clipboard() -> Result<String, String> {
    let tmp = TempPng::new("screensketch_paste");
    let tmp_path = tmp.path();

    let script = r#"
on run argv
    try
        set theData to the clipboard as «class PNGf»
        set kind to "ok"
    on error
        try
            set theData to the clipboard as TIFF picture
            set kind to "ok_tiff"
        on error
            return "no_image"
        end try
    end try
    set fileRef to open for access POSIX file (item 1 of argv) with write permission
    try
        set eof of fileRef to 0
        write theData to fileRef
    on error errMsg
        close access fileRef
        error errMsg
    end try
    close access fileRef
    return kind
end run
"#;
    let output = std::process::Command::new("osascript")
        .args(["-e", script])
        .arg(tmp_path)
        .output()
        .map_err(|e| error_code("clipboard_failed", e))?;
    if !output.status.success() {
        return Err(error_code(
            "clipboard_failed",
            String::from_utf8_lossy(&output.stderr),
        ));
    }
    let result = String::from_utf8_lossy(&output.stdout).trim().to_string();

    if result == "no_image" {
        return Err("no_image".into());
    }
    if result == "ok_tiff" {
        let tiff = TempPng(tmp_path.with_extension("tiff"));
        std::fs::rename(tmp_path, tiff.path()).map_err(|e| error_code("clipboard_failed", e))?;
        let conversion = std::process::Command::new("sips")
            .args(["-s", "format", "png"])
            .arg(tiff.path())
            .arg("--out")
            .arg(tmp_path)
            .output()
            .map_err(|e| error_code("clipboard_failed", e))?;
        if !conversion.status.success() {
            return Err(error_code(
                "clipboard_failed",
                String::from_utf8_lossy(&conversion.stderr),
            ));
        }
    }

    let bytes = std::fs::read(tmp_path).map_err(|e| {
        error_code(
            "clipboard_failed",
            format!("could not read the pasted image: {e}"),
        )
    })?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

// ---------------------------------------------------------------------------
// Export commands
// ---------------------------------------------------------------------------

#[tauri::command]
async fn open_project(path: PathBuf) -> Result<String, String> {
    if path.extension().and_then(|v| v.to_str()) != Some("screensketch")
        || !path.is_file()
        || path.metadata().map_err(|_| "invalid_image")?.len() > 128 * 1024 * 1024
    {
        return Err("invalid_image".into());
    }
    std::fs::read_to_string(path).map_err(|_| "invalid_image".into())
}

#[tauri::command]
async fn export_image(path: PathBuf, base64_data: String, format: String) -> Result<(), String> {
    if !matches!(format.as_str(), "pdf" | "jpeg") {
        return Err("invalid_image".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let tmp = TempPng::new("sketch_export");
        let out = TempPng::new("sketch_converted");
        let data = base64::engine::general_purpose::STANDARD
            .decode(base64_data)
            .map_err(|_| "invalid_image")?;
        std::fs::write(tmp.path(), data).map_err(|_| "write_failed")?;
        let result = std::process::Command::new("sips")
            .args(["-s", "format", &format])
            .arg(tmp.path())
            .arg("--out")
            .arg(out.path())
            .output()
            .map_err(|_| "write_failed")?;
        if !result.status.success() {
            return Err("write_failed".into());
        }
        let bytes = std::fs::read(out.path()).map_err(|_| "write_failed")?;
        if !(bytes.starts_with(b"%PDF") || bytes.starts_with(&[255, 216])) {
            return Err("write_failed".into());
        }
        std::fs::write(path, bytes).map_err(|_| "write_failed".to_string())
    })
    .await
    .map_err(|_| "write_failed")?
}

#[tauri::command]
async fn save_image(path: String, base64_data: String) -> Result<(), String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(&base64_data)
        .map_err(|e| error_code("invalid_image", format!("invalid base64: {e}")))?;
    std::fs::write(&path, &bytes)
        .map_err(|e| error_code("write_failed", format!("could not write {path}: {e}")))?;
    Ok(())
}

#[tauri::command]
async fn copy_to_clipboard(base64_data: String) -> Result<(), String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(&base64_data)
        .map_err(|e| error_code("invalid_image", format!("invalid base64: {e}")))?;

    let tmp = TempPng::new("screensketch_annotated");
    let tmp_path = tmp.path();
    std::fs::write(tmp_path, &bytes).map_err(|e| {
        error_code(
            "write_failed",
            format!("could not write the temporary file: {e}"),
        )
    })?;

    let script = r#"
on run argv
    set the clipboard to (read (POSIX file (item 1 of argv)) as «class PNGf»)
end run
"#;
    let output = std::process::Command::new("osascript")
        .args(["-e", script])
        .arg(tmp_path)
        .output()
        .map_err(|e| error_code("clipboard_failed", format!("osascript failed to run: {e}")))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(error_code(
            "clipboard_failed",
            format!("osascript failed: {stderr}"),
        ));
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// OCR command
// ---------------------------------------------------------------------------

#[tauri::command]
async fn recognize_text(base64_png: String) -> Result<Vec<ocr::TextLine>, String> {
    let png = base64::engine::general_purpose::STANDARD
        .decode(&base64_png)
        .map_err(|e| error_code("invalid_image", format!("invalid base64: {e}")))?;
    tauri::async_runtime::spawn_blocking(move || ocr::recognize_lines(&png))
        .await
        .map_err(|e| error_code("ocr_failed", format!("the OCR task failed: {e}")))?
        .map_err(|e| error_code("ocr_failed", e))
}

// ---------------------------------------------------------------------------
// Helper: show window + restore Dock icon (called from main thread contexts)
// ---------------------------------------------------------------------------

fn show_window(app: &tauri::AppHandle) {
    #[cfg(target_os = "macos")]
    set_dock_visible(true);
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.set_focus();
    }
}

// ---------------------------------------------------------------------------
// «Acerca de» y enlaces externos
// ---------------------------------------------------------------------------

/// Única cuenta de GitHub que se puede abrir desde la app.
const ALLOWED_GITHUB_USER: &str = "ramolina9";
const ALLOWED_URL_PREFIX: &str = "https://github.com/ramolina9/";

fn is_allowed_url(url: &str) -> bool {
    // Sin segmentos de punto (ni escapados) ni barras invertidas: el navegador los normaliza
    // y podrían salir de la cuenta permitida.
    let lower = url.to_ascii_lowercase();
    if !url.starts_with(ALLOWED_URL_PREFIX)
        || url
            .chars()
            .any(|c| c.is_whitespace() || c.is_control() || c == '\\')
        || url.contains("..")
        || lower.contains("%2e")
        || lower.contains("%5c")
    {
        return false;
    }
    let Ok(parsed) = tauri::Url::parse(url) else {
        return false;
    };
    parsed.scheme() == "https"
        && parsed.host_str() == Some("github.com")
        && parsed.port().is_none()
        && parsed.username().is_empty()
        && parsed.password().is_none()
        && parsed.path_segments().and_then(|mut s| s.next()) == Some(ALLOWED_GITHUB_USER)
}

/// Abre en el navegador un enlace del repositorio del autor; cualquier otro se rechaza.
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !is_allowed_url(&url) {
        return Err(error_code(
            "url_not_allowed",
            format!("refused to open {url}"),
        ));
    }
    let mut child = std::process::Command::new("/usr/bin/open")
        .arg(&url)
        .spawn()
        .map_err(|e| error_code("open_failed", format!("open failed to run: {e}")))?;
    // Se espera en otro hilo solo para no dejar el proceso zombi.
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

/// Muestra y enfoca la ventana (como «Mostrar») y le pide al frontend abrir el «Acerca de».
fn open_about(app: &tauri::AppHandle) {
    show_window(app);
    let _ = app.emit("open-about", ());
}

// ---------------------------------------------------------------------------
// Idioma: preferencia guardada, menú de la app y bandeja
// ---------------------------------------------------------------------------

const TRAY_ID: &str = "main";

fn locale_file(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join("locale"))
}

/// Idioma guardado por el frontend; si no hay, el del sistema.
fn initial_locale(app: &tauri::AppHandle) -> Locale {
    match locale_file(app).and_then(|path| std::fs::read_to_string(path).ok()) {
        Some(saved) => Locale::from_tag(&saved),
        None => system_locale(),
    }
}

/// Idiomas preferidos del sistema, en orden (`NSLocale.preferredLanguages`).
/// Única fuente de «Sistema»: la usan el menú, la bandeja y (inyectada) el frontend.
#[cfg(target_os = "macos")]
fn system_languages() -> Vec<String> {
    objc2_foundation::NSLocale::preferredLanguages()
        .iter()
        .map(|l| l.to_string())
        .collect()
}

#[cfg(not(target_os = "macos"))]
fn system_languages() -> Vec<String> {
    Vec::new()
}

fn system_locale() -> Locale {
    Locale::from_languages(system_languages())
}

/// Plugin mínimo que inyecta los idiomas del sistema en cada webview antes de
/// que corran los scripts de la página (sin parpadeo al resolver «Sistema»).
fn system_languages_plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri::plugin::Builder::new("system-languages")
        .js_init_script(i18n::system_languages_script(&system_languages()))
        .build()
}

/// Menú de la app de macOS: App, Edición y Ventana, con ítems predefinidos en el idioma activo.
fn build_app_menu(app: &tauri::AppHandle, locale: Locale) -> tauri::Result<Menu<tauri::Wry>> {
    let t = i18n::app_menu_texts(locale);
    let about = MenuItemBuilder::with_id("about", t.about).build(app)?;
    let app_menu = SubmenuBuilder::new(app, "Screen Sketch")
        .item(&about)
        .separator()
        .services_with_text(t.services)
        .separator()
        .hide_with_text(t.hide)
        .hide_others_with_text(t.hide_others)
        .show_all_with_text(t.show_all)
        .separator()
        .quit_with_text(t.quit)
        .build()?;
    let edit_menu = SubmenuBuilder::new(app, t.edit)
        .undo_with_text(t.undo)
        .redo_with_text(t.redo)
        .separator()
        .cut_with_text(t.cut)
        .copy_with_text(t.copy)
        .paste_with_text(t.paste)
        .select_all_with_text(t.select_all)
        .build()?;
    let window_menu = SubmenuBuilder::new(app, t.window)
        .minimize_with_text(t.minimize)
        .maximize_with_text(t.zoom)
        .fullscreen_with_text(t.fullscreen)
        .separator()
        .close_window_with_text(t.close)
        .build()?;
    MenuBuilder::new(app)
        .items(&[&app_menu, &edit_menu, &window_menu])
        .build()
}

/// Menú de la bandeja. Las pistas de atajo son texto: los atajos ya son globales.
fn build_tray_menu(app: &tauri::AppHandle, locale: Locale) -> tauri::Result<Menu<tauri::Wry>> {
    let t = i18n::tray_texts(locale);
    MenuBuilder::new(app)
        .item(&MenuItemBuilder::with_id("show", t.show).build(app)?)
        .item(&MenuItemBuilder::with_id("capture", shortcuts::hint(t.capture_area, 0)).build(app)?)
        .item(
            &MenuItemBuilder::with_id("capture_text", shortcuts::hint(t.capture_text, 1))
                .build(app)?,
        )
        .separator()
        .item(&MenuItemBuilder::with_id("about", t.about).build(app)?)
        .separator()
        .item(&MenuItemBuilder::with_id("quit", t.quit).build(app)?)
        .build()
}

fn apply_locale(app: &tauri::AppHandle, locale: Locale) -> tauri::Result<()> {
    app.set_menu(build_app_menu(app, locale)?)?;
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_menu(Some(build_tray_menu(app, locale)?))?;
    }
    Ok(())
}

/// El frontend informa el idioma activo: se guarda para el próximo arranque y se
/// reconstruyen el menú de la app y el de la bandeja.
#[tauri::command]
fn set_locale(app: tauri::AppHandle, locale: String) -> Result<(), String> {
    let locale = Locale::from_tag(&locale);
    if let Some(path) = locale_file(&app) {
        let saved = path
            .parent()
            .map_or(Ok(()), std::fs::create_dir_all)
            .and_then(|()| std::fs::write(&path, locale.code()));
        if let Err(e) = saved {
            eprintln!("set_locale: could not save {}: {e}", path.display());
        }
    }
    apply_locale(&app, locale)
        .map_err(|e| error_code("menu_failed", format!("could not rebuild the menus: {e}")))
}

/// Ítems de la bandeja y del menú de la app (los eventos de ambos llegan acá).
fn on_menu_event(app: &tauri::AppHandle, event: MenuEvent) {
    match event.id.as_ref() {
        "scroll_done" => {
            scroll::finish(false);
        }
        "scroll_cancel" => {
            scroll::finish(true);
        }
        "cancel_timer" => {
            timer::cancel();
        }
        "show" => {
            // Restore Dock icon before showing the window
            show_window(app);
        }
        "capture" => {
            // Trigger capture without switching spaces —
            // capture_area will restore the Dock after capture
            let _ = app.emit("trigger-capture-area", ());
        }
        "capture_text" => {
            tauri::async_runtime::spawn(capture_text(app.clone()));
        }
        "about" => open_about(app),
        "quit" => {
            app.exit(0);
        }
        _ => {}
    }
}

// ---------------------------------------------------------------------------
// Global shortcuts
// ---------------------------------------------------------------------------

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(system_languages_plugin())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    if shortcuts::recording() {
                        let _ = app.emit("shortcut-conflict", ());
                        return;
                    }
                    // ── FIX: do NOT show/focus the window here.
                    // Showing the window would force macOS to switch to the
                    // app's Space before the capture runs, ruining the screenshot.
                    // capture_area / capture_text hide the window (already on
                    // current space), capture, then restore it.
                    if shortcuts::matches(shortcut, 0) {
                        if scroll::finish(false) || timer::cancel() {
                            return;
                        }
                        let _ = app.emit("trigger-capture-area", ());
                    } else if shortcuts::matches(shortcut, 1) {
                        tauri::async_runtime::spawn(capture_text(app.clone()));
                    }
                })
                .build(),
        )
        .on_menu_event(on_menu_event)
        .setup(|app| {
            // ── Menú de la app y bandeja, en el idioma guardado o el del sistema ─
            let handle = app.handle();
            let locale = initial_locale(handle);
            app.set_menu(build_app_menu(handle, locale)?)?;

            // Glifo monocromo como imagen plantilla: macOS lo pinta en blanco o
            // negro según la barra de menú, como el resto de los íconos.
            let icon = tauri::include_image!("icons/tray-template.png");

            // Los clics del menú de la bandeja los atiende `on_menu_event`.
            TrayIconBuilder::with_id(TRAY_ID)
                .icon(icon)
                .icon_as_template(true)
                .menu(&build_tray_menu(handle, locale)?)
                .tooltip("Screen Sketch")
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        if scroll::active() || timer::cancel() {
                            return;
                        }
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            if win.is_visible().unwrap_or(false) {
                                // Hide window and remove from Dock
                                let _ = win.hide();
                                #[cfg(target_os = "macos")]
                                set_dock_visible(false);
                            } else {
                                // Show window and restore Dock icon
                                show_window(app);
                            }
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        // Window close button → hide to tray + remove from Dock
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
                #[cfg(target_os = "macos")]
                set_dock_visible(false);
            }
        })
        .invoke_handler(tauri::generate_handler![
            shortcuts::set_shortcuts,
            shortcuts::recording_shortcut,
            scroll::capture_scroll,
            capture_window,
            quick_copy,
            open_project,
            export_image,
            capture_fullscreen,
            capture_timed,
            import::import_image,
            capture_area,
            capture_text,
            paste_from_clipboard,
            save_image,
            copy_to_clipboard,
            recognize_text,
            set_locale,
            open_url,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Screen Sketch");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn open_url_solo_acepta_el_github_del_autor() {
        assert!(is_allowed_url("https://github.com/ramolina9/screen-sketch"));
        assert!(!is_allowed_url("https://evil.com"));
        assert!(!is_allowed_url("https://github.com/otro/screen-sketch"));
        assert!(!is_allowed_url("https://github.com/ramolina9.evil.com/x"));
        assert!(!is_allowed_url("http://github.com/ramolina9/screen-sketch"));
        assert!(!is_allowed_url("https://github.com/ramolina9/x --args"));
        assert!(!is_allowed_url("https://github.com/ramolina9/../otro/repo"));
        assert!(!is_allowed_url("https://github.com/ramolina9/%2e%2e/otro"));
        assert!(!is_allowed_url("https://github.com/ramolina9/%2E%2E/otro"));
        assert!(!is_allowed_url("https://github.com/ramolina9/..\\otro"));
        assert!(!is_allowed_url("https://github.com/ramolina9/x/../../otro"));
    }

    #[test]
    fn in_flight_rechaza_una_segunda_captura_hasta_soltar_la_primera() {
        static FLAG: AtomicBool = AtomicBool::new(false);
        let first = InFlight::try_acquire(&FLAG).expect("la primera toma la bandera");
        assert!(InFlight::try_acquire(&FLAG).is_none());
        drop(first);
        assert!(InFlight::try_acquire(&FLAG).is_some());
    }

    #[test]
    fn in_flight_se_suelta_aunque_haya_panico() {
        static FLAG: AtomicBool = AtomicBool::new(false);
        let result = std::panic::catch_unwind(|| {
            let _guard = InFlight::try_acquire(&FLAG).unwrap();
            panic!("falla durante la captura");
        });
        assert!(result.is_err());
        assert!(!FLAG.load(Ordering::Acquire));
    }

    #[test]
    fn temp_png_es_unico_por_llamada_y_vive_en_el_temporal_del_usuario() {
        let a = TempPng::new("screensketch_text");
        let b = TempPng::new("screensketch_text");
        assert_ne!(a.path(), b.path());
        assert!(a.path().starts_with(std::env::temp_dir()));
        assert_eq!(a.path().extension().and_then(|e| e.to_str()), Some("png"));
    }

    #[test]
    fn temp_png_se_borra_al_salir_aunque_haya_panico() {
        let path = std::panic::catch_unwind(|| {
            let tmp = TempPng::new("screensketch_test");
            std::fs::write(tmp.path(), b"png").unwrap();
            assert!(tmp.path().exists());
            let path = tmp.path().to_path_buf();
            std::panic::panic_any(path);
        })
        .unwrap_err()
        .downcast::<PathBuf>()
        .unwrap();
        assert!(!path.exists());

        let tmp = TempPng::new("screensketch_test");
        std::fs::write(tmp.path(), b"png").unwrap();
        let path = tmp.path().to_path_buf();
        drop(tmp);
        assert!(!path.exists());
    }
}
