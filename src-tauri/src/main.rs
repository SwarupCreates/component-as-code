#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(not(windows))]
fn main() {}

#[cfg(windows)]
mod updates;
#[cfg(windows)]
use updates::*;
#[cfg(windows)]
use tauri::{webview::NewWindowResponse, Url, WebviewWindowBuilder};

#[cfg(windows)]
fn editor(url: &Url) -> bool {
    let origin = if cfg!(debug_assertions) {
        "http://127.0.0.1:4317"
    } else {
        "https://tauri.localhost"
    };
    url.origin().ascii_serialization() == origin
        && matches!(url.path(), "/" | "/index.html")
}

#[cfg(windows)]
fn external(url: &Url) -> bool {
    matches!(url.scheme(), "https" | "http")
        && url.username().is_empty()
        && url.password().is_none()
        && !matches!(url.host_str(), None | Some("tauri.localhost" | "ipc.localhost"))
        && !editor(url)
}

#[cfg(windows)]
fn main() {
    // Only local, narrowly scoped operations. No raw updater or opener JS grants.
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Pending::default())
        .invoke_handler(tauri::generate_handler![check_update, download_update, install_update])
        .setup(|app| {
            WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .on_navigation(editor)
                .on_new_window(|url, _| {
                    if external(&url) {
                        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
                    }
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Failed to launch Component as Code");
}
