// Name of the site that publishes a score, so people see where it comes from before opening it
export function scoreHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
