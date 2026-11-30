mod account;
mod crash;
mod links;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            crash::install(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            crash::take_last_crash,
            account::account_signed_in,
            account::account_server,
            account::account_sign_in,
            account::account_cancel_sign_in,
            account::account_sign_out,
            account::server_request,
            links::open_in_browser,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Outline");
}
