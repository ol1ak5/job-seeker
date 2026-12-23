import datetime
import pathlib
import re
import sys

from src.config import load_tracks
from src.llm_text import message_text
from src.profile import load_profile, profile_to_text
from src.prompts.adapt_cv import ADAPT_PROMPT
from src.writers import load_cached_vacancy

TAILORED_DIR = pathlib.Path("cv/tailored")


def _slug(text: str, max_len: int = 48) -> str:
    """Readable file-name part: words joined by hyphens, no punctuation."""
    cleaned = re.sub(r"[^0-9a-zA-Z]+", "-", text).strip("-")
    return cleaned[:max_len].strip("-") or "unknown"


def _joined_name(name: str) -> str:
    return re.sub(r"[^0-9a-zA-Z]+", "", name) or "CV"


def tailored_filename(vacancy_company: str, vacancy_title: str, person_name: str,
                      today: datetime.date) -> str:
    """YYYYMMDD_Company_Vacancy_PersonName.md — one file per application."""
    return (f"{today.strftime('%Y%m%d')}_{_slug(vacancy_company, 28)}"
            f"_{_slug(vacancy_title)}_{_joined_name(person_name)}.md")


# The page of web/src/app/cv.css, in points: A4 less its margins, 13pt a line.
_PAGE_HEIGHT, _LINE, _LINE_CHARS = 768, 13, 115


def page_fill(markdown: str) -> float:
    """Roughly what part of one page a CV takes: 0.8 leaves a fifth empty."""
    height = 0.0
    for line in markdown.splitlines():
        text = line.strip()
        if not text:
            continue
        if text.startswith("# "):
            height += 25
        elif text.startswith("## "):
            height += 27
        elif text.startswith("### "):
            height += 21
        else:
            height += -(-len(text) // _LINE_CHARS) * _LINE + 3
    return height / _PAGE_HEIGHT


def page_space(profile_text: str) -> str:
    """What to do about the length, told to the writer in plain words."""
    fill = page_fill(profile_text)
    if fill > 0.95:
        return ("The profile fills the page. Trim the least relevant bullets "
                "rather than shortening all of them.")
    # Half of the free lines go to the summary; the PDF enlarges the rest.
    free_lines = (1 - fill) * _PAGE_HEIGHT / _LINE
    words = min(100, round(50 + free_lines / 2 * 16, -1))
    return (f"The profile fills only about {fill:.0%} of the page. Keep every "
            f"section and every bullet, and use the free space for the opening "
            f"summary: write it as one paragraph of about {words:.0f} words aimed "
            f"at this vacancy. Say which of the candidate's sectors, kinds of "
            f"work, tools, languages and results matter for it, using only facts "
            f"from the profile, and no praise such as 'passionate' or 'proven "
            f"track record'. If the profile has no summary, add it as the first "
            f"section, `## Summary`.")


_EMAIL = re.compile(r"(?<![\w.:/\[(+-])[\w.+-]+@[\w-]+\.[\w.-]*\w")
_LINK = re.compile(r"\[([^\]]+)\]\((https?://[^)\s]+)\)")


def with_contact_links(markdown: str, profile: dict) -> str:
    """Make the contact line clickable, whatever the model did with it.

    An address is copied from the profile, never left to the model: it may
    write the label alone, or an address that does not exist.
    """
    head, mark, body = markdown.partition("\n## ")
    for detail in profile.get("contact", {}).get("details", []):
        value = detail if isinstance(detail, str) else str(detail.get("value", ""))
        for label, url in _LINK.findall(value):
            link = f"[{label}]({url})"
            name = re.escape(label)
            head = re.sub(rf"\[{name}\]\([^)]*\)|(?<![\w\[/.]){name}(?![\w\]/.])",
                          lambda _: link, head, count=1, flags=re.I)
    head = _EMAIL.sub(lambda m: f"[{m[0]}](mailto:{m[0]})", head)
    return head + mark + body


def adapt_cv_markdown(vacancy, cfg, profile: dict, llm=None) -> str:
    """Rewrite the profile as a CV aimed at one vacancy.

    Takes the vacancy as an object rather than an id so that it works the same
    whether the posting came from a local cache file or from the database - the
    site and the command line then produce the same document from the same
    prompt, instead of two versions drifting apart.
    """
    profile_text = profile_to_text(profile, cfg)
    messages = ADAPT_PROMPT.format_messages(
        profile=profile_text,
        page_space=page_space(profile_text),
        track=cfg.name,
        section_order=cfg.cv_sections or "as in the profile",
        title=vacancy.title,
        company=vacancy.company,
        description=vacancy.description[:12000],
    )
    reply = llm.invoke(messages) if llm is not None else _invoke_with_fallback(messages)
    return with_contact_links(message_text(reply), profile)


# The CV is the one piece of writing worth the stronger model, but the free
# tier often has no quota left for it (or none at all), and a quota error
# should cost a little quality, not the whole CV. The scoring model is the
# fallback, since that one is known to work for this key.
CV_MODELS = ("gemini-pro-latest", "gemini-flash-latest")


def _invoke_with_fallback(messages):
    from langchain_google_genai import ChatGoogleGenerativeAI

    from src.settings import load_settings
    key = load_settings(required=("GOOGLE_API_KEY",)).google_api_key
    for i, model in enumerate(CV_MODELS):
        try:
            return ChatGoogleGenerativeAI(model=model, google_api_key=key).invoke(messages)
        except Exception as exc:
            if i == len(CV_MODELS) - 1:
                raise
            print(f"{model} failed ({type(exc).__name__}: {str(exc)[:200]}), "
                  f"trying {CV_MODELS[i + 1]}", file=sys.stderr)


def run_adapt_cv(vacancy_id: str, llm=None,
                 out_dir: pathlib.Path = pathlib.Path("output"),
                 today: datetime.date | None = None,
                 profile_path: str = "profile/master_profile.yaml",
                 cv_dir: pathlib.Path = TAILORED_DIR) -> pathlib.Path:
    """Write a vacancy-tailored CV. Master CVs in cv/master/ are never touched."""
    track = vacancy_id.split("-", 1)[0]
    tracks = load_tracks()
    if track not in tracks:
        raise SystemExit(
            f"Cannot infer a known track from id '{vacancy_id}'. "
            f"Known tracks: {sorted(tracks)}.")
    cfg = tracks[track]
    vacancy = load_cached_vacancy(vacancy_id, out_dir / "cache")
    profile = load_profile(profile_path)
    cv_markdown = adapt_cv_markdown(vacancy, cfg, profile, llm)

    today = today or datetime.date.today()
    filename = tailored_filename(vacancy.company, vacancy.title,
                                 profile["contact"]["name"], today)
    out_path = pathlib.Path(cv_dir) / filename
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(cv_markdown, encoding="utf-8")
    return out_path
