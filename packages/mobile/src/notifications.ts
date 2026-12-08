import { invoke } from "@tauri-apps/api/core";

/** A notification the phone shows at a set time, also while the app is closed. */
export interface Notice {
  title: string;
  body: string;
  /** When, in milliseconds since 1970. */
  at: number;
}

/**
 * Local reminders: what the app hands the phone to show later, with no server involved. Each
 * call replaces everything handed before, so the app passes the whole coming list each time.
 * The app's Rust side has the `notify_cancel_all` and `notify_at` commands (Outline's
 * `src-tauri/src/notify.rs`). iOS keeps at most 64, so pass the soonest first and fewer than that.
 */
export async function replaceNotices(notices: Notice[]): Promise<void> {
  await invoke("notify_cancel_all");
  for (const [index, one] of notices.entries())
    await invoke("notify_at", {
      id: index + 1,
      title: one.title,
      body: one.body,
      at: one.at,
    });
}
