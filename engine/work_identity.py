"""Conservative work matching across BVIDs."""
import unicodedata
from urllib.parse import urlsplit


def title_key(row):
    title = unicodedata.normalize("NFKC", row.get("title") or "").casefold()
    return "".join(char for char in title if char.isalnum())


def same_work(left, right):
    if left["bvid"] == right["bvid"]:
        return True
    if left.get("work_id") and left["work_id"] == right.get("work_id"):
        return True
    title = title_key(left)
    if len(title) < 6 or title != title_key(right):
        return False
    duration = left.get("dur") or 0
    if not duration or abs(duration - (right.get("dur") or 0)) > 2:
        return False
    author = left.get("owner_mid") or left.get("owner")
    right_author = right.get("owner_mid") or right.get("owner")
    cover = urlsplit(left.get("pic") or "").path.split("@", 1)[0]
    right_cover = urlsplit(right.get("pic") or "").path.split("@", 1)[0]
    return bool((author and author == right_author) or (cover and cover == right_cover))
