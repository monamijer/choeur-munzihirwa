// The stained-glass drawing is the first picture of a slideshow: choir photos take its place in turn.
import { api, session } from "../core/api.js";

const CACHE = "carousel";
const DELAY = 3000;
// Photos shipped with the app. An empty folder simply leaves the drawing in place.
const SHIPPED = Object.values(import.meta.glob("../assets/photos/*.{jpg,jpeg,png,webp}", { eager: true, query: "?url", import: "default" }));

export function slides(drawing) {
  const box = document.createElement("div");
  box.className = "slides";
  const photo = Object.assign(new Image(), { alt: "", hidden: true });
  box.append(drawing, photo);

  // Photos the administrator added from the app, as saved on this phone.
  let added = JSON.parse(localStorage.getItem(CACHE)) ?? [];
  let index = 0;

  function draw() {
    const photos = [...SHIPPED, ...added.map((item) => item.photo)];
    const position = index % (photos.length + 1);
    drawing.style.display = position ? "none" : "";
    photo.hidden = !position;
    if (position) photo.src = photos[position - 1];
  }

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    index = 1; // No movement: the first photo, or the drawing when there is none.
  } else {
    const timer = setInterval(() => {
      if (!box.isConnected) return clearInterval(timer);
      index += 1;
      draw();
    }, DELAY);
  }
  draw();
  if (session.get()) {
    api("history?carousel=1", undefined, "GET", { quiet: true }).then((response) => {
      if (!response.ok) return;
      added = response.data.map(({ photo: source }) => ({ photo: source }));
      try {
        localStorage.setItem(CACHE, JSON.stringify(added));
      } catch {
        // A full phone only loses the offline copy.
      }
    });
  }
  return box;
}
