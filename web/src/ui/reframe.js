import { centered, clampOffset, coverScale, zoomAround } from "../core/reframe.js";
import t from "../core/i18n.js";
import { el } from "../features/auth.js";

// Size of the saved portrait, in pixels (golden ratio, as before)
const FRAME = { width: 240, height: 388 };
// The preview is drawn twice as large so it stays sharp on a phone
const PREVIEW = 2;
const MAX_ZOOM = 3;
const KEY_STEP = 12;

// Opens the framing screen for a picture file. Resolves with a JPEG data URL, or null when the person cancels.
export function reframePhoto(file) {
  return new Promise((resolve) => {
    const opener = document.activeElement;
    const overlay = el("div", { className: "reframe", role: "dialog", ariaModal: "true", ariaLabel: t.reframeTitle });

    function close(result) {
      document.removeEventListener("keydown", onEscape);
      overlay.remove();
      opener?.focus?.();
      resolve(result);
    }

    function onEscape(event) {
      if (event.key === "Escape") {
        close(null);
      }
    }

    document.addEventListener("keydown", onEscape);
    document.body.append(overlay);

    createImageBitmap(file).then(
      (image) => openEditor(image),
      () => showUnreadable(),
    );

    function showUnreadable() {
      overlay.replaceChildren(
        el("h2", { textContent: t.reframeTitle }),
        el("p", { className: "error", role: "alert", textContent: t.photoUnreadable }),
        el("button", { type: "button", textContent: t.cancel, onclick: () => close(null) }),
      );
    }

    function openEditor(image) {
      const minimum = coverScale(image, FRAME);
      let scale = minimum;
      let offset = centered(image, FRAME, scale);

      const preview = el("canvas", { width: FRAME.width * PREVIEW, height: FRAME.height * PREVIEW });
      const stage = el("div", { className: "reframe-stage", tabIndex: 0, ariaLabel: t.reframeHint }, preview);
      const zoom = el("input", { type: "range", min: "1", max: String(MAX_ZOOM), step: "0.01", value: "1", ariaLabel: t.zoom });

      function draw(canvas, ratio) {
        const context = canvas.getContext("2d");
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, offset.x * ratio, offset.y * ratio, image.width * scale * ratio, image.height * scale * ratio);
      }

      function move(x, y) {
        offset = clampOffset({ x, y }, image, FRAME, scale);
        draw(preview, PREVIEW);
      }

      function setZoom(value) {
        const next = Math.min(MAX_ZOOM, Math.max(1, value));
        const newScale = minimum * next;
        offset = zoomAround(offset, image, FRAME, scale, newScale);
        scale = newScale;
        zoom.value = String(next);
        draw(preview, PREVIEW);
      }

      // Dragging: the finger moves the picture by the same distance on screen
      let drag = null;
      stage.addEventListener("pointerdown", (event) => {
        stage.setPointerCapture(event.pointerId);
        drag = { x: event.clientX, y: event.clientY, from: offset };
      });
      stage.addEventListener("pointermove", (event) => {
        if (!drag) {
          return;
        }
        const ratio = FRAME.width / stage.getBoundingClientRect().width;
        move(drag.from.x + (event.clientX - drag.x) * ratio, drag.from.y + (event.clientY - drag.y) * ratio);
      });
      stage.addEventListener("pointerup", () => {
        drag = null;
      });
      stage.addEventListener("pointercancel", () => {
        drag = null;
      });

      // The same controls from a keyboard
      stage.addEventListener("keydown", (event) => {
        const steps = { ArrowLeft: [KEY_STEP, 0], ArrowRight: [-KEY_STEP, 0], ArrowUp: [0, KEY_STEP], ArrowDown: [0, -KEY_STEP] };
        if (steps[event.key]) {
          event.preventDefault();
          move(offset.x + steps[event.key][0], offset.y + steps[event.key][1]);
        } else if (event.key === "+" || event.key === "=") {
          setZoom(Number(zoom.value) + 0.1);
        } else if (event.key === "-") {
          setZoom(Number(zoom.value) - 0.1);
        }
      });
      zoom.addEventListener("input", () => setZoom(Number(zoom.value)));

      function confirm() {
        const output = el("canvas", { width: FRAME.width, height: FRAME.height });
        draw(output, 1);
        // Drawing again and encoding also drops the location data stored in the file
        close(output.toDataURL("image/jpeg", 0.8));
      }

      overlay.replaceChildren(
        el("h2", { textContent: t.reframeTitle }),
        el("p", { textContent: t.reframeHint }),
        stage,
        el("label", { className: "reframe-zoom" }, el("span", { textContent: t.zoom }), zoom),
        el(
          "div",
          { className: "reframe-actions" },
          el("button", { type: "button", className: "link", textContent: t.cancel, onclick: () => close(null) }),
          el("button", { type: "button", textContent: t.usePhoto, onclick: confirm }),
        ),
      );
      draw(preview, PREVIEW);
      stage.focus();
    }
  });
}
