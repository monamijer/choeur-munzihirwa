"""Accept the usual YouTube link shapes and keep one canonical form. Nothing is downloaded."""
import re
from urllib.parse import parse_qs, urlparse

VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")
HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"}


def normalize(link):
    """Return the canonical watch URL, or None when the link is not a YouTube video."""
    try:
        parts = urlparse(link.strip())
    except ValueError:
        return None
    if parts.scheme not in ("http", "https"):
        return None
    path = parts.path.strip("/").split("/")
    video = ""
    if parts.hostname == "youtu.be":
        video = path[0]
    elif parts.hostname in HOSTS:
        if path[0] == "watch":
            video = parse_qs(parts.query).get("v", [""])[0]
        elif path[0] in ("shorts", "live", "embed") and len(path) > 1:
            video = path[1]
    return f"https://www.youtube.com/watch?v={video}" if VIDEO_ID.fullmatch(video) else None
