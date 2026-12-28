import { showLoader } from "../ui/loader.js";

// In development Vite forwards /api to the local server, so CORS never applies.
const API_URL = import.meta.env.DEV ? "" : __API_ORIGIN__;

// A borrowed phone uses sessionStorage, so nothing survives closing the app.
const read = (key) => JSON.parse(sessionStorage.getItem(key) ?? localStorage.getItem(key));
const storage = () => (sessionStorage.getItem("session") !== null ? sessionStorage : localStorage);

const COPY = "copy:";
const NEVER_SAVED = ["health", "library/search"];
const WAIT_WITH_COPY = 2500; // A saved copy replaces a slow answer after this long
const WAIT_WITHOUT_COPY = 15000;
const RETRY_EVERY = 3000;

function forgetCopies() {
  for (const store of [sessionStorage, localStorage]) {
    for (const key of Object.keys(store).filter((name) => name.startsWith(COPY))) store.removeItem(key);
  }
}

export const session = {
  get: () => read("session"),
  set(value, borrowed) {
    sessionStorage.removeItem("session");
    localStorage.removeItem("session");
    (borrowed ? sessionStorage : localStorage).setItem("session", JSON.stringify(value));
  },
  clear() {
    sessionStorage.removeItem("session");
    localStorage.removeItem("session");
    // The next person on this phone must not find the last one's data
    forgetCopies();
  },
};

// Every screen the person leaves bumps this number, so a late answer never repaints an old screen
let screenNumber = 0;
const waiting = new Set();

export function leaveScreen() {
  screenNumber += 1;
  updateLoader();
}

function updateLoader() {
  showLoader([...waiting].some((screen) => screen === screenNumber));
}

function holdLoader() {
  const entry = screenNumber;
  waiting.add(entry);
  updateLoader();
  return () => {
    waiting.delete(entry);
    updateLoader();
  };
}

const copyKey = (path) => `${COPY}${session.get()?.user?.id ?? ""}:${path}`;

function saveCopy(path, data) {
  if (NEVER_SAVED.some((start) => path.startsWith(start))) return;
  try {
    storage().setItem(copyKey(path), JSON.stringify(data));
  } catch {
    // A full phone drops its old copies and keeps the newest one
    forgetCopies();
    try {
      storage().setItem(copyKey(path), JSON.stringify(data));
    } catch {
      // Nothing more to do: the screen still works online
    }
  }
}

function savedCopy(path) {
  try {
    const text = storage().getItem(copyKey(path));
    return text === null ? null : { data: JSON.parse(text) };
  } catch {
    return null;
  }
}

async function attempt(path, options, wait) {
  const headers = options.body instanceof FormData ? {} : { "Content-Type": "application/json" };
  const token = session.get()?.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  const timeout = new AbortController();
  const timer = wait ? setTimeout(() => timeout.abort(), wait) : 0;
  try {
    const response = await fetch(`${API_URL}/api/v1/${path}`, { ...options, headers, signal: timeout.signal });
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

function untilBackOrLater() {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      removeEventListener("online", done);
      resolve();
    };
    const timer = setTimeout(done, RETRY_EVERY);
    addEventListener("online", done);
  });
}

// A page opens like a story that is still loading: a copy from the last visit if there is one,
// otherwise a ring that turns until the answer comes
async function readPage(path, quiet) {
  const copy = savedCopy(path);
  const screen = screenNumber;
  const release = quiet ? () => {} : holdLoader();
  try {
    for (;;) {
      const result = await attempt(path, { method: "GET" }, copy ? WAIT_WITH_COPY : WAIT_WITHOUT_COPY);
      if (result.ok) saveCopy(path, result.data);
      if (result.status !== 0) return result;
      if (copy) return { ok: true, status: 200, data: copy.data, saved: true };
      if (quiet) return result;
      await untilBackOrLater();
      // The person went to another screen: nobody is waiting for this answer any more
      if (screen !== screenNumber) return new Promise(() => {});
    }
  } finally {
    release();
  }
}

/**
 * options.quiet: for background work (a badge, a refresh). It never shows the ring and never waits.
 * A write while the phone says it is offline is held back, with the ring, until the phone is back.
 */
export async function api(path, body, method = body === undefined ? "GET" : "POST", options = {}) {
  if (method === "GET") return readPage(path, options.quiet);
  const upload = body instanceof FormData; // The browser sets the multipart boundary itself.
  const release = options.quiet ? () => {} : holdLoader();
  try {
    while (!navigator.onLine && !options.quiet) await untilBackOrLater();
    return await attempt(path, { method, body: upload ? body : body && JSON.stringify(body) }, 0);
  } finally {
    release();
  }
}

/** Like api(), for an answer that is a file rather than JSON. */
export async function download(path, body) {
  try {
    const response = await fetch(`${API_URL}/api/v1/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.get()?.token}` },
      body: body && JSON.stringify(body),
    });
    if (response.ok) return { ok: true, blob: await response.blob() };
    return { ok: false, status: response.status, data: await response.json().catch(() => null) };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}
