"""Two colleges on one installation: neither can see, use or change the other."""
from __future__ import annotations

import re
from unittest import mock

from app.main import app as fastapi_app
from app.tests.test_runner import (
    TestingSessionLocal, auth_headers, login_token, seed_minimal, suite, test,
)

SIGN_UP = {"college": "Northgate", "name": "Ada Brook", "email": "ada@northgate.edu",
           "password": "pass-1234"}


def _other_college(client, **extra) -> dict:
    r = client.post("/auth/sign-up", json={**SIGN_UP, **extra})
    assert r.status_code == 201, r.text
    return auth_headers(r.json()["access_token"])


def _everything(college: int) -> dict[str, list]:
    """All rows of one college, to compare before and after."""
    from sqlalchemy import select
    from app.services.college_service import owned_models
    db = TestingSessionLocal()
    db.info["college"] = college
    try:
        return {m.__tablename__: [
                    tuple(getattr(r, c.key) for c in m.__mapper__.column_attrs)
                    for r in db.scalars(select(m).order_by(*m.__mapper__.primary_key))]
                for m in owned_models() if m.__tablename__ != "audit_logs"}
    finally:
        db.close()


def _busy_college(client) -> tuple[dict, dict]:
    """College 1 with a published plan, an override, a blackout and the rest."""
    ids = seed_minimal()
    headers = auth_headers(login_token(client))
    batch = client.post("/batches/", headers=headers,
                        json={"academic_year": "2025-26", "options": 1})
    assert batch.status_code in (201, 202), batch.text
    r = client.post(f"/batches/{batch.json()['id']}/publish", headers=headers,
                    json={"option": 1})
    assert r.status_code == 200, r.text
    r = client.post("/blackouts/", headers=headers, json={
        "room_id": ids["classroom"], "day_of_week": 4, "slot_number": 5,
        "reason": "Exam hall"})
    assert r.status_code == 201, r.text
    return ids, headers


@suite("Colleges: kept apart")
def _apart(s):
    @test("no address gives, takes or changes another college's rows")
    def t_every_route(client):
        _ids, owner = _busy_college(client)
        other = _other_college(client)
        before = _everything(1)
        # Every id in the first college is small, so 1..3 hit its rows.
        tried = answered = 0
        for path, operations in fastapi_app.openapi()["paths"].items():
            if "{" not in path or path.startswith("/api/v1") or "/auth/join" in path:
                continue
            for method in operations:
                for n in ("1", "2", "3"):
                    url = re.sub(r"\{[^}]*\}", n, path)
                    # Address of an account: 2 is the other college's own.
                    if path.startswith("/auth/users") and n == "2":
                        continue
                    for body in ({}, {"option": 1}, {"name": "Taken"}):
                        r = client.request(method.upper(), url, headers=other, json=body)
                        tried += 1
                        if r.status_code < 300 and r.content not in (b"[]", b"{}"):
                            text = r.text
                            assert "Test profile" not in text and "Alice" not in text, (
                                method, url, text[:300])
                            answered += 1
                        assert r.status_code < 500, (method, url, r.text)
        assert tried > 100, tried
        assert _everything(1) == before, "the first college's data changed"
        assert client.get("/faculty/", headers=owner).json()

    @test("lists, exports, search and settings only hold the caller's college")
    def t_lists(client):
        _busy_college(client)
        other = _other_college(client)
        for path, operations in fastapi_app.openapi()["paths"].items():
            if "get" not in operations or "{" in path or path in ("/health",):
                continue
            r = client.get(path, headers=other)
            for theirs in ("Test profile", "Alice", "CS-A", "Test College", "admin@"):
                assert theirs not in r.text, (path, r.text[:300])
        assert client.get("/college/", headers=other).json()["name"] == "Northgate"

    @test("a row cannot point into another college")
    def t_references(client):
        from sqlalchemy import select
        from app.models.profiles import ProfileResource
        ids, _owner = _busy_college(client)
        other = _other_college(client)
        # Same codes as the first college: allowed, they are different colleges.
        room = client.post("/rooms/", headers=other, json={
            "name": "R1", "room_code": "R1", "room_type": "CLASSROOM",
            "capacity": 50, "building": "A"})
        assert room.status_code == 201, room.text
        group = client.post("/groups/", headers=other, json={
            "name": "N-1", "group_type": "DIVISION", "department": "CS",
            "year": 1, "semester": 1, "strength": 40})
        assert group.status_code == 201, group.text
        mine = group.json()["id"]
        attempts = [
            ("/assignments/", {"subject_id": ids["subject"], "group_id": mine,
                               "faculty_id": ids["faculty"], "weekly_hours": 2}),
            ("/blackouts/", {"room_id": ids["classroom"], "day_of_week": 1,
                             "slot_number": 1, "reason": "x"}),
            ("/faculty_availability/", {"faculty_id": ids["faculty"], "day_of_week": 1,
                                        "slot_number": 1, "is_available": False}),
            ("/generate/", {"profile_id": ids["profile"], "academic_year": "2025-26",
                            "timetable_type": "CLASS", "instances_requested": 1}),
            ("/batches/", {"academic_year": "2025-26", "options": 1,
                           "profile_ids": [ids["profile"]]}),
        ]
        for path, body in attempts:
            r = client.post(path, headers=other, json=body)
            assert 400 <= r.status_code < 500, (path, r.status_code, r.text)
        r = client.patch(f"/groups/{mine}", headers=other,
                         json={"home_room_id": ids["classroom"]})
        assert r.status_code in (404, 405, 422), r.text
        # A class setup lists its people by plain number, without a foreign key.
        setup = client.post("/profiles/", headers=other, json={
            "name": "Mine", "scope_type": "DIVISION", "academic_year": "2025-26",
            "semester": 1, "department": "CS"})
        assert setup.status_code == 201, setup.text
        r = client.post(f"/profiles/{setup.json()['id']}/resources", headers=other,
                        json={"resource_type": "FACULTY", "resource_id": ids["faculty"]})
        db = TestingSessionLocal()
        db.info["college"] = 2
        try:
            assert r.status_code >= 400 or not db.scalars(select(ProfileResource)).all(), r.text
        finally:
            db.close()

    @test("a session nobody assigned reads and writes nothing")
    def t_closed(client):
        from sqlalchemy import select
        import app.database as database
        from app.models.rooms import Room
        from app.tenancy import NoCollege
        seed_minimal()
        for use in (lambda db: db.scalars(select(Room)).all(),
                    lambda db: db.query(Room).all(),
                    lambda db: db.get(Room, 1),
                    lambda db: db.execute(Room.__table__.select()),
                    lambda db: db.execute(Room.__table__.delete()),
                    lambda db: (db.add(Room(name="x", room_code="x", capacity=1)), db.flush())):
            db = database.SessionLocal()
            try:
                use(db)
            except NoCollege:
                continue
            finally:
                db.close()
            raise AssertionError("ran without a college")

    return [t_every_route, t_lists, t_references, t_closed]


@suite("Colleges: signing up, joining, leaving")
def _life(s):
    @test("a new college has its rules and one administrator, and can close sign-up")
    def t_sign_up(client):
        from app.config import settings
        seed_minimal()
        other = _other_college(client)
        me = client.get("/auth/me", headers=other).json()
        assert (me["role"], me["college"], me["email_confirmed"]) == ("admin", "Northgate", True)
        assert len(client.get("/auth/users", headers=other).json()) == 1
        assert client.get("/faculty/", headers=other).json() == []
        rules = client.get("/constraints/hard", headers=other)
        assert rules.status_code != 200 or rules.json(), rules.text
        r = client.post("/auth/sign-up", json={**SIGN_UP, "email": "ADA@northgate.edu"})
        assert r.status_code == 409, r.text
        settings.SIGN_UP = "closed"
        try:
            assert client.get("/auth/options").json()["sign_up"] is False
            r = client.post("/auth/sign-up", json={**SIGN_UP, "email": "b@b.com"})
            assert r.status_code == 403, r.text
        finally:
            settings.SIGN_UP = "open"

    @test("the sample college fills an empty one and can be planned")
    def t_sample(client):
        seed_minimal()
        other = _other_college(client, sample=True)
        assert len(client.get("/profiles/", headers=other).json()) == 18
        assert client.post("/college/sample", headers=other).status_code == 409
        r = client.post("/batches/", headers=other, json={"academic_year": "2026-27", "options": 1})
        batch = client.get(f"/batches/{r.json()['id']}", headers=other).json()
        assert batch["status"] == "COMPLETED", batch

    @test("a replaced student link stops working")
    def t_link(client):
        seed_minimal()
        headers = auth_headers(login_token(client))
        new = client.post("/college/join-code", headers=headers).json()["join_code"]
        assert client.get("/auth/join/TESTCODE22").status_code == 404
        assert client.get(f"/auth/join/{new}").status_code == 200

    @test("the export holds everything and no password")
    def t_export(client):
        _busy_college(client)
        _other_college(client)
        headers = auth_headers(login_token(client))
        r = client.get("/college/export", headers=headers)
        assert r.status_code == 200 and "attachment" in r.headers["content-disposition"]
        tables = r.json()["tables"]
        assert tables["faculty"][0]["name"] == "Alice" and tables["timetable_slots"]
        assert "password" not in tables["admins"][0] and "$2b$" not in r.text
        assert "northgate" not in r.text.lower()

    @test("deleting a college needs its name and a password, and removes only it")
    def t_delete(client):
        _busy_college(client)
        other = _other_college(client, sample=True)
        headers = auth_headers(login_token(client))
        before = _everything(2)
        for body in ({"name": "Northgate", "password": "admin123"},
                     {"name": "Test College", "password": "wrong"}):
            assert client.request("DELETE", "/college/", headers=headers,
                                  json=body).status_code == 400
        assert _everything(1)["faculty"]
        r = client.request("DELETE", "/college/", headers=headers,
                           json={"name": "Test College", "password": "admin123"})
        assert r.status_code == 204, r.text
        assert not any(_everything(1).values()), "rows were left behind"
        assert _everything(2) == before
        assert client.get("/auth/me", headers=headers).status_code == 401
        assert client.get("/auth/me", headers=other).status_code == 200

    @test("an account can delete itself, except the last administrator")
    def t_leave(client):
        seed_minimal()
        headers = auth_headers(login_token(client))
        r = client.request("DELETE", "/auth/me", headers=headers, json={"password": "admin123"})
        assert r.status_code == 409, r.text
        joined = client.post("/auth/join", json={
            "code": "TESTCODE22", "name": "S", "email": "s@s.com", "password": "pass1234"})
        student = auth_headers(joined.json()["access_token"])
        assert client.request("DELETE", "/auth/me", headers=student,
                              json={"password": "no"}).status_code == 400
        assert client.request("DELETE", "/auth/me", headers=student,
                              json={"password": "pass1234"}).status_code == 204
        assert client.get("/auth/me", headers=student).status_code == 401
        from app.models.audit import AuditLog
        from app.tests.test_runner import TestingSessionLocal
        with TestingSessionLocal() as db:
            left = db.query(AuditLog).filter_by(path="/auth/me", status_code=204).one()
            assert left.admin_id is None

    @test("a shared installation can limit plans and records per college")
    def t_limits(client):
        from app.config import settings
        seed_minimal()
        headers = auth_headers(login_token(client))
        settings.PLANS_PER_DAY, settings.MAX_RECORDS = 1, 2
        try:
            plan = {"academic_year": "2025-26", "options": 1}
            assert client.post("/batches/", headers=headers, json=plan).status_code in (201, 202)
            assert client.post("/batches/", headers=headers, json=plan).status_code == 429
            r = client.post("/rooms/", headers=headers, json={
                "name": "R9", "room_code": "R9", "room_type": "CLASSROOM",
                "capacity": 50, "building": "A"})
            assert r.status_code == 403 and "2 records" in r.json()["detail"], r.text
            # Another college has its own allowance.
            other = _other_college(client)
            r = client.post("/rooms/", headers=other, json={
                "name": "R9", "room_code": "R9", "room_type": "CLASSROOM",
                "capacity": 50, "building": "A"})
            assert r.status_code == 201, r.text
        finally:
            settings.PLANS_PER_DAY = settings.MAX_RECORDS = 0

    return [t_sign_up, t_sample, t_link, t_export, t_delete, t_leave, t_limits]


@suite("Colleges: forgotten passwords")
def _mail(s):
    @test("a link from the email sets a new password once and ends old sign-ins")
    def t_reset(client):
        from app.config import settings
        from app.services import account_mail
        seed_minimal()
        old = _other_college(client)
        # Without a mail server the answer is the same, and nothing is sent.
        assert client.post("/auth/forgot-password", json={"email": SIGN_UP["email"]}).status_code == 202
        sent = []
        settings.SMTP_HOST, settings.SMTP_FROM, settings.WEB_URL = "mail.test", "weft@w.com", "https://w.test"
        try:
            with mock.patch.object(account_mail, "deliver", side_effect=sent.append):
                known = client.post("/auth/forgot-password", json={"email": "ADA@northgate.edu"})
                nobody = client.post("/auth/forgot-password", json={"email": "no@one.com"})
                assert (known.status_code, known.text) == (nobody.status_code, nobody.text)
                assert len(sent) == 1 and sent[0]["To"] == SIGN_UP["email"]
                # Where the mail goes out first, an unknown address waits as long.
                settings.VERCEL = True
                with mock.patch("app.router.auth.time.sleep") as wait:
                    client.post("/auth/forgot-password", json={"email": "no@one.com"})
                assert wait.call_args[0][0] > 2
                settings.VERCEL = False
                plain, html = (sent[0].get_body((kind,)).get_content() for kind in ("plain", "html"))
                token = re.search(r"https://w\.test/new-password#(\S+)", plain)[1]
                assert f'href="https://w.test/new-password#{token}"' in html
                assert client.get("/auth/me", headers=auth_headers(token)).status_code == 401
                assert client.post("/auth/confirm-email", json={"token": token}).status_code == 400
                assert client.get("/auth/me", headers=old).json()["email_confirmed"] is False
                body = {"token": token, "password": "brand-new-1"}
                r = client.post("/auth/new-password", json=body)
                assert r.status_code == 200, r.text
                assert client.post("/auth/new-password", json=body).status_code == 400
                assert client.get("/auth/me", headers=old).status_code == 401
                new = auth_headers(r.json()["access_token"])
                assert client.get("/auth/me", headers=new).json()["email_confirmed"] is True
                assert "was changed" in sent[-1]["Subject"] and sent[-1]["To"] == SIGN_UP["email"]

                joined = client.post("/auth/join", json={
                    "code": "TESTCODE22", "name": "S", "email": "s@s.com",
                    "password": "pass1234"})
                student = auth_headers(joined.json()["access_token"])
                token = re.search(r"/confirm-email#(\S+)", sent[-1].get_body(("plain",)).get_content())[1]
                assert client.post("/auth/confirm-email", json={"token": token}).status_code == 200
                assert client.get("/auth/me", headers=student).json()["email_confirmed"] is True
        finally:
            settings.SMTP_HOST = settings.SMTP_FROM = settings.WEB_URL = ""

    return [t_reset]
