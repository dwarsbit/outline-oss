import { useEffect, useState, useSyncExternalStore } from "react";
import App from "@/App";
import { BUTTON, messageOf } from "@scholarkit/editor/components/Dialog";
import { StartPage } from "@scholarkit/editor/components/StartPage";
import { AppLoading, HomeMark } from "@scholarkit/editor/components/AppShell";
import {
  OutlineServer,
  browserTransport,
  type Account,
  type ServerProject,
} from "@/lib/server";
import { webAddresses } from "@/lib/web-address";
import { t } from "@scholarkit/i18n";
import { AccountMenu } from "./AccountMenu";
import { Mark } from "./Mark";

const server = new OutlineServer(browserTransport);

/** The app's name, which no language translates. */
const APP_NAME = "Outline";

/** The account's usage for the account menu. */
const loadUsage = () => server.usage();

/** The app's addresses: a new term at /outline/projects, one term at /outline/projects/<id>. */
const ADDRESS = webAddresses(import.meta.env.BASE_URL);

/** The avatar at the end of the header, as in the desktop app. */
const accountMenu = (account: Account, place?: "settings") => (
  <AccountMenu
    place={place}
    signedIn
    account={account}
    loadUsage={loadUsage}
    external={false}
    onManage={() => window.location.assign("/account")}
    onUpgrade={() => window.location.assign("/account#plan")}
    onSignOut={async () => {
      await server.signOut();
      window.location.assign("/sign-in");
    }}
  />
);

const subscribeToAddress = (listener: () => void) => {
  window.addEventListener("popstate", listener);
  return () => window.removeEventListener("popstate", listener);
};

/** Where a new term will be made. Terms come in the next version: until then, the page says so. */
function NewTerm({ account }: { account: Account }) {
  useEffect(() => {
    document.title = APP_NAME;
  }, []);
  return (
    <StartPage
      mark={<Mark className="size-11" />}
      title={APP_NAME}
      corner={
        <HomeMark href="/" label={t("Scholarkit home")}>
          <Mark className="size-[22px]" />
        </HomeMark>
      }
      account={accountMenu(account)}
    >
      <p className="text-sm font-medium">{t("Outline isn't ready yet")}</p>
      <p className="mt-1 text-[13px] text-muted-foreground">
        {t(
          "Outline will plan your courses: deadlines, readings, exercises and lectures, and what to review before an exam. Making a term comes next.",
        )}
      </p>
    </StartPage>
  );
}

/** One term of the account, open. */
function OpenTerm({ id, account }: { id: string; account: Account }) {
  const [info, setInfo] = useState<ServerProject | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    server.project(id).then(
      (term) => {
        if (!current) return;
        setInfo(term);
        document.title = `${term.name} · ${APP_NAME}`;
      },
      (error: unknown) => current && setProblem(messageOf(error)),
    );
    return () => {
      current = false;
    };
  }, [id]);

  if (!info) {
    return (
      <AppLoading
        mark={<Mark className="size-[22px]" />}
        failed={Boolean(problem)}
        status={problem ?? t("Opening your term…")}
      >
        {problem && (
          <a href="/" className={BUTTON}>
            {t("Go to the Scholarkit home")}
          </a>
        )}
      </AppLoading>
    );
  }
  return (
    <App
      name={info.name}
      homeHref="/"
      account={accountMenu(account)}
      accountSettings={accountMenu(account, "settings")}
    />
  );
}

/**
 * Outline in the browser, on the Scholarkit server: a new term at /outline/projects, one term at
 * /outline/projects/<id>. Signed out, it goes to the server's sign-in page and comes back.
 */
export function Web() {
  const path = useSyncExternalStore(subscribeToAddress, () => window.location.pathname);

  // One address for the list: anything else under /outline goes there.
  useEffect(() => {
    const better = ADDRESS.better(path);
    if (better === null) return;
    window.history.replaceState(null, "", better + window.location.search);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, [path]);
  const [account, setAccount] = useState<Account | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    server.me().then(
      (me) => {
        if (me) setAccount(me);
        else {
          const back = window.location.pathname + window.location.search;
          window.location.assign(`/sign-in?next=${encodeURIComponent(back)}`);
        }
      },
      (error: unknown) => setProblem(messageOf(error)),
    );
  }, []);

  if (!account) {
    return (
      <AppLoading
        mark={<Mark className="size-[22px]" />}
        failed={Boolean(problem)}
        status={problem ?? t("Opening Outline…")}
      >
        {problem && (
          <button
            type="button"
            className={BUTTON}
            onClick={() => window.location.reload()}
          >
            {t("Try again")}
          </button>
        )}
      </AppLoading>
    );
  }

  const id = ADDRESS.idIn(path);
  return id ? (
    <OpenTerm key={id} id={id} account={account} />
  ) : (
    <NewTerm account={account} />
  );
}
