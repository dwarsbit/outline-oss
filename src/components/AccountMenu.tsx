import { AccountCard, AccountMenu as Menu } from "@scholarkit/account-menu";
import { BUTTON, HEADER_BUTTON } from "@scholarkit/editor/components/Dialog";
import type { Account, Usage } from "@scholarkit/editor/lib/account";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";

/**
 * The account: the avatar at the end of the header, or the Account section of the settings.
 * Signed out, it signs in. Signed in, it opens the same menu as in Binder, Cursive, Polemic and
 * on the Scholarkit home page: who is signed in, the plan with its usage, Upgrade, the account
 * page and Sign out.
 */
export function AccountMenu({
  signedIn,
  account,
  loadUsage,
  onSignIn,
  onManage,
  onUpgrade,
  openLink,
  external = true,
  onSignOut,
  place = "header",
}: {
  /** Where it sits: the end of the header, or the Account section of the settings. */
  place?: "header" | "settings";
  signedIn: boolean;
  /** The signed-in account; null while its name can't be fetched. */
  account: Account | null;
  /** GET /api/usage, each time the menu opens. */
  loadUsage?: () => Promise<Usage | null>;
  onSignIn?: () => void;
  onManage: () => void;
  /** Opens the account page at this path: the plan, with what the upgrade dialog picked. */
  onUpgrade?: (path: string) => void;
  /** Opens a web address in the browser, such as the pricing page. */
  openLink?: (url: string) => void;
  /** Whether the account page opens in the browser, outside the app. */
  external?: boolean;
  onSignOut: () => Promise<void>;
}) {
  if (!signedIn) {
    if (place === "settings") return <SignInCard onSignIn={onSignIn} />;
    return (
      <button type="button" className={HEADER_BUTTON} onClick={onSignIn}>
        {t("Sign in")}
      </button>
    );
  }
  const card = {
    account: account && { ...account, photo: account.image },
    plan: account?.plan,
    loadUsage,
    onManage,
    onUpgrade,
    openLink,
    external,
    onSignOut,
  };
  if (place === "settings") return <AccountCard {...card} />;
  return <Menu {...card} place={place} />;
}

/** The Account section while signed out: what an account adds, and Sign in. */
function SignInCard({ onSignIn }: { onSignIn?: () => void }) {
  return (
    <div className="pt-2.5 pb-3">
      <p className="text-xs text-muted-foreground">
        {t(
          "Sign in to use what your Scholarkit plan adds. The degrees on this computer stay yours, with no limits.",
        )}
      </p>
      {onSignIn && (
        <button type="button" className={cn(BUTTON, "mt-3")} onClick={onSignIn}>
          {t("Sign in")}
        </button>
      )}
    </div>
  );
}
