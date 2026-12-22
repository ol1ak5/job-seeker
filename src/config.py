from typing import Literal

import yaml
from pydantic import BaseModel


class TrackFilters(BaseModel):
    title_include: list[str] = []
    domain_include: list[str] = []
    title_exclude: list[str] = []
    function_exclude: list[str] = []
    max_years_experience: int | None = None
    locations: list[str] = []
    # Countries or regions where the candidate may already work. Empty means
    # the check is off; nothing is inferred from the CV.
    authorised_in: list[str] = []
    allow_remote: bool = True
    remote_terms: list[str] = []
    max_per_company: int = 5


class TrackConfig(BaseModel):
    # Everything but the name is optional: a track created through the website
    # starts as a name and a city, and is filled in over time.
    name: str
    adzuna_country: str = ""
    queries: list[str] = []
    scoring_guidance: str = ""
    cv_sections: str = ""
    filters: TrackFilters = TrackFilters()
    tavily_queries: list[str] = []
    jsearch_queries: list[str] = []
    jsearch_country: str = ""
    master_cv: str = ""


class WatchlistEntry(BaseModel):
    company: str
    ats: Literal["greenhouse", "lever", "ashby"]
    board_token: str
    tracks: list[str]


def load_tracks(path: str = "config/tracks.yaml") -> dict[str, TrackConfig]:
    """The tracks in force right now: the user's saved ones, else the YAML file.

    Four places inside the search graph ask for the configuration while a run is
    in progress. Rather than thread the signed-in user through all of them, the
    CLI installs that user's tracks once at startup with `use_tracks`, and every
    later call here sees them.
    """
    if _INSTALLED is not None:
        return _INSTALLED
    return read_tracks_file(path)


def read_tracks_file(path: str = "config/tracks.yaml") -> dict[str, TrackConfig]:
    """The YAML file itself, whatever else has been installed."""
    with open(path) as f:
        raw = yaml.safe_load(f) or {}
    return {name: TrackConfig(name=name, **cfg) for name, cfg in raw.items()}


# Set by use_tracks() for the length of one CLI run; None means "read the file".
_INSTALLED: dict[str, TrackConfig] | None = None


def use_tracks(tracks: dict[str, TrackConfig]) -> None:
    """Make these tracks the answer to every later load_tracks() call."""
    global _INSTALLED
    _INSTALLED = tracks


def reset_tracks() -> None:
    global _INSTALLED
    _INSTALLED = None


def track_from_row(row: dict) -> TrackConfig:
    """Turn one `tracks` row into the model the rest of the code already uses.

    The jsonb `data` column holds exactly what one YAML block holds, so the
    website and the local file produce identical objects downstream.
    """
    return with_source_queries(TrackConfig(name=row["name"], **(row.get("data") or {})))


# JSearch and Tavily have small monthly allowances, and every page Tavily finds
# costs a model call, so a search uses only its first few titles there.
MAX_DERIVED_QUERIES = 3


def with_source_queries(cfg: TrackConfig) -> TrackConfig:
    """Give JSearch and Tavily something to look for.

    The website asks for job titles once and stores them as `queries`, which
    only Adzuna reads. Without this the other two sources are silently skipped.
    Queries written for a source by hand are left alone.
    """
    titles = cfg.queries[:MAX_DERIVED_QUERIES]
    city = cfg.filters.locations[0] if cfg.filters.locations else ""
    update: dict[str, object] = {}
    if not cfg.jsearch_queries:
        update["jsearch_queries"] = [f"{t} in {city}" if city else t for t in titles]
        update["jsearch_country"] = cfg.jsearch_country or cfg.adzuna_country
    if not cfg.tavily_queries:
        place = city or cfg.adzuna_country.upper()
        update["tavily_queries"] = [f"{t} jobs {place}".strip() for t in titles]
    return cfg.model_copy(update=update)


def load_db_tracks(client, user_id: str) -> dict[str, TrackConfig]:
    """The tracks this user saved on the website. Empty dict if they saved none."""
    result = (client.table("tracks")
              .select("name, data")
              .eq("user_id", user_id)
              .eq("enabled", True)
              .execute())
    return {row["name"]: track_from_row(row) for row in (result.data or [])}


def load_watchlist(path: str = "config/watchlist.yaml") -> list[WatchlistEntry]:
    with open(path) as f:
        raw = yaml.safe_load(f) or []
    return [WatchlistEntry(**e) for e in raw]
