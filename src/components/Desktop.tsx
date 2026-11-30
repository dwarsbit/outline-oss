import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import App from "@/App";
import { AccountDialog } from "@/components/AccountDialog";
import { AccountMenu } from "@/components/AccountMenu";
import { hasWindowButtons } from "@scholarkit/editor/lib/platform";
import { OutlineServer, desktopTransport, type Account } from "@/lib/server";

const server = new OutlineServer(desktopTransport);

/** The account's usage for the account menu. */
const loadUsage = () => server.usage();

/** Opens a page of the account on the Scholarkit server, in the browser. */
const openAccountPage = (path: string) =>
  void invoke<string>("account_server").then((url) =>
    invoke("open_in_browser", { url: `${url}${path}` }),
  );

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

/**
 * Outline on the desktop: the layout of a term, and the Scholarkit account, which signs in
 * through the browser.
 */
export function Desktop() {
  useWindowButtons();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    invoke<boolean>("account_signed_in").then(setSignedIn, () => setSignedIn(false));
  }, []);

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
      onUpgrade={() => openAccountPage("/account#plan")}
      onSignOut={signOut}
    />
  );

  return (
    <>
      <App
        account={signedIn === null ? undefined : accountMenu("header")}
        accountSettings={signedIn === null ? undefined : accountMenu("settings")}
      />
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
    </>
  );
}
