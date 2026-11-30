"use client";

import { useRef } from "react";
import { setLocale } from "@/lib/i18n/actions";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/translate";

/** Language dropdown. Each language is named in itself so it can be found whatever the current language is. */
export function LanguagePicker({ locale }: { locale: Locale }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={setLocale}>
      <select
        name="locale"
        defaultValue={locale}
        aria-label="Language / שפה / اللغة"
        onChange={() => form.current?.requestSubmit()}
        className="rounded-lg border bg-transparent px-2 py-1.5 text-sm"
      >
        {LOCALES.map((l) => (
          <option key={l} value={l}>
            {LOCALE_NAMES[l]}
          </option>
        ))}
      </select>
    </form>
  );
}
