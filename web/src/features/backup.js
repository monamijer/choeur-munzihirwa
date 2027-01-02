import { download } from "../core/api.js";
import { crown } from "../ui/pageHero.js";
import t, { language } from "../core/i18n.js";
import { button, el, field, form, show, tab } from "./auth.js";

const LAST = "lastBackup"; // Date of the last copy made from this phone.

export function backupLabel() {
  const last = localStorage.getItem(LAST);
  const stale = !last || Date.now() - new Date(last) > 7 * 86400000;
  const when = last ? new Date(last).toLocaleDateString(language) : t.never;
  return `${t.backup} · ${when}${stale ? ` · ${t.toDo}` : ""}`;
}

export function showBackup(back) {
  tab("me");
  const secret = { type: "password", required: true };
  show(
    el("p", { textContent: t.backupHelp }),
    form(t.backup, [
      field("passphrase", { ...secret, minLength: 12, autocomplete: "new-password" }),
      field("repeat", { ...secret, minLength: 12, autocomplete: "new-password" }),
      field("pin", { ...secret, maxLength: 6, inputMode: "numeric" }),
    ], t.downloadBackup, async ({ passphrase, repeat, pin }) => {
      if (passphrase !== repeat) return { status: 400, data: { code: "mismatch" } };
      const result = await download("backup", { passphrase, pin });
      if (!result.ok) return result;
      const url = URL.createObjectURL(result.blob);
      el("a", { href: url, download: `choeur-${new Date().toLocaleDateString("sv")}.backup` }).click();
      URL.revokeObjectURL(url);
      localStorage.setItem(LAST, new Date().toISOString());
      back();
    }),
    button(t.back, back, "link"),
  );
  crown("shield", t.backupMotto);
}
