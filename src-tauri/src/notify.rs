// Reminders: a notification from Outline, such as the evening before a deadline. The app works
// out when (src/lib/reminders.ts) while it is open; this only shows them.

/// The longest title and text a notification gets: the system cuts them shorter anyway.
const MAX_TITLE: usize = 120;
const MAX_BODY: usize = 400;

/// A text cut to `max` characters, with an ellipsis when it was longer.
fn cut(text: &str, max: usize) -> String {
    let text = text.trim();
    if text.chars().count() <= max {
        return text.to_string();
    }
    let mut short: String = text.chars().take(max - 1).collect();
    short.push('…');
    short
}

/// Shows a notification with a title and a line of text.
#[tauri::command]
pub fn notify(app: tauri::AppHandle, title: String, body: String) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;
    if title.trim().is_empty() {
        return Err("A reminder needs a title.".into());
    }
    app.notification()
        .builder()
        .title(cut(&title, MAX_TITLE))
        .body(cut(&body, MAX_BODY))
        .show()
        .map_err(|e| format!("The reminder couldn't be shown: {e}"))
}

/// Schedules a notification for a time (milliseconds since 1970), so it comes when the app is
/// closed: the phone app hands its reminders to the system this way. `id` replaces an earlier one.
#[tauri::command]
pub fn notify_at(
    app: tauri::AppHandle,
    id: i32,
    title: String,
    body: String,
    at: i64,
) -> Result<(), String> {
    use tauri_plugin_notification::{NotificationExt, Schedule};
    if title.trim().is_empty() {
        return Err("A reminder needs a title.".into());
    }
    let when = time::OffsetDateTime::from_unix_timestamp_nanos(i128::from(at) * 1_000_000)
        .map_err(|e| format!("not a time: {e}"))?;
    app.notification()
        .builder()
        .id(id)
        .title(cut(&title, MAX_TITLE))
        .body(cut(&body, MAX_BODY))
        .schedule(Schedule::At {
            date: when,
            repeating: false,
            allow_while_idle: true,
        })
        .show()
        .map_err(|e| format!("The reminder couldn't be set: {e}"))
}

/// Takes back every reminder set with `notify_at`, before they are set again.
#[tauri::command]
pub fn notify_cancel_all(app: tauri::AppHandle) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;
    #[cfg(mobile)]
    {
        // The first time, the phone asks whether Outline may send notifications.
        use tauri::plugin::PermissionState;
        let notification = app.notification();
        if notification.permission_state().map_err(|e| e.to_string())? != PermissionState::Granted {
            notification
                .request_permission()
                .map_err(|e| e.to_string())?;
        }
        notification.cancel_all().map_err(|e| e.to_string())
    }
    #[cfg(desktop)]
    {
        let _ = app.notification();
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::cut;

    #[test]
    fn cuts_long_texts() {
        assert_eq!(cut("  Essay 2  ", 10), "Essay 2");
        assert_eq!(cut("Literature review", 10), "Literatur…");
        assert_eq!(cut("ééééé", 5), "ééééé");
    }
}
