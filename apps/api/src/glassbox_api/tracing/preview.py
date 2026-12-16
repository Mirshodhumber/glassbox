import json

PREVIEW_LIMIT = 500
_ELLIPSIS = "…"


def make_preview(value: object, limit: int = PREVIEW_LIMIT) -> str | None:
    """A short, safe-to-show text form of a step's input or output — never the whole dataset."""
    if value is None:
        return None
    text = value if isinstance(value, str) else json.dumps(value, default=str, ensure_ascii=False)
    if len(text) <= limit:
        return text
    return text[: limit - len(_ELLIPSIS)] + _ELLIPSIS
