//! Idioma del backend: textos de la bandeja y del menú de la app en es/en/pt.

/// Idioma de la interfaz. Mismo criterio que `resolveLocale` del frontend.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Locale {
    Es,
    En,
    Pt,
}

impl Locale {
    /// Idioma de una etiqueta (`es-AR`, `pt_BR`, `en`…) si su prefijo es soportado.
    fn parse(tag: &str) -> Option<Self> {
        let base = tag
            .trim()
            .split(['-', '_'])
            .next()
            .unwrap_or("")
            .to_ascii_lowercase();
        match base.as_str() {
            "es" => Some(Self::Es),
            "en" => Some(Self::En),
            "pt" => Some(Self::Pt),
            _ => None,
        }
    }

    /// Idioma de una etiqueta; si no es es/en/pt, inglés.
    pub fn from_tag(tag: &str) -> Self {
        Self::parse(tag).unwrap_or(Self::En)
    }

    /// El primer idioma soportado de una lista en orden de preferencia; si ninguno, inglés.
    pub fn from_languages<I, S>(languages: I) -> Self
    where
        I: IntoIterator<Item = S>,
        S: AsRef<str>,
    {
        languages
            .into_iter()
            .find_map(|l| Self::parse(l.as_ref()))
            .unwrap_or(Self::En)
    }

    /// Código que se guarda en el archivo de preferencia.
    pub fn code(self) -> &'static str {
        match self {
            Self::Es => "es",
            Self::En => "en",
            Self::Pt => "pt",
        }
    }
}

/// Textos del menú de la bandeja. Los atajos van con símbolos de macOS, iguales en todos los idiomas.
pub struct TrayTexts {
    pub cancel_timer: &'static str,
    pub show: &'static str,
    pub capture_area: &'static str,
    pub capture_text: &'static str,
    pub about: &'static str,
    pub quit: &'static str,
}

pub fn tray_texts(locale: Locale) -> TrayTexts {
    match locale {
        Locale::Es => TrayTexts {
            cancel_timer: "Cancelar temporizador  ⌃⇧C",
            show: "Mostrar Screen Sketch",
            capture_area: "Capturar área  ⌃⇧C",
            capture_text: "Capturar texto  ⌃⇧T",
            about: "Acerca de Screen Sketch",
            quit: "Salir",
        },
        Locale::En => TrayTexts {
            cancel_timer: "Cancel timer  ⌃⇧C",
            show: "Show Screen Sketch",
            capture_area: "Capture area  ⌃⇧C",
            capture_text: "Capture text  ⌃⇧T",
            about: "About Screen Sketch",
            quit: "Quit",
        },
        Locale::Pt => TrayTexts {
            cancel_timer: "Cancelar temporizador  ⌃⇧C",
            show: "Mostrar o Screen Sketch",
            capture_area: "Capturar área  ⌃⇧C",
            capture_text: "Capturar texto  ⌃⇧T",
            about: "Sobre o Screen Sketch",
            quit: "Sair",
        },
    }
}

/// Textos del menú de la app de macOS (App / Edición / Ventana).
pub struct AppMenuTexts {
    pub about: &'static str,
    pub services: &'static str,
    pub hide: &'static str,
    pub hide_others: &'static str,
    pub show_all: &'static str,
    pub quit: &'static str,
    pub edit: &'static str,
    pub undo: &'static str,
    pub redo: &'static str,
    pub cut: &'static str,
    pub copy: &'static str,
    pub paste: &'static str,
    pub select_all: &'static str,
    pub window: &'static str,
    pub minimize: &'static str,
    pub zoom: &'static str,
    pub fullscreen: &'static str,
    pub close: &'static str,
}

pub fn app_menu_texts(locale: Locale) -> AppMenuTexts {
    match locale {
        Locale::Es => AppMenuTexts {
            about: "Acerca de Screen Sketch",
            services: "Servicios",
            hide: "Ocultar Screen Sketch",
            hide_others: "Ocultar otros",
            show_all: "Mostrar todo",
            quit: "Salir de Screen Sketch",
            edit: "Edición",
            undo: "Deshacer",
            redo: "Rehacer",
            cut: "Cortar",
            copy: "Copiar",
            paste: "Pegar",
            select_all: "Seleccionar todo",
            window: "Ventana",
            minimize: "Minimizar",
            zoom: "Zoom",
            fullscreen: "Pantalla completa",
            close: "Cerrar",
        },
        Locale::En => AppMenuTexts {
            about: "About Screen Sketch",
            services: "Services",
            hide: "Hide Screen Sketch",
            hide_others: "Hide Others",
            show_all: "Show All",
            quit: "Quit Screen Sketch",
            edit: "Edit",
            undo: "Undo",
            redo: "Redo",
            cut: "Cut",
            copy: "Copy",
            paste: "Paste",
            select_all: "Select All",
            window: "Window",
            minimize: "Minimize",
            zoom: "Zoom",
            fullscreen: "Enter Full Screen",
            close: "Close",
        },
        Locale::Pt => AppMenuTexts {
            about: "Sobre o Screen Sketch",
            services: "Serviços",
            hide: "Ocultar Screen Sketch",
            hide_others: "Ocultar Outros",
            show_all: "Mostrar Tudo",
            quit: "Encerrar Screen Sketch",
            edit: "Editar",
            undo: "Desfazer",
            redo: "Refazer",
            cut: "Recortar",
            copy: "Copiar",
            paste: "Colar",
            select_all: "Selecionar Tudo",
            window: "Janela",
            minimize: "Minimizar",
            zoom: "Zoom",
            fullscreen: "Tela Cheia",
            close: "Fechar",
        },
    }
}

/// Script que se inyecta en la ventana antes de cargar la página: deja los
/// idiomas preferidos del sistema en `window.__SYSTEM_LANGUAGES__`, así el
/// frontend resuelve «Sistema» con la misma lista que el menú y la bandeja.
/// La lista va como JSON, que escapa comillas, barras y saltos de línea.
pub fn system_languages_script(languages: &[String]) -> String {
    let json = serde_json::to_string(languages).unwrap_or_else(|_| "[]".into());
    format!("window.__SYSTEM_LANGUAGES__ = {json};")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn script_de_idiomas_del_sistema_es_json_seguro() {
        assert_eq!(
            system_languages_script(&["fr-FR".to_string(), "es-AR".to_string()]),
            r#"window.__SYSTEM_LANGUAGES__ = ["fr-FR","es-AR"];"#
        );
        assert_eq!(
            system_languages_script(&[]),
            "window.__SYSTEM_LANGUAGES__ = [];"
        );
        // Comillas, barras y saltos de línea quedan escapados dentro del string.
        let raw = "x\"];alert(1);//\n".to_string();
        let script = system_languages_script(std::slice::from_ref(&raw));
        let json = script
            .strip_prefix("window.__SYSTEM_LANGUAGES__ = ")
            .and_then(|s| s.strip_suffix(';'))
            .unwrap();
        let parsed: Vec<String> = serde_json::from_str(json).unwrap();
        assert_eq!(parsed, vec![raw]);
        assert!(!script.contains('\n'));
    }

    const ALL: [Locale; 3] = [Locale::Es, Locale::En, Locale::Pt];

    #[test]
    fn from_tag_usa_el_prefijo_y_si_no_ingles() {
        assert_eq!(Locale::from_tag("es-AR"), Locale::Es);
        assert_eq!(Locale::from_tag("pt-PT"), Locale::Pt);
        assert_eq!(Locale::from_tag("pt_BR"), Locale::Pt);
        assert_eq!(Locale::from_tag("EN-us"), Locale::En);
        assert_eq!(Locale::from_tag("fr"), Locale::En);
        assert_eq!(Locale::from_tag(""), Locale::En);
    }

    #[test]
    fn from_languages_toma_el_primero_soportado() {
        assert_eq!(Locale::from_languages(["fr-FR", "pt-BR", "es"]), Locale::Pt);
        assert_eq!(Locale::from_languages(["de", "it"]), Locale::En);
        assert_eq!(Locale::from_languages(Vec::<String>::new()), Locale::En);
    }

    #[test]
    fn code_vuelve_a_leerse_igual() {
        for l in ALL {
            assert_eq!(Locale::from_tag(l.code()), l);
        }
    }

    #[test]
    fn ventana_tiene_pantalla_completa_en_los_tres_idiomas() {
        assert_eq!(app_menu_texts(Locale::Es).fullscreen, "Pantalla completa");
        assert_eq!(app_menu_texts(Locale::En).fullscreen, "Enter Full Screen");
        assert_eq!(app_menu_texts(Locale::Pt).fullscreen, "Tela Cheia");
    }

    #[test]
    fn bandeja_con_atajos_en_simbolos() {
        assert_eq!(tray_texts(Locale::En).capture_text, "Capture text  ⌃⇧T");
        assert_eq!(tray_texts(Locale::En).capture_area, "Capture area  ⌃⇧C");
        for l in ALL {
            assert!(tray_texts(l).capture_area.ends_with("  ⌃⇧C"));
            assert!(tray_texts(l).capture_text.ends_with("  ⌃⇧T"));
        }
    }

    #[test]
    fn todos_los_idiomas_tienen_todos_los_textos() {
        for l in ALL {
            let t = tray_texts(l);
            for s in [t.show, t.capture_area, t.capture_text, t.cancel_timer, t.about, t.quit] {
                assert!(!s.trim().is_empty(), "{l:?}: texto de bandeja vacío");
            }
            let m = app_menu_texts(l);
            for s in [
                m.about, m.services, m.hide, m.hide_others, m.show_all, m.quit, m.edit, m.undo,
                m.redo, m.cut, m.copy, m.paste, m.select_all, m.window, m.minimize, m.zoom,
                m.fullscreen, m.close,
            ] {
                assert!(!s.trim().is_empty(), "{l:?}: texto de menú vacío");
            }
        }
    }
}
