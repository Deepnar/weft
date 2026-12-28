"""Access control: the role table, live roles, limits and startup checks."""
from app import database
from app.config import Settings, check_settings, settings
from app.models.admin import Admin
from app.models.audit import AuditLog
from app.models.profiles import ProfileResource
from app.services import rate_limit
from app.tests.conftest import (
    TestingSessionLocal, auth_headers, create_admin, login_token, reset_db,
)
from app.tests.test_runner import seed_minimal, suite, test
from app.tests.test_security import _provision
from app.utils.access import Unlisted, allowed_roles


def _fresh(client):
    reset_db()
    create_admin()
    return auth_headers(login_token(client))


def _user_id(email):
    db = TestingSessionLocal()
    try:
        return db.query(Admin).filter_by(email=email).one().id
    finally:
        db.close()


class _Limits:
    """Switch the limits on with empty counters, and off again."""

    def __enter__(self):
        rate_limit.reset()
        settings.RATE_LIMIT_ENABLED = True

    def __exit__(self, *_exc):
        settings.RATE_LIMIT_ENABLED = False
        rate_limit.reset()


def _refuses(**values) -> bool:
    try:
        check_settings(Settings(_env_file=None, DB_USER="u", DB_PASSWORD="p",
                                DB_NAME="d", **values))
    except RuntimeError:
        return True
    return False


@suite("Security: who may call what")
def _access(s):
    @test("every route is covered by the role table")
    def t_covered(client):
        from app.main import app
        missing = []
        for path in app.openapi()["paths"]:
            try:
                allowed_roles(path)
            except Unlisted:
                missing.append(path)
        assert not missing, missing

    @test("a route nobody listed is refused even to an admin")
    def t_unlisted(client):
        from app.main import app
        headers = _fresh(client)
        app.add_api_route("/__unlisted__", lambda: "open", methods=["GET"])
        try:
            assert client.get("/__unlisted__", headers=headers).status_code == 404
            assert client.get("/__unlisted__").status_code == 401
        finally:
            app.router.routes[:] = [r for r in app.router.routes
                                    if getattr(r, "path", None) != "/__unlisted__"]

    @test("the /auth/ prefix no longer makes a route public")
    def t_auth_prefix(client):
        _fresh(client)
        for path in ("/auth/users", "/auth/me", "/auth/anything", "//auth/login"):
            assert client.get(path).status_code == 401, path

    @test("interactive docs open without a token when enabled, else need one")
    def t_docs(client):
        assert client.get("/docs").status_code == 200
        settings.SHOW_DOCS = False
        try:
            assert client.get("/docs").status_code == 401
        finally:
            settings.SHOW_DOCS = True

    @test("a demotion or a switched-off account applies to tokens already issued")
    def t_live_role(client):
        admin = _fresh(client)
        hod = _provision(client, "hod@x.com", "hod")
        uid = _user_id("hod@x.com")
        assert client.get("/rooms/", headers=hod).status_code == 200
        r = client.patch(f"/auth/users/{uid}", headers=admin, json={"role": "student"})
        assert r.status_code == 200 and r.json()["role"] == "student", r.text
        assert client.get("/rooms/", headers=hod).status_code == 403
        client.patch(f"/auth/users/{uid}", headers=admin, json={"is_active": False})
        assert client.get("/auth/me", headers=hod).status_code == 401
        r = client.post("/auth/login", json={"email": "hod@x.com", "password": "pass1234"})
        assert r.status_code == 403, r.text

    @test("a changed password ends the sessions opened with the old one")
    def t_password(client):
        _fresh(client)
        teacher = _provision(client, "t@x.com", "teacher")
        body = {"current_password": "wrong", "new_password": "brand-new-1"}
        assert client.post("/auth/password", headers=teacher, json=body).status_code == 400
        body["current_password"] = "pass1234"
        r = client.post("/auth/password", headers=teacher, json=body)
        assert r.status_code == 200, r.text
        assert client.get("/auth/me", headers=teacher).status_code == 401
        renewed = auth_headers(r.json()["access_token"])
        assert client.get("/auth/me", headers=renewed).status_code == 200

    @test("an admin cannot lock themselves out")
    def t_self(client):
        admin = _fresh(client)
        uid = _user_id("admin@example.com")
        for change in ({"role": "student"}, {"is_active": False}):
            r = client.patch(f"/auth/users/{uid}", headers=admin, json=change)
            assert r.status_code == 400, r.text
        assert client.get("/auth/users", headers=admin).json()[0]["role"] == "admin"

    @test("creating a user without a role is an error, not an admin")
    def t_role_required(client):
        r = client.post("/auth/users", headers=_fresh(client), json={
            "name": "N", "email": "n@x.com", "password": "pass1234"})
        assert r.status_code == 422, r.text

    @test("one session serves the middleware and the endpoint, and is closed")
    def t_one_session(client):
        headers = _fresh(client)
        opened, real = [], database.SessionLocal

        def counting():
            session = real()
            closes = []
            close = session.close
            session.close = lambda: (closes.append(1), close())
            opened.append(closes)
            return session

        import app.main as main
        database.SessionLocal = main.SessionLocal = counting
        try:
            assert client.get("/rooms/", headers=headers).status_code == 200
            assert client.get("/rooms/", headers=auth_headers("junk")).status_code == 401
        finally:
            database.SessionLocal = main.SessionLocal = real
        assert len(opened) == 2, opened       # one per request
        assert all(closes for closes in opened), opened

    return [t_covered, t_unlisted, t_auth_prefix, t_docs, t_live_role, t_password,
            t_self, t_role_required, t_one_session]


@suite("Security: limits, startup and reset")
def _limits(s):
    @test("login attempts are limited without Redis")
    def t_no_redis(client):
        _fresh(client)
        bad = {"email": "nobody@x.com", "password": "wrong"}
        with _Limits():
            codes = [client.post("/auth/login", json=bad).status_code for _ in range(7)]
        assert codes == [403] * 5 + [429] * 2, codes

    @test("correct sign-ins do not use up a shared address")
    def t_shared(client):
        _fresh(client)
        good = {"email": "admin@example.com", "password": "admin123"}
        with _Limits():
            codes = [client.post("/auth/login", json=good).status_code for _ in range(12)]
            assert codes == [200] * 12, codes
            bad = {**good, "password": "wrong"}
            codes = [client.post("/auth/login", json=bad).status_code for _ in range(6)]
        assert codes == [403] * 5 + [429], codes

    @test("the visitor's address comes from Vercel's header only on Vercel")
    def t_vercel(client):
        from app.router import auth
        _fresh(client)
        bad = {"email": "admin@example.com", "password": "wrong"}

        def codes():
            return [client.post("/auth/login", json=bad, headers={
                "x-vercel-forwarded-for": f"203.0.113.{n}"}).status_code for n in range(6)]

        with _Limits():
            assert codes()[-1] == 429, "a caller escaped the limit with a header"
        _fresh(client)
        auth.settings.VERCEL = True
        try:
            with _Limits():
                assert codes() == [403] * 6
        finally:
            auth.settings.VERCEL = False

    @test("an account is protected against guesses from many addresses")
    def t_account(client):
        _fresh(client)
        with _Limits():
            for _ in range(10):
                assert rate_limit.allow("account", "admin@example.com", 10, 900)
            r = client.post("/auth/login", json={
                "email": "Admin@Example.com", "password": "admin123"})
        assert r.status_code == 429 and "this account" in r.json()["detail"], r.text

    @test("startup refuses open CORS and a known key in production")
    def t_startup(client):
        good = "k" * 40
        example = "your-strong-random-secret-key-here-change-in-production"
        assert _refuses(SECRET_KEY=good, CORS_ORIGINS="https://a.com, *")
        assert _refuses(SECRET_KEY=example, ENV="production")
        assert _refuses(SECRET_KEY="short", ENV="production")
        assert not _refuses(SECRET_KEY="short", ENV="development")
        assert not _refuses(SECRET_KEY=good, ENV="production")

    @test("a reset needs the typed phrase and records who began it")
    def t_reset(client):
        ids = seed_minimal()
        headers = auth_headers(login_token(client))
        body = {"reset_type": "FULL_YEAR", "academic_year": "2025-26"}

        def left(model):
            db = TestingSessionLocal()
            try:
                return db.query(model).count()
            finally:
                db.close()

        before = left(ProfileResource)
        assert before
        for confirm in ({}, {"confirm": "RESET"}, {"confirm": "RESET 2024-25"}):
            r = client.post("/reset/", headers=headers, json={**body, **confirm})
            assert r.status_code == 400 and "RESET 2025-26" in r.json()["detail"], r.text
        assert left(ProfileResource) == before
        r = client.post("/reset/", headers=headers,
                        json={**body, "confirm": "RESET 2025-26"})
        assert r.status_code == 200, r.text
        assert r.json()["profiles_cleared"] == [ids["profile"]]
        db = TestingSessionLocal()
        try:
            rows = db.query(AuditLog).filter_by(path="/reset/").order_by(AuditLog.id).all()
            assert [r.status_code for r in rows] == [400, 400, 400, 102, 200]
            assert rows[3].admin_id is not None
        finally:
            db.close()

    @test("a public demo lets strangers plan, and closes everything else")
    def t_public_demo(client):
        from app.config import settings
        from app.router import batches
        from app.utils.access import closed_in_demo
        headers = _fresh(client)
        settings.PUBLIC_DEMO, was = True, batches._DEMO_PLANS_PER_HOUR
        try:
            for method, path in (("post", "/auth/register"), ("post", "/auth/users"),
                                 ("patch", "/auth/users/1"), ("post", "/auth/password"),
                                 ("post", "/rooms/"), ("post", "/api/v1/rooms/"),
                                 ("put", "/settings/"), ("post", "/import/rooms"),
                                 ("post", "/reset/"), ("post", "/generate/")):
                r = client.request(method, path, headers=headers, json={})
                assert r.status_code == 403 and "demo" in r.json()["detail"], (path, r.text)
            assert client.get("/rooms/", headers=headers).status_code == 200
            assert login_token(client)
            for path in ("/batches/", "/api/v1/instances/1/publish", "/notifications/read-all"):
                assert not closed_in_demo(path), path
            batches._DEMO_PLANS_PER_HOUR = 0
            r = client.post("/batches/", headers=headers,
                            json={"academic_year": "2025-26", "options": 1})
            assert r.status_code == 429, r.text
        finally:
            settings.PUBLIC_DEMO, batches._DEMO_PLANS_PER_HOUR = False, was

    @test("only tokens signed here, with an end, are accepted")
    def t_tokens(client):
        import jwt
        from datetime import datetime, timedelta, timezone
        from app.config import settings
        _fresh(client)
        good = jwt.decode(login_token(client), settings.SECRET_KEY, algorithms=["HS256"])
        soon = datetime.now(timezone.utc) + timedelta(hours=1)
        forged = {
            "unsigned": jwt.encode(good, None, algorithm="none"),
            "other key": jwt.encode(good, "k" * 40, algorithm="HS256"),
            "no end": jwt.encode({k: v for k, v in good.items() if k != "exp"},
                                 settings.SECRET_KEY, algorithm="HS256"),
            "expired": jwt.encode({**good, "exp": soon - timedelta(hours=2)},
                                  settings.SECRET_KEY, algorithm="HS256"),
            "no password stamp": jwt.encode({"admin_id": good["admin_id"], "exp": soon},
                                            settings.SECRET_KEY, algorithm="HS256"),
        }
        for name, token in forged.items():
            r = client.get("/auth/me", headers=auth_headers(token))
            assert r.status_code == 401, name

    @test("a body larger than any upload is refused")
    def t_body(client):
        r = client.post("/auth/login", content=b"x" * (11 * 1024 * 1024 + 1))
        assert r.status_code == 413, r.status_code

    @test("a file that is not CSV is refused with a reason")
    def t_not_csv(client):
        headers = _fresh(client)
        for content in (b"\x00\xff\xfe" * 100, "name\nM\u00fcller".encode("latin-1")):
            r = client.post("/import/rooms", headers=headers,
                            files={"file": ("rooms.csv", content, "text/csv")})
            assert r.status_code == 400 and "CSV" in r.json()["detail"], r.text

    return [t_no_redis, t_shared, t_vercel, t_account, t_startup, t_reset,
            t_public_demo, t_tokens, t_body, t_not_csv]
