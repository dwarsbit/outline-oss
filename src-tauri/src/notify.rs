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
