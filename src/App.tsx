import { useState, type ReactNode } from "react";
import {
  CalendarClock,
  Crosshair,
  ListChecks,
  PanelLeft,
  Settings,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { HomeMark } from "@scholarkit/editor/components/AppShell";
import { cn } from "@scholarkit/editor/lib/cn";
import { dragWindow } from "@scholarkit/editor/lib/platform";
import { t } from "@scholarkit/i18n";
import { Mark } from "@/components/Mark";
import { SettingsDialog } from "@/components/SettingsDialog";
import { theme } from "@/lib/theme";

/** Outline's four views of a term. */
export type View = "today" | "deadlines" | "tracker" | "audit";

const ICON = "size-3.5";

/** Each view's name, icon and what it shows once the term has courses. */
function views(): {
  id: View;
  label: string;
  icon: LucideIcon;
  empty: string;
  help: string;
}[] {
  return [
    {
      id: "today",
      label: t("Today"),
      icon: Sun,
      empty: t("Nothing planned for today"),
      help: t(
        "What is due, what to read and which lectures are on, for today and this week.",
      ),
    },
    {
      id: "deadlines",
      label: t("Deadlines"),
      icon: CalendarClock,
      empty: t("No deadlines yet"),
      help: t(
        "Exams, hand-ins and presentations of every course, on a strip of the whole term.",
      ),
    },
    {
      id: "tracker",
      label: t("Tracker"),
      icon: ListChecks,
      empty: t("Nothing to track yet"),
      help: t(
        "Readings, exercises and lectures, week by week, with what you have done.",
      ),
    },
    {
      id: "audit",
      label: t("Audit"),
      icon: Crosshair,
      empty: t("No topics yet"),
      help: t(
        "The topics of each course, with how sure you are of each one, so you know what to review before an exam.",
      ),
    },
  ];
}

/**
 * A term in Outline: the sidebar with Today, Deadlines, Tracker and Audit, and the view on the
 * page next to it. This first version has the layout only: every view is empty.
 */
export default function App({
  name,
  homeHref,
  onHome,
  homeLabel,
  account,
  accountSettings,
  status,
}: {
  /** The term's name; Outline's own name while no term is open. */
  name?: string;
  /** Where the app's icon goes: the Scholarkit home in the browser. */
  homeHref?: string;
  onHome?: () => void;
  homeLabel?: string;
  /** The avatar at the end of the header, or Sign in. None in the demo. */
  account?: ReactNode;
  /** The Account section of the settings. None in the demo. */
  accountSettings?: ReactNode;
  /** A line at the foot of the sidebar, such as "Saving…". */
  status?: { text: string; warn?: boolean };
}) {
  const [view, setView] = useState<View>("today");
  const [navOpen, setNavOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const all = views();
  const shown = all.find((entry) => entry.id === view) ?? all[0];

  return (
    <div className={cn("app", navOpen && "nav-open")}>
      <aside className="sidebar" aria-label={t("Term")}>
        <div
          className="sidebar-head flex h-11 flex-none items-center gap-1 px-2 text-sm font-semibold"
          onPointerDown={dragWindow}
        >
          <HomeMark
            href={homeHref}
            onClick={onHome}
            label={homeLabel ?? t("Scholarkit home")}
          >
            <Mark className="size-[22px]" />
          </HomeMark>
          <span className="min-w-0 flex-1 truncate">{name ?? "Outline"}</span>
        </div>

        <nav
          aria-label={t("Views")}
          className="flex min-h-0 flex-1 flex-col gap-px pt-1"
        >
          {all.map((entry) => (
            <NavRow
              key={entry.id}
              icon={<entry.icon className={ICON} aria-hidden />}
              label={entry.label}
              active={entry.id === view}
              onClick={() => {
                setView(entry.id);
                setNavOpen(false);
              }}
            />
          ))}
        </nav>

        <div className="flex-none border-t pt-1">
          {status && (
            <p
              role="status"
              className={cn(
                "truncate px-2 py-1 text-2xs",
                status.warn ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {status.text}
            </p>
          )}
          <NavRow
            icon={<Settings className={ICON} aria-hidden />}
            label={t("Settings")}
            onClick={() => {
              setNavOpen(false);
              setSettings(true);
            }}
          />
        </div>
      </aside>
      <div className="scrim" onClick={() => setNavOpen(false)} />

      <main className="relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[10px] bg-card shadow-[0_1px_2px_oklch(14.5%_0.008_326/5%),0_0_0_1px_var(--border)]">
        <header
          className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs"
          onPointerDown={dragWindow}
        >
          <button
            type="button"
            className="menu-button"
            aria-label={t("Show the sidebar")}
            onClick={() => setNavOpen(true)}
          >
            <PanelLeft className="size-4" aria-hidden />
          </button>
          <h1 className="flex-1 truncate text-sm font-semibold">{shown.label}</h1>
          {account}
        </header>
        <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto p-6 text-center">
          <div className="flex max-w-sm flex-col items-center gap-2">
            <span className="grid size-10 place-items-center rounded-full bg-tint-soft text-tint-foreground">
              <shown.icon className="size-5" aria-hidden />
            </span>
            <p className="mt-1 text-sm font-medium">{shown.empty}</p>
            <p className="text-[13px] text-muted-foreground">{shown.help}</p>
          </div>
        </div>
      </main>

      {settings && (
        <SettingsDialog
          theme={theme}
          accountCard={accountSettings}
          onClose={() => setSettings(false)}
        />
      )}
    </div>
  );
}

function NavRow({
  icon,
  label,
  active = false,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn("row w-full gap-2 px-2 text-left", active && "row-active")}
    >
      <span className="flex-none text-muted-foreground [.row-active_&]:text-tint-foreground">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
}
