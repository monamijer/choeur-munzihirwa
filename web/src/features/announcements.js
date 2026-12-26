import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { button, el, field, form, show, showHome } from "./auth.js";

const canPublish = () => session.get().user.permissions.includes("announcements.write");

/** Open the phone's share menu (Facebook, WhatsApp, X…); copy the text where there is none. */
async function share(body, trigger) {
  try {
    if (navigator.share) await navigator.share({ text: body });
    else {
      await navigator.clipboard.writeText(body);
      trigger.textContent = t.copied;
    }
  } catch {
    // Closing the share menu is not an error.
  }
}

function publish() {
  show(
    form(t.newAnnouncement, [
      el("label", {}, t.message, el("textarea", { name: "body", rows: 6, maxLength: 1000, required: true })),
    ], t.publish, async (values) => {
      const response = await api("announcements", values);
      if (!response.ok) return response;
      showHome();
    }),
    button(t.back, showHome, "link"),
  );
}

export function announcementList(items = []) {
  const cards = items.slice(0, 3).map((item) => {
    const actions = [];
    if (canPublish()) {
      const send = button(t.share, () => share(item.body, send), "link");
      const remove = button(t.remove, async () => {
        if (remove.textContent !== t.confirmRemove) { remove.textContent = t.confirmRemove; return; }
        if ((await api(`announcements/${item.id}`, {}, "DELETE")).ok) showHome();
      }, "link");
      actions.push(el("div", {}, send, remove));
    }
    return el("article", {}, el("small", { textContent: new Date(item.created_at).toLocaleDateString(language) }),
      el("p", { textContent: item.body }), ...actions);
  });
  return [...(canPublish() ? [button(t.newAnnouncement, publish, "row")] : []), ...cards];
}
