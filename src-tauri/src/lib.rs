mod account;
mod crash;
mod degree;
mod degrees;
mod links;
mod notify;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            crash::install(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            crash::take_last_crash,
            degree::degree_load,
            degree::degree_write_page,
            degree::degree_remove,
            degrees::degrees_list,
            degrees::degrees_create,
            degrees::degrees_opened,
            degrees::degrees_pick,
            degrees::degrees_rename,
            degrees::degrees_trash,
            account::account_signed_in,
            account::account_server,
            account::account_sign_in,
            account::account_cancel_sign_in,
            account::account_sign_out,
            account::server_request,
            links::open_in_browser,
            notify::notify,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Outline");
}
