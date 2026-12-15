use super::*;
use std::sync::Mutex;

static RECORDING: AtomicBool = AtomicBool::new(false);

#[tauri::command]
pub fn recording_shortcut(active: bool) {
    RECORDING.store(active, Ordering::Release);
}

pub fn recording() -> bool {
    RECORDING.load(Ordering::Acquire)
}

static ACTIVE: Mutex<Option<[(Shortcut, String); 2]>> = Mutex::new(None);

fn parse(label: &str) -> Result<Shortcut, String> {
    let mut chars = label.chars();
    let key = chars.next_back().ok_or("shortcut")?;
    let modifiers = chars.as_str();
    if !(key.is_ascii_uppercase() || key.is_ascii_digit())
        || ![
            "⌃⇧",
            "⌃⌥",
            "⌃⌘",
            "⌘⇧",
            "⌃⌥⌘",
            "⌃⌥⇧",
            "⌃⌘⇧",
            "⌃⌥⌘⇧",
            "⌥⌘",
            "⌥⌘⇧",
        ]
        .contains(&modifiers)
    {
        return Err("shortcut".into());
    }
    label
        .replace('⌃', "Ctrl+")
        .replace('⌥', "Alt+")
        .replace('⌘', "Super+")
        .replace('⇧', "Shift+")
        .parse()
        .map_err(|_| "shortcut".into())
}

pub fn matches(key: &Shortcut, index: usize) -> bool {
    ACTIVE
        .lock()
        .unwrap()
        .as_ref()
        .is_some_and(|keys| keys[index].0 == *key)
}

pub fn hint(title: &str, index: usize) -> String {
    let title = title.split("  ").next().unwrap_or(title);
    match ACTIVE.lock().unwrap().as_ref() {
        Some(keys) => format!("{}  {}", title, keys[index].1),
        None => title.to_owned(),
    }
}

// Synchronous Tauri commands run on the main thread. Register all additions
// before releasing any old bindings, including when the actions swap keys.
#[tauri::command]
pub fn set_shortcuts(app: tauri::AppHandle, area: String, text: String) -> Result<(), String> {
    let next = [(parse(&area)?, area), (parse(&text)?, text)];
    if next[0].0 == next[1].0 {
        return Err("shortcut".into());
    }
    let old = ACTIVE.lock().unwrap().clone();
    let manager = app.global_shortcut();
    let mut added: Vec<Shortcut> = vec![];
    for (key, _) in &next {
        if !manager.is_registered(*key) {
            if manager.register(*key).is_err() {
                for k in added {
                    let _ = manager.unregister(k);
                }
                return Err("shortcut".into());
            }
            added.push(*key);
        }
    }
    for (key, _) in old.into_iter().flatten() {
        if !next.iter().any(|x| x.0 == key) {
            let _ = manager.unregister(key);
        }
    }
    *ACTIVE.lock().unwrap() = Some(next);
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        if let Ok(menu) = build_tray_menu(&app, initial_locale(&app)) {
            let _ = tray.set_menu(Some(menu));
        }
    }
    Ok(())
}

#[test]
fn parses_global_keys() {
    assert_eq!(parse("⌃⇧C").unwrap(), "control+shift+C".parse().unwrap());
    assert!(parse("⌘⇧5").is_ok());
    assert!(parse("⌘X").is_err());
    assert!(parse("⇧⇧A").is_err());
}
