import { getLocale } from "@/lib/i18n/server";
import { LanguagePicker } from "./LanguagePicker";

export async function LanguageToggle() {
  return <LanguagePicker locale={await getLocale()} />;
}
