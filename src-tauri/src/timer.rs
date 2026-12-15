use crate::{i18n, initial_locale, TRAY_ID};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use tauri::menu::{MenuBuilder, MenuItemBuilder};

// CAPTURING mantiene la exclusión hasta restaurar la ventana, incluso al cancelar.
static COUNTING: AtomicBool = AtomicBool::new(false);

pub fn cancel() -> bool {
    COUNTING.swap(false, Ordering::AcqRel)
}

pub fn valid(seconds: u8) -> bool {
    matches!(seconds, 3 | 5 | 10)
}

fn countdown(seconds: u8, active: &AtomicBool, mut tick: impl FnMut(u8)) -> bool {
    let end = Instant::now() + Duration::from_secs(seconds.into());
    let mut last = 0;
    while active.load(Ordering::Acquire) {
        let remaining = end.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            return active.swap(false, Ordering::AcqRel);
        }
        let current = remaining.as_secs_f64().ceil() as u8;
        if current != last {
            tick(current);
            last = current;
        }
        std::thread::sleep(remaining.min(Duration::from_millis(50)));
    }
    false
}

/// Se ejecuta en el hilo de trabajo, con la ventana oculta.
pub fn wait(app: &tauri::AppHandle, seconds: u8) -> Result<(), String> {
    let tray = app.tray_by_id(TRAY_ID).ok_or("capture_failed")?;
    let locale = initial_locale(app);
    let menu = MenuBuilder::new(app)
        .item(
            &MenuItemBuilder::with_id(
                "cancel_timer",
                crate::shortcuts::hint(i18n::tray_texts(locale).cancel_timer, 0),
            )
            .build(app)
            .map_err(|_| "capture_failed")?,
        )
        .build()
        .map_err(|_| "capture_failed")?;
    let normal = crate::build_tray_menu(app, locale).map_err(|_| "capture_failed")?;
    tray.set_menu(Some(menu)).map_err(|_| "capture_failed")?;
    COUNTING.store(true, Ordering::Release);
    let finished = countdown(seconds, &COUNTING, |n| {
        let _ = tray.set_title(Some(format!(" {n} s")));
    });
    let _ = tray.set_title(None::<&str>);
    let _ = tray.set_menu(Some(normal));
    if finished {
        Ok(())
    } else {
        Err("capture_cancelled".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn delays_match_the_menu() {
        for n in 0..=255 {
            assert_eq!(valid(n), [3, 5, 10].contains(&n));
        }
    }

    #[test]
    fn cancellation_stops_the_next_tick() {
        let active = AtomicBool::new(true);
        let mut ticks = vec![];
        assert!(!countdown(10, &active, |n| {
            ticks.push(n);
            active.store(false, Ordering::Release);
        }));
        assert_eq!(ticks, [10]);
    }

    #[test]
    fn expiry_consumes_the_timer_once() {
        let active = AtomicBool::new(true);
        assert!(countdown(0, &active, |_| unreachable!()));
        assert!(!countdown(0, &active, |_| unreachable!()));
    }
}
