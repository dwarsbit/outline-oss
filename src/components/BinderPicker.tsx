import { useEffect, useState } from "react";
import { BookMarked, LoaderCircle, Search, X } from "lucide-react";
import { cn } from "@scholarkit/editor/lib/cn";
import {
  searchBinders,
  useBinderSource,
  type BinderWork,
} from "@scholarkit/editor/references/binders";
import { t } from "@scholarkit/i18n";
import { binderStatusLabel, refOf, useBinderState } from "@/lib/binder-links";
import type { BinderRef } from "@/lib/year";
import { INPUT } from "./Forms";

/** "Okafor and Brandt (2021)" */
function byline(work: BinderWork): string {
  const families = work.author
    .map((name) => name.split(",")[0]!.trim())
    .filter(Boolean);
  const who =
    families.length > 2
      ? t("{name} and others", { name: families[0] })
      : families.join(t(" and "));
  return [who, work.year ? `(${work.year})` : ""].filter(Boolean).join(" ");
}

function Label() {
  return (
    <span className="mb-1 block text-xs font-medium text-muted-foreground">
      {t("In Binder, if it is there")}
    </span>
  );
}

/**
 * The Binder item a reading is, in the account's binders: searched by title, author or
 * year, as the Cite menu does. Shown only while someone is signed in, or when the reading
 * is linked already.
 */
export function BinderPicker({
  value,
  onChange,
  start,
}: {
  value: BinderRef | null;
  onChange: (ref: BinderRef | null, work?: BinderWork) => void;
  /** What to search for first: the reading's name. */
  start: string;
}) {
  const source = useBinderSource();
  const state = useBinderState(value);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ for: string; works: BinderWork[] } | null>(null);
  const [searching, setSearching] = useState(false);
  // The work just picked, until the reading is saved and its status is asked for.
  const [picked, setPicked] = useState<BinderWork | null>(null);
  const asked = query.trim() || start.trim();

  useEffect(() => {
    if (!source || value || !asked) return;
    let current = true;
    const timer = setTimeout(() => {
      setSearching(true);
      searchBinders(asked).then(
        (works) => {
          if (!current) return;
          setFound({ for: asked, works: works.slice(0, 6) });
          setSearching(false);
        },
        () => current && setSearching(false),
      );
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [source, value, asked]);

  if (!source && !value) return null;

  if (value) {
    const work =
      state?.work ?? (picked && refOf(picked).item === value.item ? picked : undefined);
    return (
      <div>
        <Label />
        <div className="flex items-center gap-2.5 rounded-md border px-2.5 py-2">
          <BookMarked className="size-4 flex-none text-[var(--binder)]" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px]">
              {work?.title ||
                value.path.replace(/^.*\//, "").replace(/\.md$/i, "") ||
                t("A Binder item")}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {state?.state === "missing"
                ? t("Its binder no longer has it.")
                : [work?.binderName, work?.status ? binderStatusLabel(work.status) : ""]
                    .filter(Boolean)
                    .join(" · ")}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="grid size-6 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={t("Unlink from Binder")}
            title={t("Unlink from Binder")}
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  const works = found?.for === asked ? found.works : [];
  return (
    <div>
      <Label />
      <label className="relative block">
        <span className="sr-only">{t("Search your binders")}</span>
        <Search
          className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground"
          aria-hidden
        />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={start.trim() || t("Search your binders")}
          className={cn(INPUT, "pl-8")}
        />
        {searching && (
          <LoaderCircle
            className="absolute top-2 right-2.5 size-4 animate-spin text-muted-foreground"
            aria-hidden
          />
        )}
      </label>
      {works.length > 0 && (
        <ul className="mt-1 max-h-40 overflow-y-auto rounded-md border">
          {works.map((work) => (
            <li key={`${work.binder}/${work.item}`}>
              <button
                type="button"
                onClick={() => {
                  setPicked(work);
                  onChange(refOf(work), work);
                }}
                className="block w-full border-b px-2.5 py-1.5 text-left last:border-b-0 hover:bg-muted"
              >
                <span className="block truncate text-[13px]">{work.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[byline(work), work.binderName].filter(Boolean).join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {found?.for === asked && works.length === 0 && !searching && (
        <p className="mt-1 text-xs text-muted-foreground">
          {t("Nothing in your binders matches.")}
        </p>
      )}
    </div>
  );
}
