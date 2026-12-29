// The choir's written memory: read in "Choir history", edited from Settings, shown as a carousel in Songs.
import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { button, el, errorText, field, form, show, tab } from "./auth.js";

const CACHE = "carousel";
const MAX_LENGTH = 220000; // Same limit as the server.

const longDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(language, { dateStyle: "long" });

/** Redraws the picture on a canvas: this removes all metadata and keeps the file small. */
async function compress(file) {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  for (let side = 1280; side >= 480; side -= 200) {
    const scale = Math.min(1, side / Math.max(image.width, image.height));
    const canvas = el("canvas", { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.7, 0.55]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= MAX_LENGTH) return data;
    }
  }
  throw new Error("too large");
}

/** A story as every member reads it. `actions` are added for the editor. */
export const story = (item, ...actions) =>
  el("article", { className: "story" },
    ...(item.photo ? [el("img", { src: item.photo, alt: item.title, loading: "lazy" })] : []),
    el("h3", { textContent: item.title }),
    ...(item.happened_on ? [el("small", { textContent: longDate(item.happened_on) })] : []),
    ...(item.body ? [el("p", { textContent: item.body })] : []),
    ...actions);

export async function showMemoryEditor(goBack) {
  tab("me");
  const link = button(t.back, goBack, "link");
  const response = await api("history");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), link);
  const again = () => showMemoryEditor(goBack);
  const rows = response.data.map((item) => {
    const remove = button(t.deleteStory, async () => {
      if (remove.textContent !== t.confirmDelete) {
        remove.textContent = t.confirmDelete;
        return;
      }
      const result = await api(`history/${item.id}`, {}, "DELETE");
      if (result.ok) again();
      else remove.textContent = errorText(result);
    }, "link");
    return story(item, el("div", { className: "story-actions" },
      button(t.editStory, () => showForm(item, again), "link"), remove));
  });
  show(
    el("h2", { textContent: t.manageHistory }),
    button(t.addStory, () => showForm(null, again)),
    el("div", { className: "stories" }, ...rows),
    link,
  );
  scrollTo(0, 0);
}

function showForm(item, done) {
  let photo = item?.photo ?? "";
  let changed = false;
  const preview = el("div", { className: "story" });
  const message = el("p", { className: "error", role: "alert" });
  const consent = el("input", { type: "checkbox", name: "consent" });
  const carousel = el("input", { type: "checkbox", name: "in_carousel", checked: item?.in_carousel ?? false });
  const picker = el("input", { type: "file", accept: "image/*", className: "sr-only" });
  const drawPreview = () => preview.replaceChildren(
    ...(photo ? [el("img", { src: photo, alt: "" }), button(t.removePhoto, () => {
      photo = "";
      changed = true;
      drawPreview();
    }, "link")] : []));
  picker.onchange = async () => {
    message.textContent = "";
    try {
      photo = await compress(picker.files[0]);
      changed = true;
      drawPreview();
    } catch {
      message.textContent = t.error_invalid_photo;
    }
  };
  drawPreview();

  const body = el("textarea", { name: "body", rows: 8, maxLength: 5000, value: item?.body ?? "" });
  show(
    form(item ? t.editStory : t.addStory, [
      field("storyTitle", { name: "title", maxLength: 120, required: true, value: item?.title ?? "" }),
      field("storyDate", { name: "happened_on", type: "date", value: item?.happened_on ?? "" }),
      el("label", {}, t.storyText, body),
      el("label", { className: "photo-button" }, t.choosePhoto, picker),
      message,
      preview,
      el("label", { className: "check" }, consent, el("span", { textContent: t.photoConsent })),
      el("label", { className: "check" }, carousel, el("span", { textContent: t.showInSongs })),
    ], t.save, async (values) => {
      const data = { title: values.title, body: values.body, happened_on: values.happened_on || null, in_carousel: carousel.checked };
      if (changed) Object.assign(data, { photo, consent: consent.checked });
      const result = await api(item ? `history/${item.id}` : "history", data, item ? "PATCH" : "POST");
      if (!result.ok) return result;
      done();
    }),
    button(t.back, done, "link"),
  );
  scrollTo(0, 0);
}

/** A banner and, next to it, the choir's photos. The banner takes the whole width when there are none. */
export const besidePhotos = (banner) => el("div", { className: "hero-row" }, banner, carousel());

/** Photos beside the Songs title: the saved copy first, then the current list. */
export function carousel() {
  const box = el("figure", { className: "carousel", hidden: true });
  let items = JSON.parse(localStorage.getItem(CACHE)) ?? [];
  let index = 0;
  const image = el("img", { alt: "" });
  const caption = el("figcaption");
  box.append(image, caption);

  function draw() {
    box.hidden = !items.length;
    if (box.hidden) return;
    const item = items[index % items.length];
    image.src = item.photo;
    image.alt = item.title;
    caption.textContent = item.title;
  }

  const next = () => {
    index += 1;
    draw();
  };
  box.onclick = next;
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const timer = setInterval(() => (box.isConnected ? next() : clearInterval(timer)), 5000);
  }
  draw();
  if (session.get()) {
    api("history?carousel=1", undefined, "GET", { quiet: true }).then((response) => {
      if (!response.ok) return;
      items = response.data.map(({ title, photo }) => ({ title, photo }));
      try {
        localStorage.setItem(CACHE, JSON.stringify(items));
      } catch {
        // A full phone only loses the offline copy.
      }
      draw();
    });
  }
  return box;
}
