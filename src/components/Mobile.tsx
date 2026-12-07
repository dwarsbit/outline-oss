import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import App from "@/App";
import {
  BUTTON,
  PRIMARY_BUTTON,
  messageOf,
} from "@scholarkit/editor/components/Dialog";
import { AppLoading } from "@scholarkit/editor/components/AppShell";
import { StartSection } from "@scholarkit/editor/components/StartPage";
import type { Account } from "@scholarkit/editor/lib/account";
import { connectTo, type Connect } from "@scholarkit/editor/lib/sync";
import { t } from "@scholarkit/i18n";
import {
  OutlineServer,
  desktopTransport,
  feedControl,
  type ServerProject,
} from "@/lib/server";
import { indexedDbCache, offlineStore, type OfflineStore } from "@/lib/offline-store";
import type { Scheduler } from "@/lib/use-reminders";
import { quizTurn } from "@/lib/quiz";
import { AccountMenu } from "./AccountMenu";
import { Mark } from "./Mark";

/**
 * Outline on the phone (the spike): signed in to the Scholarkit account, the account's degrees,
 * each kept on the phone so it opens and changes without a connection. Reminders are handed
 * to the system, so they come while Outline is closed. Nothing is for sale here: plans are
 * bought on the website.
 */

const server = new OutlineServer(desktopTransport);
const ask = quizTurn();
const cache = indexedDbCache();
const LAST = "outline.phone.degree";
/** The app's name, which no language translates. */
const APP_NAME = "Outline";

/** The sync service on the account's server: wss: for https:. */
const syncAddress = async () =>
  `${(await invoke<string>("account_server")).replace(/^http/, "ws")}/api/sync`;

/** A live connection, signed in with a short ticket the account's token buys, anew on each reconnect. */
const connectPhone: Connect = async (id, doc) =>
  connectTo(await syncAddress(), async () => (await server.syncTicket(id)).ticket)(
    id,
    doc,
  );

/** The coming reminders, handed to the system in place of those handed before. */
const schedule: Scheduler = async (reminders) => {
  await invoke("notify_cancel_all");
  for (const [index, one] of reminders.entries())
    await invoke("notify_at", {
      id: index + 1,
      title: one.title,
      body: one.body,
      at: one.at,
    });
};

const openAccountPage = (path: string) =>
  void invoke<string>("account_server").then((url) =>
    invoke("open_in_browser", { url: `${url}${path}` }),
  );

const fail = (error: unknown): never => {
  throw new Error(typeof error === "string" ? error : String(error));
};

function remembered(): string | null {
  try {
    return localStorage.getItem(LAST);
  } catch {
    return null;
  }
}

function remember(id: string | null) {
  try {
    if (id) localStorage.setItem(LAST, id);
    else localStorage.removeItem(LAST);
  } catch {
    // Opens the list next time.
  }
}

/** Sign in or create an account (mock 1). */
function SignIn({ onDone }: { onDone: (account: Account) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const go = async (create: boolean) => {
    setBusy(true);
    setProblem(null);
    try {
      onDone(await invoke<Account>("account_sign_in", { create }).catch(fail));
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="flex min-h-dvh flex-col bg-background px-7 pt-[max(env(safe-area-inset-top),3rem)] pb-[max(env(safe-area-inset-bottom),2rem)] text-foreground">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <Mark className="size-24" />
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">{APP_NAME}</h1>
        <p className="mt-2 max-w-72 text-base text-muted-foreground">
          {t("Deadlines, readings and what to review, for your whole degree.")}
        </p>
      </div>
      {problem && (
        <p className="mb-3 text-center text-sm text-destructive">{problem}</p>
      )}
      <button
        type="button"
        className={`${PRIMARY_BUTTON} h-12 w-full text-base`}
        disabled={busy}
        onClick={() => void go(false)}
      >
        {busy ? t("Waiting for the browser…") : t("Sign in")}
      </button>
      <button
        type="button"
        className={`${BUTTON} mt-2.5 h-12 w-full text-base`}
        disabled={busy}
        onClick={() => void go(true)}
      >
        {t("Create a free account")}
      </button>
      {busy && (
        <button
          type="button"
          className="mt-3 text-sm text-muted-foreground"
          onClick={() => void invoke("account_cancel_sign_in")}
        >
          {t("Cancel")}
        </button>
      )}
      <p className="mt-4 text-center text-xs text-muted-foreground">
        {t("One Scholarkit account for Outline, Binder and Cursive.")}
      </p>
    </main>
  );
}

/** The account's degrees, to pick one. */
function Degrees({
  degrees,
  onOpen,
}: {
  degrees: ServerProject[];
  onOpen: (degree: ServerProject) => void;
}) {
  return (
    <main className="min-h-dvh bg-background px-4 pt-[max(env(safe-area-inset-top),1.5rem)] pb-8 text-foreground">
      <div className="flex items-center gap-2 px-1 pb-4">
        <Mark className="size-7" />
        <h1 className="text-2xl font-semibold">{t("Your degrees")}</h1>
      </div>
      {degrees.length === 0 ? (
        <p className="px-1 text-muted-foreground">
          {t("Make a degree in the browser or the desktop app, and it shows here.")}
        </p>
      ) : (
        <StartSection title={t("In your account")}>
          <ul className="space-y-1">
            {degrees.map((degree) => (
              <li key={degree.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-base hover:bg-muted"
                  onClick={() => onOpen(degree)}
                >
                  {degree.name}
                </button>
              </li>
            ))}
          </ul>
        </StartSection>
      )}
    </main>
  );
}

/** The "You're offline" line while the phone can't reach the server (mock 4). */
function useOnline(store: OfflineStore) {
  return useSyncExternalStore(store.onOnline, store.online);
}

function OpenDegree({
  id,
  name,
  account,
  onHome,
  onSignOut,
}: {
  id: string;
  name: string;
  account: Account;
  onHome: () => void;
  onSignOut: () => Promise<void>;
}) {
  const store = useMemo(() => offlineStore(id, connectPhone, cache), [id]);
  const feed = useMemo(() => feedControl(server, id), [id]);
  useEffect(() => () => store.close(), [store]);
  const online = useOnline(store);
  const menu = (place: "header" | "settings") => (
    <AccountMenu
      place={place}
      signedIn
      account={account}
      loadUsage={() => server.usage()}
      onManage={() => openAccountPage("/account")}
      onSignOut={onSignOut}
    />
  );
  return (
    <>
      {!online && (
        <div
          role="status"
          className="fixed inset-x-3 bottom-[max(env(safe-area-inset-bottom),0.75rem)] z-50 rounded-xl bg-muted px-4 py-2.5 text-sm shadow"
        >
          <b>{t("You're offline.")}</b>{" "}
          {t("Your changes stay on this phone and sync when you're back online.")}
        </div>
      )}
      <App
        store={store}
        name={name}
        onHome={onHome}
        homeLabel={t("Your degrees")}
        account={menu("header")}
        accountSettings={menu("settings")}
        ask={ask}
        read={(request) => server.importSyllabus(request)}
        calendar={(url) => server.fetchCalendar(url)}
        feed={feed}
        schedule={schedule}
      />
    </>
  );
}

export function Mobile() {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [degrees, setDegrees] = useState<ServerProject[] | null>(null);
  const [open, setOpen] = useState<{ id: string; name: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    invoke<boolean>("account_signed_in")
      .then((signedIn) => (signedIn ? server.me() : null))
      .then(
        (me) => setAccount(me ?? null),
        // Offline: the degree last open opens from the phone's copy.
        () => setAccount(null),
      );
  }, []);

  useEffect(() => {
    if (!account) return;
    server.projects().then(
      (list) => {
        setDegrees(list);
        const last = list.find((degree) => degree.id === remembered());
        if (last) setOpen({ id: last.id, name: last.name });
      },
      (error: unknown) => setProblem(messageOf(error)),
    );
  }, [account]);

  const signOut = async () => {
    await invoke("account_sign_out").catch(fail);
    remember(null);
    setOpen(null);
    setDegrees(null);
    setAccount(null);
  };

  if (account === undefined)
    return (
      <AppLoading
        mark={<Mark className="size-[22px]" />}
        status={t("Opening Outline…")}
      />
    );
  if (account === null) return <SignIn onDone={setAccount} />;
  if (open)
    return (
      <OpenDegree
        key={open.id}
        id={open.id}
        name={open.name}
        account={account}
        onHome={() => {
          remember(null);
          setOpen(null);
        }}
        onSignOut={signOut}
      />
    );
  if (!degrees)
    return (
      <AppLoading
        mark={<Mark className="size-[22px]" />}
        failed={Boolean(problem)}
        status={problem ?? t("Opening your degrees…")}
      />
    );
  return (
    <Degrees
      degrees={degrees}
      onOpen={(degree) => {
        remember(degree.id);
        setOpen({ id: degree.id, name: degree.name });
      }}
    />
  );
}
