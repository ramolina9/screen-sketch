use super::*;
use std::time::{Duration, Instant};

static ACTIVE: AtomicBool = AtomicBool::new(false);
static CANCELLED: AtomicBool = AtomicBool::new(false);

pub fn active() -> bool {
    ACTIVE.load(Ordering::Acquire)
}

pub fn finish(cancel: bool) -> bool {
    if cancel {
        CANCELLED.store(true, Ordering::Release);
    }
    ACTIVE.swap(false, Ordering::AcqRel)
}

// screencapture -R uses logical points measured from the top left. Round
// endpoints separately so a selection at the edge stays on the main display.
fn capture_region(region: [f64; 4], width: u32, height: u32, scale: f64) -> Result<String, String> {
    let [x, y, w, h] = region;
    if !region.iter().all(|v| v.is_finite())
        || x < 0.0
        || y < 0.0
        || w < 0.02
        || h < 0.05
        || x + w > 1.00001
        || y + h > 1.00001
        || !scale.is_finite()
        || scale <= 0.0
    {
        return Err("capture_failed".into());
    }
    let point = |v: f64, dim: u32| (v.min(1.0) * dim as f64 / scale).round() as u32;
    let left = point(x, width);
    let top = point(y, height);
    let w = point(x + w, width) - left;
    let h = point(y + h, height) - top;
    if w == 0 || h == 0 {
        return Err("capture_failed".into());
    }
    Ok(format!("-R{left},{top},{w},{h}"))
}

fn frames(app: &tauri::AppHandle, region: [f64; 4]) -> Result<Vec<String>, String> {
    let monitor = app
        .primary_monitor()
        .map_err(|_| "capture_failed")?
        .ok_or("capture_failed")?;
    let size = monitor.size();
    let flag = capture_region(region, size.width, size.height, monitor.scale_factor())?;
    let tray = app.tray_by_id(TRAY_ID).ok_or("capture_failed")?;
    let mut result = Vec::new();
    let mut total = 0;
    let start = Instant::now();
    std::thread::sleep(Duration::from_millis(350));
    loop {
        let done = !ACTIVE.load(Ordering::Acquire);
        if CANCELLED.load(Ordering::Acquire) {
            return Err("capture_cancelled".into());
        }
        if done {
            std::thread::sleep(Duration::from_millis(250));
        }
        let tmp = TempPng::new("sketch_scroll");
        let status = std::process::Command::new("screencapture")
            .args(["-x", &flag])
            .arg(tmp.path())
            .status()
            .map_err(|_| "capture_failed")?;
        if !status.success() {
            return Err("capture_failed".into());
        }
        let data = std::fs::read(tmp.path()).map_err(|_| "capture_failed")?;
        total += data.len();
        if total > 96 * 1024 * 1024 {
            return Err("capture_failed".into());
        }
        result.push(base64::engine::general_purpose::STANDARD.encode(data));
        if done || result.len() >= 24 || start.elapsed().as_secs() >= 30 {
            break;
        }
        let _ = tray.set_title(Some(format!(" ↓ {}/24", result.len())));
        std::thread::sleep(Duration::from_millis(750));
    }
    if CANCELLED.load(Ordering::Acquire) {
        return Err("capture_cancelled".into());
    }
    Ok(result)
}

#[tauri::command]
pub async fn capture_scroll(
    app: tauri::AppHandle,
    region: [f64; 4],
) -> Result<Vec<String>, String> {
    let _guard = InFlight::try_acquire(&CAPTURING).ok_or("capture_cancelled")?;
    let window = app.get_webview_window("main").ok_or("window_not_found")?;
    let tray = app.tray_by_id(TRAY_ID).ok_or("capture_failed")?;
    let locale = initial_locale(&app);
    let normal = build_tray_menu(&app, locale).map_err(|_| "capture_failed")?;
    let (finish, cancel) = match locale.code() {
        "es" | "pt" => ("Finalizar", "Cancelar"),
        _ => ("Finish", "Cancel"),
    };
    let menu = MenuBuilder::new(&app)
        .item(
            &MenuItemBuilder::with_id("scroll_done", shortcuts::hint(finish, 0))
                .build(&app)
                .map_err(|_| "capture_failed")?,
        )
        .item(
            &MenuItemBuilder::with_id("scroll_cancel", cancel)
                .build(&app)
                .map_err(|_| "capture_failed")?,
        )
        .build()
        .map_err(|_| "capture_failed")?;
    tray.set_menu(Some(menu)).map_err(|_| "capture_failed")?;
    CANCELLED.store(false, Ordering::Release);
    ACTIVE.store(true, Ordering::Release);
    let result = if window.hide().is_ok() {
        let handle = app.clone();
        tauri::async_runtime::spawn_blocking(move || frames(&handle, region))
            .await
            .unwrap_or_else(|_| Err("capture_failed".into()))
    } else {
        Err("capture_failed".into())
    };
    ACTIVE.store(false, Ordering::Release);
    let _ = tray.set_title(None::<&str>);
    let _ = tray.set_menu(Some(normal));
    show_window(&app);
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn main_monitor_points() {
        let area = [0.25, 0.25, 0.5, 0.5];
        assert_eq!(
            capture_region(area, 3840, 2160, 2.0).unwrap(),
            "-R480,270,960,540"
        );
        assert_eq!(
            capture_region(area, 1920, 1080, 1.0).unwrap(),
            "-R480,270,960,540"
        );
        assert_eq!(
            capture_region([0.125, 0.0, 0.875, 1.0], 3000, 2000, 2.0).unwrap(),
            "-R188,0,1312,1000"
        );
        for area in [
            [0.0, 0.0, 0.0, 1.0],
            [0.9, 0.0, 0.2, 1.0],
            [f64::NAN, 0.0, 1.0, 1.0],
        ] {
            assert!(capture_region(area, 3840, 2160, 2.0).is_err());
        }
    }
    #[test]
    fn finish_consumed_once_and_cancel_is_distinct() {
        ACTIVE.store(true, Ordering::Release);
        assert!(finish(false));
        assert!(!finish(false));
        assert!(!CANCELLED.load(Ordering::Acquire));
        ACTIVE.store(true, Ordering::Release);
        assert!(finish(true));
        assert!(!active());
        assert!(CANCELLED.swap(false, Ordering::AcqRel));
    }
}
