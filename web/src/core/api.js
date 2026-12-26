// In development Vite forwards /api to the local server, so CORS never applies.
const API_URL = import.meta.env.DEV ? "" : __API_ORIGIN__;

// A borrowed phone uses sessionStorage, so nothing survives closing the app.
const read = (key) => JSON.parse(sessionStorage.getItem(key) ?? localStorage.getItem(key));

export const session = {
  get: () => read("session"),
  set(value, borrowed) {
    this.clear();
    (borrowed ? sessionStorage : localStorage).setItem("session", JSON.stringify(value));
  },
  clear() {
    sessionStorage.removeItem("session");
    localStorage.removeItem("session");
  },
};

export async function api(path, body, method = body === undefined ? "GET" : "POST") {
  const upload = body instanceof FormData; // The browser sets the multipart boundary itself.
  const headers = upload ? {} : { "Content-Type": "application/json" };
  const token = session.get()?.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const response = await fetch(`${API_URL}/api/v1/${path}`, {
      method,
      headers,
      body: upload ? body : body && JSON.stringify(body),
    });
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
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
