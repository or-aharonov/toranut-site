import { setLocale } from "@/lib/i18n/actions";
import { getLocale } from "@/lib/i18n/server";

export async function LanguageToggle() {
  const locale = await getLocale();
  const next = locale === "he" ? "en" : "he";
  return (
    <form action={setLocale}>
      <input type="hidden" name="locale" value={next} />
      <button className="rounded-lg border px-3 py-1.5 text-sm" aria-label={next === "en" ? "Switch to English" : "החלפה לעברית"}>
        {next === "en" ? "English" : "עברית"}
      </button>
    </form>
  );
}
