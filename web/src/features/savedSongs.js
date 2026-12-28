// Songs saved on this phone, one list per account. Videos are never stored, and the title and
// channel given by YouTube are dropped after 29 days unless they can be refreshed.
import { api, session } from "../core/api.js";

const PREFIX = "savedSongs:";
const MAX_AGE = 29 * 86400000;

const key = () => `${PREFIX}${session.get().user.id}`;
const read = (name) => JSON.parse(localStorage.getItem(name)) ?? [];
const videoId = (song) => new URL(song.video_url).searchParams.get("v");
const stale = (song) => !(Date.now() - Date.parse(song.fetched_at) < MAX_AGE);

export const saved = () => read(key());
const store = (list) => localStorage.setItem(key(), JSON.stringify(list));

export function toggle(song) {
  const list = saved();
  const rest = list.filter((item) => item.video_url !== song.video_url);
  store(rest.length === list.length ? [song, ...list] : rest);
}

/** Runs at start-up, for every account on this phone, online or not. */
export function forgetStale() {
  for (const name of Object.keys(localStorage).filter((item) => item.startsWith(PREFIX))) {
    const list = read(name).map((song) => (stale(song) ? { video_url: song.video_url } : song));
    localStorage.setItem(name, JSON.stringify(list));
  }
}

/** Asks YouTube again about forgotten entries. Returns true when the list changed. */
export async function refreshSaved() {
  forgetStale();
  const ids = saved().filter((song) => !song.title).map(videoId).slice(0, 50);
  if (!ids.length) return false;
  const response = await api(`library/videos?ids=${ids.join(",")}`, undefined, "GET", { quiet: true });
  if (!response.ok) return false;
  const found = new Map(response.data.map((song) => [videoId(song), song]));
  // A video that was asked for and not returned has been removed from YouTube.
  store(saved().flatMap((song) => (ids.includes(videoId(song)) ? found.get(videoId(song)) ?? [] : song)));
  return true;
}
