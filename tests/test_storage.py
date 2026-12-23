import datetime

import pytest

from src.models import Score, ScoredVacancy, Vacancy
from src.settings import Settings
from src.storage import (connect, finish_run, save_run, save_vacancies,
                         storage_configured)

CONFIGURED = Settings(adzuna_app_id="a", adzuna_app_key="b", google_api_key="c",
                      supabase_url="https://x.supabase.co", supabase_anon_key="k",
                      supabase_email="me@example.com", supabase_password="pw")


class FakeTable:
    def __init__(self, log, name, rows=None):
        self.log, self.name, self.payload, self.filters = log, name, None, {}
        self.rows, self.on_conflict = rows, None

    def select(self, *_):
        return self

    def limit(self, _):
        return self

    def insert(self, payload):
        self.payload = payload
        return self

    def upsert(self, payload, on_conflict=None):
        self.payload = payload
        self.on_conflict = on_conflict
        return self

    def update(self, payload):
        self.payload = payload
        return self

    def eq(self, column, value):
        self.filters[column] = value
        return self

    def execute(self):
        self.log.append((self.name, self.payload, self.filters))
        rows = self.rows if self.rows is not None else [{"id": "run-1"}]

        class Result:
            data = rows
        return Result()


class FakeAuth:
    def __init__(self, ok=True):
        self.ok = ok

    def sign_in_with_password(self, creds):
        if not self.ok:
            raise RuntimeError("Invalid login credentials")

        class Session:
            class user:
                id = "user-1"
        return Session()


class FakeClient:
    def __init__(self, ok=True, rows=None):
        self.log = []
        self.rows = rows
        self.auth = FakeAuth(ok)

    def table(self, name):
        self.table_obj = FakeTable(self.log, name, self.rows)
        return self.table_obj


def vac(url="https://job/1", score=78):
    v = Vacancy(id="energy-0817-01", title="Energy Analyst", company="Acme",
                location="Madrid", url=url, source="jsearch",
                posted=datetime.date(2026, 8, 12), description="d")
    s = None if score is None else Score(score=score, verdict="worth_applying",
                                         matching_points=["m"], gaps=["g"], flags=[])
    return ScoredVacancy(vacancy=v, score=s)


def test_storage_configured():
    assert storage_configured(CONFIGURED)
    assert not storage_configured(CONFIGURED.model_copy(update={"supabase_url": ""}))


def test_connect_returns_none_when_not_configured():
    assert connect(CONFIGURED.model_copy(update={"supabase_email": ""})) is None


def test_connect_signs_in():
    client = FakeClient()
    assert connect(CONFIGURED, client_factory=lambda url, key: client) is client


def test_connect_reports_bad_credentials():
    with pytest.raises(SystemExit) as exc:
        connect(CONFIGURED, client_factory=lambda url, key: FakeClient(ok=False))
    assert "SUPABASE_EMAIL" in str(exc.value)


def test_save_run_returns_id():
    client = FakeClient()
    run_id = save_run(client, "user-1", "energy", 14, 30, {"title": 3}, ["adzuna: 500"])
    assert run_id == "run-1"
    table, payload, _ = client.log[0]
    assert table == "runs"
    assert payload["user_id"] == "user-1" and payload["track"] == "energy"
    assert payload["dropped"] == {"title": 3}


def test_save_vacancies_maps_fields():
    client = FakeClient()
    written = save_vacancies(client, "user-1", "run-1", "energy", [vac(), vac("https://job/2", None)])
    assert written == 2
    table, payload, _ = client.log[0]
    assert table == "vacancies"
    first, second = payload
    assert first["ref"] == "energy-0817-01" and first["score"] == 78
    assert first["verdict"] == "worth_applying" and first["posted"] == "2026-08-12"
    assert second["score"] is None and second["verdict"] is None


class RefusingTable(FakeTable):
    """Refuses any write that contains the row at the address https://bad."""
    def execute(self):
        if any(row["url"] == "https://bad" for row in self.payload):
            raise RuntimeError("refused")
        return super().execute()


def test_one_bad_row_does_not_lose_the_others():
    client = FakeClient()
    client.table = lambda name: RefusingTable(client.log, name)
    errors: list[str] = []
    saved = save_vacancies(client, "user-1", "run-1", "energy",
                           [vac("https://job/1"), vac("https://bad"), vac("https://job/2")],
                           errors)
    assert saved == 2
    assert [p[0]["url"] for _, p, _ in client.log] == ["https://job/1", "https://job/2"]
    assert len(errors) == 1 and "refused" in errors[0]


def test_null_characters_are_dropped():
    client = FakeClient()
    item = vac()
    item.vacancy.description = "a\x00b"
    save_vacancies(client, "user-1", "run-1", "energy", [item])
    assert client.log[0][1][0]["description"] == "ab"


def test_finish_run_sets_status():
    client = FakeClient()
    finish_run(client, "run-1", status="done")
    table, payload, filters = client.log[0]
    assert table == "runs" and payload["status"] == "done"
    assert payload["finished_at"] and filters == {"id": "run-1"}


def test_save_tracks_publishes_the_yaml_file():
    from src.config import load_tracks
    from src.storage import save_tracks

    client = FakeClient()
    written = save_tracks(client, "user-1", load_tracks())
    assert written == 2
    table, payload, _ = client.log[0]
    assert table == "tracks"
    energy = next(row for row in payload if row["name"] == "energy")
    assert energy["user_id"] == "user-1" and energy["label"] == "Energy"
    # the body is one YAML block, so the form can read every filter back
    assert energy["data"]["filters"]["locations"] == ["madrid"]
    assert "name" not in energy["data"]   # it is the column, not the body


def test_save_tracks_with_nothing_to_publish():
    from src.storage import save_tracks
    client = FakeClient()
    assert save_tracks(client, "user-1", {}) == 0
    assert client.log == []


# ------------------------------------------------------ the profile in the database --

SAMPLE_PROFILE = {
    "contact": {"name": "Alex Rivera", "details": ["alex@example.com"]},
    "headline": "Analyst",
    "sections": [{"label": "Skills", "items": ["Python"]}],
}


def test_save_profile_upserts_on_name():
    from src.storage import save_profile

    client = FakeClient()
    save_profile(client, "user-1", SAMPLE_PROFILE, name="master")
    table, payload, _ = client.log[0]
    assert table == "profiles"
    assert payload["user_id"] == "user-1" and payload["name"] == "master"
    assert payload["data"]["contact"]["name"] == "Alex Rivera"
    # a second upload replaces the profile rather than adding a duplicate
    assert client.table_obj.on_conflict == "user_id,name"


def test_load_db_profile_returns_the_stored_body():
    from src.storage import load_db_profile

    client = FakeClient(rows=[{"data": SAMPLE_PROFILE}])
    assert load_db_profile(client, "user-1")["contact"]["name"] == "Alex Rivera"


def test_load_db_profile_when_nothing_uploaded_yet():
    from src.storage import load_db_profile

    assert load_db_profile(FakeClient(rows=[]), "user-1") is None
