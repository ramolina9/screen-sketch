//! Lectura directa del portapapeles de macOS, sin conversiones de AppleScript.
use base64::{engine::general_purpose::STANDARD, Engine};
use objc2::rc::autoreleasepool;
use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSPasteboard};
use objc2_foundation::{NSDictionary, NSString, NSURL};

pub fn paste() -> Result<String, String> {
    autoreleasepool(|_| read(&NSPasteboard::generalPasteboard()))
}

fn read(board: &NSPasteboard) -> Result<String, String> {
    let Some(types) = board.types() else {
        return Err("no_image".into());
    };
    let mut error = "no_image";
    // Finder puede ofrecer el icono en TIFF además del archivo original.
    let file = NSString::from_str("public.file-url");
    if types.containsObject(&file) {
        if let Some(path) = board
            .stringForType(&file)
            .and_then(|s| NSURL::URLWithString(&s))
            .filter(|url| {
                url.isFileURL()
                    && url
                        .host()
                        .is_none_or(|h| matches!(h.to_string().as_str(), "" | "localhost"))
            })
            .and_then(|url| url.filePathURL())
            .and_then(|url| url.path())
        {
            if let Ok(image) = crate::import::load(path.to_string().into()) {
                return Ok(image);
            }
        }
    }

    for kind in [
        "public.png",
        "public.jpeg",
        "public.tiff",
        "public.heic",
        "public.heif",
        "org.webmproject.webp",
        "com.compuserve.gif",
        "com.microsoft.bmp",
    ] {
        let key = NSString::from_str(kind);
        if !types.containsObject(&key) {
            continue;
        }
        error = "clipboard_failed";
        let Some(data) = board.dataForType(&key) else {
            continue;
        };
        let Some(bitmap) = NSBitmapImageRep::imageRepWithData(&data) else {
            continue;
        };
        if kind == "public.png" {
            let bytes = data.to_vec();
            if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
                return Ok(STANDARD.encode(bytes));
            }
        }
        // Safety: el diccionario vacío no contiene propiedades de tipo incorrecto.
        let png = unsafe {
            bitmap.representationUsingType_properties(
                NSBitmapImageFileType::PNG,
                &NSDictionary::new(),
            )
        };
        if let Some(png) = png {
            return Ok(STANDARD.encode(png.to_vec()));
        }
    }
    Err(error.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use objc2_foundation::NSData;

    const PNG: &[u8] = include_bytes!("../tests/fixtures/ocr-muestra.png");

    #[test]
    fn paste_png_preserves_original_bytes() {
        let board = NSPasteboard::pasteboardWithUniqueName();
        assert!(board.setData_forType(
            Some(&NSData::with_bytes(PNG)),
            &NSString::from_str("public.png")
        ));
        assert_eq!(read(&board).unwrap(), STANDARD.encode(PNG));
        board.clearContents();
    }

    #[test]
    fn paste_jpeg_and_tiff_convert_to_png() {
        let bitmap = NSBitmapImageRep::imageRepWithData(&NSData::with_bytes(PNG)).unwrap();
        for (kind, format) in [
            ("public.jpeg", NSBitmapImageFileType::JPEG),
            ("public.tiff", NSBitmapImageFileType::TIFF),
        ] {
            let board = NSPasteboard::pasteboardWithUniqueName();
            // Safety: no se pasan propiedades de codificación.
            let data =
                unsafe { bitmap.representationUsingType_properties(format, &NSDictionary::new()) }
                    .unwrap();
            assert!(board.setData_forType(Some(&data), &NSString::from_str(kind)));
            assert!(read(&board).unwrap().starts_with("iVBORw0KGgo"));
            board.clearContents();
        }
    }

    #[test]
    fn paste_finder_file_url() {
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/tests/fixtures/ocr-muestra.png"
        );
        let url = NSURL::fileURLWithPath(&NSString::from_str(path));
        let board = NSPasteboard::pasteboardWithUniqueName();
        assert!(board.setString_forType(
            &url.absoluteString().unwrap(),
            &NSString::from_str("public.file-url")
        ));
        assert!(read(&board).unwrap().starts_with("iVBORw0KGgo"));
        board.clearContents();
    }

    #[test]
    fn distinguish_text_from_unreadable_image() {
        let board = NSPasteboard::pasteboardWithUniqueName();
        assert!(board.setString_forType(
            &NSString::from_str("texto"),
            &NSString::from_str("public.utf8-plain-text")
        ));
        assert_eq!(read(&board).unwrap_err(), "no_image");
        assert!(board.setData_forType(
            Some(&NSData::with_bytes(b"broken")),
            &NSString::from_str("public.png")
        ));
        assert_eq!(read(&board).unwrap_err(), "clipboard_failed");
        board.clearContents();
    }
}
