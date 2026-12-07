import { invoke } from "@tauri-apps/api/core";
import { FolderOpen } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import App from "@/App";
import { AccountDialog } from "@/components/AccountDialog";
import {
  SupportProvider,
  systemDetails,
  UpgradeProvider,
} from "@scholarkit/account-menu";
import { contactSupportSignedOut } from "@scholarkit/editor/lib/account";
import { AccountMenu } from "@/components/AccountMenu";
import { START_LINK, StartSection } from "@scholarkit/editor/components/StartPage";
import {
  dragWindow,
  formatOpened,
  hasWindowButtons,
  openExternal,
} from "@scholarkit/editor/lib/platform";
import { serverBinderWriter, setBinderWriter } from "@/lib/binder-writes";
import { serverDocumentSource, setDocumentSource } from "@/lib/documents";
import { t } from "@scholarkit/i18n";
import { NewDegree } from "@/components/NewDegree";
import { desktopStore } from "@/lib/store";
import { OutlineServer, desktopTransport, type Account } from "@/lib/server";
import { quizTurn } from "@/lib/quiz";
import { memoryAt } from "@scholarkit/editor/lib/memory";
import type { OutlineMemory } from "@/components/SettingsDialog";
import {
  accountBinderSource,
  setBinderSource,
} from "@scholarkit/editor/references/binders";

/** A reminder, as the system shows notifications. */
const notify = (title: string, body: string) => invoke<void>("notify", { title, body });

const server = new OutlineServer(desktopTransport);
/** Our model, for a deadline's work-back plan. */
const ask = quizTurn();

/** The account's usage for the account menu. */
const loadUsage = () => server.usage();

/** Opens a page of the account on the Scholarkit server, in the browser. */
const openAccountPage = (path: string) =>
  void invoke<string>("account_server").then((url) =>
    invoke("open_in_browser", { url: `${url}${path}` }),
  );

/** The assistant's memory in Outline, with the account: Quiz me reads it, the settings change it. */
const outlineMemory: OutlineMemory = {
  here: memoryAt(server, "Outline", {}),
  onPlans: () => openAccountPage("/account#plan"),
};

const fail = (error: unknown): never => {
  throw new Error(typeof error === "string" ? error : String(error));
};

/** The macOS window buttons sit over the app's top left corner, which makes room for them. */
function useWindowButtons() {
  useEffect(() => {
    if (!hasWindowButtons) return;
    const root = document.documentElement;
    root.classList.add("window-buttons");
    let live = true;
    let stop: (() => void) | undefined;
    void import("@tauri-apps/api/window")
      .then(async ({ getCurrentWindow }) => {
        const appWindow = getCurrentWindow();
        // A full-screen window has none.
        const sync = () =>
          void appWindow.isFullscreen().then(
            (full) => live && root.classList.toggle("window-buttons", !full),
            () => {},
          );
        sync();
        const unlisten = await appWindow.onResized(sync);
        if (live) stop = unlisten;
        else unlisten();
      })
      .catch(() => {});
    return () => {
      live = false;
      stop?.();
    };
  }, []);
}

interface Recent {
  name: string;
  path: string;
  openedAt: number;
}

/** The degree opened last, to open again when the app starts. */
const LAST = "outline.last-degree";

const remember = (dir: string | null) => {
  try {
    if (dir) localStorage.setItem(LAST, dir);
    else localStorage.removeItem(LAST);
  } catch {
    // Without storage the app starts on the list.
  }
};

/** One degree, open: its folder on this computer. */
function OpenDegree({
  dir,
  name,
  onHome,
  account,
  accountSettings,
  memory,
}: {
  dir: string;
  name: string;
  onHome: () => void;
  account?: React.ReactNode;
  accountSettings?: React.ReactNode;
  memory?: OutlineMemory;
}) {
  const store = useMemo(() => desktopStore(dir), [dir]);
  return (
    <App
      store={store}
      name={name}
      onHome={onHome}
      homeLabel={t("Your degrees")}
      account={account}
      accountSettings={accountSettings}
      ask={ask}
      quiz={server}
      read={(request) => server.importSyllabus(request)}
      calendar={(url) => server.fetchCalendar(url)}
      notify={notify}
      memory={memory}
      onPlans={memory?.onPlans}
    />
  );
}

/** With no degree open: a new one, Open folder… and the degrees opened lately. */
function DegreePicker({
  onOpen,
  account,
}: {
  onOpen: (recent: Recent) => void;
  account?: React.ReactNode;
}) {
  const [recent, setRecent] = useState<Recent[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    invoke<{ recent: Recent[] }>("degrees_list").then(
      (list) => setRecent(list.recent),
      () => setRecent([]),
    );
  }, []);

  const open = async (dir: string) => {
    setProblem(null);
    try {
      onOpen(await invoke<Recent>("degrees_opened", { dir }));
    } catch (error) {
      setProblem(typeof error === "string" ? error : String(error));
    }
  };

  return (
    <NewDegree
      account={account}
      onDrag={dragWindow}
      onCreate={async (name, files) => {
        const dir = await invoke<string>("degrees_create", {
          name,
          unique: false,
        }).catch(fail);
        const store = desktopStore(dir);
        for (const [path, source] of Object.entries(files))
          await store.writePage(path, source);
        await open(dir);
      }}
      links={
        <button
          type="button"
          className={START_LINK}
          onClick={() =>
            void invoke<Recent | null>("degrees_pick").then(
              (picked) => picked && onOpen(picked),
              (error: unknown) => setProblem(String(error)),
            )
          }
        >
          <FolderOpen aria-hidden />
          {t("Open folder…")}
        </button>
      }
    >
      {problem && (
        <p className="mt-3 text-xs text-destructive" role="alert">
          {problem}
        </p>
      )}
      {recent !== null && recent.length > 0 && (
        <StartSection title={t("Recent")}>
          <ul className="-mx-1 space-y-0.5">
            {recent.map((degree) => (
              <li key={degree.path}>
                <button
                  type="button"
                  title={degree.path}
                  onClick={() => void open(degree.path)}
                  className="flex w-full min-w-0 items-baseline gap-3 rounded-md px-2.5 py-1.5 text-left hover:bg-muted"
                >
                  <span className="min-w-0 flex-1 truncate text-sm">{degree.name}</span>
                  <span className="flex-none text-2xs text-muted-foreground">
                    {formatOpened(degree.openedAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </StartSection>
      )}
    </NewDegree>
  );
}

/**
 * Outline on the desktop: degrees as folders on this computer, which need no
 * account, and the Scholarkit account, which signs in through the browser.
 */
export function Desktop() {
  useWindowButtons();
  const [degree, setDegree] = useState<Recent | null>(null);
  const [last] = useState(() => {
    try {
      return localStorage.getItem(LAST);
    } catch {
      // No storage: start on the list.
      return null;
    }
  });
  // Whether the degree opened last was looked for yet.
  const [started, setStarted] = useState(last === null);

  useEffect(() => {
    if (!last) return;
    invoke<Recent>("degrees_opened", { dir: last }).then(
      (found) => {
        setDegree(found);
        setStarted(true);
      },
      () => {
        remember(null);
        setStarted(true);
      },
    );
  }, [last]);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    invoke<boolean>("account_signed_in").then(setSignedIn, () => setSignedIn(false));
  }, []);

  // Readings linked to Binder items ask the account's binders how far each is.
  const linked = account !== null;
  useEffect(() => {
    setBinderSource(linked ? accountBinderSource(server, openAccountPage) : null);
    setBinderWriter(linked ? serverBinderWriter(server) : null);
    setDocumentSource(linked ? serverDocumentSource(server, openAccountPage) : null);
    return () => {
      setBinderSource(null);
      setBinderWriter(null);
      setDocumentSource(null);
    };
  }, [linked]);

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    server.me().then(
      (me) => {
        if (!current) return;
        if (me) setAccount(me);
        else setSignedIn(false);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [signedIn]);

  const signIn = async (create: boolean) => {
    setAccount(await invoke<Account>("account_sign_in", { create }).catch(fail));
    setSignedIn(true);
  };

  const signOut = async () => {
    await invoke("account_sign_out").catch(fail);
    setAccount(null);
    setSignedIn(false);
  };

  const accountMenu = (place: "header" | "settings") => (
    <AccountMenu
      place={place}
      signedIn={signedIn === true}
      account={account}
      loadUsage={loadUsage}
      onSignIn={() => setSigningIn(true)}
      onManage={() => openAccountPage("/account")}
      onUpgrade={openAccountPage}
      openLink={openExternal}
      onSignOut={signOut}
    />
  );

  const header = signedIn === null ? undefined : accountMenu("header");
  return (
    <UpgradeProvider
      onUpgrade={account ? openAccountPage : null}
      openLink={openExternal}
      plan={account?.plan}
    >
      <SupportProvider
        app="outline"
        account={account}
        plan={account?.plan}
        details={systemDetails(__APP_VERSION__, "desktop")}
        send={async (message) =>
          account
            ? server.contactSupport(message)
            : contactSupportSignedOut(await invoke<string>("account_server"), message)
        }
        openLink={openExternal}
      >
        {!started ? null : degree ? (
          <OpenDegree
            key={degree.path}
            dir={degree.path}
            name={degree.name}
            onHome={() => {
              remember(null);
              setDegree(null);
            }}
            account={header}
            accountSettings={signedIn === null ? undefined : accountMenu("settings")}
            memory={account ? outlineMemory : undefined}
          />
        ) : (
          <DegreePicker
            account={header}
            onOpen={(opened) => {
              remember(opened.path);
              setDegree(opened);
            }}
          />
        )}
        {signingIn && (
          <AccountDialog
            onSignIn={async (create) => {
              await signIn(create);
              setSigningIn(false);
            }}
            onCancelSignIn={() => void invoke("account_cancel_sign_in")}
            onClose={() => {
              void invoke("account_cancel_sign_in");
              setSigningIn(false);
            }}
          />
        )}
      </SupportProvider>
    </UpgradeProvider>
  );
}
