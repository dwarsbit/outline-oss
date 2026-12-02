import { useCallback, useEffect, useRef, useState } from "react";
import {
  readReminderSettings,
  readShown,
  remindersOf,
  writeReminderSettings,
  writeShown,
  type ReminderSettings,
} from "./reminders";
import type { Course } from "./year";

/** Shows a notification: the desktop app's. */
export type Notifier = (title: string, body: string) => Promise<void>;

/** How often Outline looks for a reminder to show. */
const EVERY_MS = 30_000;

export interface Reminders {
  settings: ReminderSettings;
  save: (settings: ReminderSettings) => void;
}

/**
 * Shows the degree's reminders while Outline is open, each once, as they come due: it looks
 * every half minute. Null without a notifier: the browser gets none.
 */
export function useReminders(
  /** Every course of the degree, read when a reminder is looked for. */
  courses: () => Course[],
  notify: Notifier | undefined,
): Reminders | null {
  const [settings, setSettings] = useState(readReminderSettings);
  // The latest courses and settings, for the timer.
  const latest = useRef({ courses, settings, notify });
  useEffect(() => {
    latest.current = { courses, settings, notify };
  });

  const run = useCallback(() => {
    const { courses, settings, notify } = latest.current;
    if (!notify) return;
    const now = Date.now();
    const shown = readShown(now);
    let all;
    try {
      all = remindersOf(courses(), settings, now);
    } catch {
      return; // The degree isn't open yet.
    }
    const due = all.filter((one) => one.at <= now && !shown.has(one.key));
    if (due.length === 0) return;
    for (const one of due) {
      shown.set(one.key, now);
      void notify(one.title, one.body).catch(() => {});
    }
    writeShown(shown);
  }, []);

  const on = !!notify;
  useEffect(() => {
    if (!on) return;
    const first = setTimeout(run, 2_000);
    const timer = setInterval(run, EVERY_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [on, run]);

  if (!notify) return null;
  return {
    settings,
    save: (next) => {
      writeReminderSettings(next);
      setSettings(next);
    },
  };
}
