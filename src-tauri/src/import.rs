use crate::TempPng;
use base64::Engine;
use std::{path::PathBuf, process::Command};

pub(crate) fn load(path: PathBuf) -> Result<String, String> {
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !path.is_file()
        || !matches!(
            ext.as_str(),
            "png" | "jpg" | "jpeg" | "webp" | "heic" | "heif" | "tif" | "tiff" | "bmp" | "gif"
        )
    {
        return Err("invalid_image".into());
    }

    // Decodificar antes de sustituir el documento. Incluso un .png puede estar dañado.
    let tmp = TempPng::new("screensketch_drop");
    let output = Command::new("sips")
        .args(["-s", "format", "png"])
        .arg(path)
        .arg("--out")
        .arg(tmp.path())
        .output()
        .map_err(|_| "invalid_image")?;
    if !output.status.success() {
        return Err("invalid_image".into());
    }
    let bytes = std::fs::read(tmp.path()).map_err(|_| "invalid_image")?;
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("invalid_image".into());
    }
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

#[tauri::command]
pub async fn import_image(path: PathBuf) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || load(path))
        .await
        .map_err(|_| "invalid_image")?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_real_files_without_changing_the_source() {
        let src = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/ocr-muestra.png");
        let original = std::fs::read(&src).unwrap();
        let jpg = TempPng(TempPng::new("sketch prueba").path().with_extension("JPG"));
        assert!(Command::new("sips")
            .args(["-s", "format", "jpeg"])
            .arg(&src)
            .arg("--out")
            .arg(jpg.path())
            .output()
            .unwrap()
            .status
            .success());
        for path in [src.clone(), jpg.path().to_owned()] {
            assert!(load(path).unwrap().starts_with("iVBORw0KGgo"));
        }
        assert_eq!(std::fs::read(src).unwrap(), original);
    }

    #[test]
    fn rejects_directories_and_corrupted_images() {
        let tmp = TempPng::new("broken");
        std::fs::write(tmp.path(), b"not a png").unwrap();
        assert!(load(tmp.path().to_owned()).is_err());
        assert!(load(std::env::temp_dir()).is_err());
    }
}
