//! OCR: tipos, orden de lectura del texto reconocido y reglas de «Capturar texto».

use serde::Serialize;

/// Línea de texto reconocida. Coordenadas normalizadas 0–1, origen arriba a la izquierda.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct TextLine {
    pub text: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// Une las líneas en texto según el orden de lectura: filas de arriba a abajo,
/// dentro de la fila de izquierda a derecha (separadas por `\t`), filas por `\n`.
/// Dos líneas son de la misma fila si su solape vertical supera el 50% de la altura de la menor.
pub fn reading_order(lines: &[TextLine]) -> String {
    let mut sorted: Vec<&TextLine> = lines.iter().collect();
    sorted.sort_by(|a, b| a.y.total_cmp(&b.y));

    // Cada fila lleva sus líneas y el rango vertical abierto [top, bottom].
    let mut rows: Vec<(Vec<&TextLine>, f64, f64)> = Vec::new();
    for line in sorted {
        let (top, bottom) = (line.y, line.y + line.height);
        if let Some((members, row_top, row_bottom)) = rows.last_mut() {
            let overlap = bottom.min(*row_bottom) - top.max(*row_top);
            let min_height = line.height.min(*row_bottom - *row_top);
            if overlap > 0.5 * min_height {
                members.push(line);
                *row_top = row_top.min(top);
                *row_bottom = row_bottom.max(bottom);
                continue;
            }
        }
        rows.push((vec![line], top, bottom));
    }

    rows.into_iter()
        .map(|(mut members, _, _)| {
            members.sort_by(|a, b| a.x.total_cmp(&b.x));
            members.iter().map(|l| l.text.as_str()).collect::<Vec<_>>().join("\t")
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// Resultado de «Capturar texto». Se emite al frontend como `{"status":"copied","lines":N}`,
/// `{"status":"empty"}`, `{"status":"failed"}` o `{"status":"cancelled"}`.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum TextCaptureOutcome {
    Copied { lines: usize },
    Empty,
    Failed,
    Cancelled,
}

/// Cómo avisarle al usuario el resultado de «Capturar texto».
#[derive(Debug, PartialEq)]
pub enum Feedback {
    None,
    /// Evento `"text-captured"` a la ventana (que está visible).
    Toast,
    /// Sonido del sistema (`/System/Library/Sounds/{nombre}.aiff`), con la ventana oculta.
    Sound(&'static str),
}

pub fn outcome_feedback(outcome: &TextCaptureOutcome, window_was_hidden: bool) -> Feedback {
    match (outcome, window_was_hidden) {
        (TextCaptureOutcome::Cancelled, _) => Feedback::None,
        (TextCaptureOutcome::Copied { .. }, true) => Feedback::Sound("Tink"),
        (TextCaptureOutcome::Empty | TextCaptureOutcome::Failed, true) => Feedback::Sound("Basso"),
        (_, false) => Feedback::Toast,
    }
}

/// Cantidad de filas con contenido (no vacías ni solo espacios).
pub fn lines_count(text: &str) -> usize {
    text.lines().filter(|row| !row.trim().is_empty()).count()
}

/// Recorta una caja normalizada a [0,1]: `x`,`y` a [0,1] y `width`/`height` a `[0, 1-x]` / `[0, 1-y]`.
/// Vision puede devolver cajas un poco fuera de rango para texto pegado al borde.
fn clamp_box(x: f64, y: f64, width: f64, height: f64) -> (f64, f64, f64, f64) {
    let x = x.clamp(0.0, 1.0);
    let y = y.clamp(0.0, 1.0);
    (x, y, width.clamp(0.0, 1.0 - x), height.clamp(0.0, 1.0 - y))
}

/// Reconoce las líneas de texto de un PNG con Vision (bloqueante: no llamar en el hilo principal).
/// Ajustes: nivel `accurate`, corrección de idioma y detección automática de idioma.
#[cfg(target_os = "macos")]
pub fn recognize_lines(png: &[u8]) -> Result<Vec<TextLine>, String> {
    use objc2::AllocAnyThread;
    use objc2_foundation::{NSArray, NSData, NSDictionary};
    use objc2_vision::{
        VNImageRequestHandler, VNRecognizeTextRequest, VNRequest, VNRequestTextRecognitionLevel,
    };

    objc2::rc::autoreleasepool(|_| {
        let handler = VNImageRequestHandler::initWithData_options(
            VNImageRequestHandler::alloc(),
            &NSData::with_bytes(png),
            &NSDictionary::new(),
        );
        let request = VNRecognizeTextRequest::new();
        request.setRecognitionLevel(VNRequestTextRecognitionLevel::Accurate);
        request.setUsesLanguageCorrection(true);
        request.setAutomaticallyDetectsLanguage(true);

        handler
            .performRequests_error(&NSArray::from_slice(&[&*request as &VNRequest]))
            .map_err(|e| format!("Vision error: {}", e.localizedDescription()))?;

        let Some(results) = request.results() else {
            return Ok(Vec::new());
        };
        let lines = results
            .iter()
            .filter_map(|obs| {
                let best = obs.topCandidates(1).firstObject()?;
                // SAFETY: boundingBox es un getter sin efectos; Vision lo da normalizado
                // con origen abajo a la izquierda, por eso se invierte la y.
                let r = unsafe { obs.boundingBox() };
                let (x, y, width, height) = clamp_box(
                    r.origin.x,
                    1.0 - r.origin.y - r.size.height,
                    r.size.width,
                    r.size.height,
                );
                Some(TextLine {
                    text: best.string().to_string(),
                    x,
                    y,
                    width,
                    height,
                })
            })
            .collect();
        Ok(lines)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn l(text: &str, x: f64, y: f64, width: f64, height: f64) -> TextLine {
        TextLine { text: text.into(), x, y, width, height }
    }

    #[test]
    fn misma_fila_se_une_con_tab() {
        let v = [l("Fecha", 0.1, 0.10, 0.1, 0.03), l("Importe", 0.6, 0.105, 0.1, 0.03)];
        assert_eq!(reading_order(&v), "Fecha\tImporte");
    }

    #[test]
    fn filas_de_arriba_a_abajo() {
        let v = [l("b", 0.1, 0.5, 0.1, 0.03), l("a", 0.1, 0.1, 0.1, 0.03)];
        assert_eq!(reading_order(&v), "a\nb");
    }

    #[test]
    fn izquierda_a_derecha_dentro_de_la_fila() {
        let v = [l("Importe", 0.6, 0.105, 0.1, 0.03), l("Fecha", 0.1, 0.10, 0.1, 0.03)];
        assert_eq!(reading_order(&v), "Fecha\tImporte");
    }

    #[test]
    fn solape_menor_al_50_es_otra_fila() {
        let v = [l("a", 0.1, 0.10, 0.1, 0.04), l("b", 0.5, 0.13, 0.1, 0.04)];
        assert_eq!(reading_order(&v), "a\nb");
    }

    #[test]
    fn tabla_dos_columnas() {
        let v = [
            l("$ 1.240.500", 0.6, 0.31, 0.2, 0.03),
            l("12/11", 0.1, 0.10, 0.1, 0.03),
            l("14/11", 0.1, 0.30, 0.1, 0.03),
            l("$ 184.000", 0.6, 0.11, 0.2, 0.03),
        ];
        assert_eq!(reading_order(&v), "12/11\t$ 184.000\n14/11\t$ 1.240.500");
    }

    #[test]
    fn vacio() {
        assert_eq!(reading_order(&[]), "");
    }

    #[test]
    fn utf8() {
        let v = [l("Capacitación año", 0.1, 0.1, 0.3, 0.03)];
        assert_eq!(reading_order(&v), "Capacitación año");
    }
}

#[cfg(test)]
mod capture_text_tests {
    use super::*;

    #[test]
    fn cancelado_no_da_feedback() {
        assert_eq!(outcome_feedback(&TextCaptureOutcome::Cancelled, true), Feedback::None);
        assert_eq!(outcome_feedback(&TextCaptureOutcome::Cancelled, false), Feedback::None);
    }

    #[test]
    fn copiado_con_ventana_oculta_suena_tink() {
        let o = TextCaptureOutcome::Copied { lines: 3 };
        assert_eq!(outcome_feedback(&o, true), Feedback::Sound("Tink"));
    }

    #[test]
    fn vacio_con_ventana_oculta_suena_basso() {
        assert_eq!(outcome_feedback(&TextCaptureOutcome::Empty, true), Feedback::Sound("Basso"));
    }

    #[test]
    fn fallo_con_ventana_oculta_suena_basso() {
        assert_eq!(outcome_feedback(&TextCaptureOutcome::Failed, true), Feedback::Sound("Basso"));
    }

    #[test]
    fn copiado_con_ventana_visible_da_toast() {
        let o = TextCaptureOutcome::Copied { lines: 1 };
        assert_eq!(outcome_feedback(&o, false), Feedback::Toast);
    }

    #[test]
    fn vacio_o_fallo_con_ventana_visible_da_toast() {
        assert_eq!(outcome_feedback(&TextCaptureOutcome::Empty, false), Feedback::Toast);
        assert_eq!(outcome_feedback(&TextCaptureOutcome::Failed, false), Feedback::Toast);
    }

    #[test]
    fn forma_serde_del_resultado() {
        let json = |o: &TextCaptureOutcome| serde_json::to_string(o).unwrap();
        assert_eq!(json(&TextCaptureOutcome::Copied { lines: 2 }), r#"{"status":"copied","lines":2}"#);
        assert_eq!(json(&TextCaptureOutcome::Empty), r#"{"status":"empty"}"#);
        assert_eq!(json(&TextCaptureOutcome::Failed), r#"{"status":"failed"}"#);
        assert_eq!(json(&TextCaptureOutcome::Cancelled), r#"{"status":"cancelled"}"#);
    }

    #[test]
    fn cuenta_filas_no_vacias() {
        assert_eq!(lines_count(""), 0);
        assert_eq!(lines_count("a"), 1);
        assert_eq!(lines_count("a\tb\nc"), 2);
        assert_eq!(lines_count("a\n\n  \nb\n"), 2);
    }

    #[test]
    fn caja_dentro_de_rango_no_cambia() {
        assert_eq!(clamp_box(0.1, 0.2, 0.3, 0.4), (0.1, 0.2, 0.3, 0.4));
    }

    #[test]
    fn caja_fuera_por_arriba_izquierda_se_recorta() {
        assert_eq!(clamp_box(-0.02, -0.01, 0.5, 0.1), (0.0, 0.0, 0.5, 0.1));
    }

    #[test]
    fn caja_que_se_pasa_por_abajo_derecha_se_recorta() {
        let (x, y, w, h) = clamp_box(0.8, 0.95, 0.3, 0.1);
        assert_eq!((x, y), (0.8, 0.95));
        assert!((w - 0.2).abs() < 1e-12 && (h - 0.05).abs() < 1e-12, "{w} {h}");
    }

    #[test]
    fn caja_con_origen_mayor_a_uno_queda_en_el_borde_y_sin_tamano() {
        assert_eq!(clamp_box(1.2, 1.1, 0.1, 0.1), (1.0, 1.0, 0.0, 0.0));
        assert_eq!(clamp_box(0.5, 0.5, -0.1, -0.1), (0.5, 0.5, 0.0, 0.0));
    }
}

#[cfg(all(test, target_os = "macos"))]
mod vision_tests {
    use super::*;

    fn fixture() -> Vec<u8> {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/ocr-muestra.png");
        std::fs::read(path).expect("no se pudo leer el fixture")
    }

    #[test]
    fn reconoce_fixture() {
        let lines = recognize_lines(&fixture()).expect("Vision falló");
        let text = reading_order(&lines);

        assert!(text.contains("Capacitación del año"), "texto: {text:?}");
        assert!(
            text.lines().any(|row| row.starts_with("12/11\t") && row.ends_with("184.000")),
            "texto: {text:?}"
        );
        for l in &lines {
            assert!(l.x >= 0.0 && l.y >= 0.0, "caja fuera de rango: {l:?}");
            assert!(l.x + l.width <= 1.0 && l.y + l.height <= 1.0, "caja fuera de rango: {l:?}");
        }
        let facturas = lines
            .iter()
            .find(|l| l.text.starts_with("Facturas"))
            .expect("falta la línea «Facturas…»");
        assert!(lines.iter().all(|l| facturas.y <= l.y), "«Facturas…» no es la de más arriba: {lines:?}");
    }

    #[test]
    fn png_invalido_da_error() {
        assert!(recognize_lines(b"nope").is_err());
    }
}
