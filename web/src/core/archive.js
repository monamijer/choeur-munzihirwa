/** Days after which an announcement moves to the archive. */
export const ARCHIVE_AFTER_DAYS = 30;

const DAY = 86400000;

/** True when the announcement is older than the archive delay. */
export function isOld(createdAt, now = Date.now()) {
  return now - new Date(createdAt).getTime() > ARCHIVE_AFTER_DAYS * DAY;
}
