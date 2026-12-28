"""Timetables as people read them: viewer, overview, portal exports, PDF."""
from app.models.admin import Admin, AdminRole
from app.models.faculty import Faculty
from app.tests.conftest import TestingSessionLocal, auth_headers, login_token
from app.tests.test_batches import _share, _start
from app.tests.test_runner import seed_two_profiles, suite, test
from app.utils.auth import hash_password


def _published_pair(client):
    """Two classes sharing one teacher, planned together and published."""
    ids = seed_two_profiles()
    _share(ids)
    headers = auth_headers(login_token(client))
    batch = _start(client, headers).json()["id"]
    r = client.post(f"/batches/{batch}/publish", headers=headers, json={"option": 1})
    assert r.status_code == 200, r.text
    return ids, headers, r.json()


@suite("Views: names, overview, exports")
def _views(s):
    @test("one request returns a timetable with names, grid and options")
    def t_view(client):
        _ids, headers, batch = _published_pair(client)
        division = batch["options"][0]["divisions"][0]
        r = client.get(f"/instances/{division['instance_id']}/view", headers=headers)
        assert r.status_code == 200, r.text
        view = r.json()
        assert view["instance"]["class_label"] == division["name"]
        assert view["batch_id"] == batch["id"]
        assert [o["id"] for o in view["options"]] == [division["instance_id"]]
        assert view["grid"]["rows"] and view["sessions"]
        for session in view["sessions"]:
            assert session["subject_name"] and session["faculty_name"], session
            assert session["room_code"] and session["group_name"], session
        assert client.get("/instances/999/view", headers=headers).status_code == 404

    @test("moving a lesson by hand updates the measurements")
    def t_remeasure(client):
        ids = seed_two_profiles()
        _share(ids)
        headers = auth_headers(login_token(client))
        batch = _start(client, headers).json()["id"]
        division = client.get(f"/batches/{batch}", headers=headers).json()[
            "options"][0]["divisions"][0]
        path = f"/instances/{division['instance_id']}"
        view = client.get(f"{path}/view", headers=headers).json()
        slots = [r["slot"] for r in view["grid"]["rows"] if r["slot"] is not None]
        end = {r["slot"]: r["end"][:5] for r in view["grid"]["rows"]}[slots[-1]]
        finish = lambda v: next(i["value"] for i in v["instance"]["quality"]["items"]
                                if i["key"] == "latest_finish")
        assert finish(view) != end, "the case needs a free last hour"
        moved = client.patch(f"{path}/slots/{view['sessions'][0]['id']}", headers=headers,
                             json={"slot_number": slots[-1], "override_reason": "test"})
        assert moved.status_code == 200, moved.text
        assert finish(client.get(f"{path}/view", headers=headers).json()) == end

    @test("the overview counts resources and shows each published week")
    def t_overview(client):
        _ids, headers, batch = _published_pair(client)
        r = client.get("/overview/", headers=headers)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["classes"] == 2 and body["plannable_classes"] == 2, body
        assert body["assignments_without_teacher"] == 0
        assert body["departments"] and body["departments"] == sorted(set(body["departments"]))
        assert isinstance(body["buildings"], list)
        assert len(body["published"]) == 2
        for timetable in body["published"]:
            view = client.get(f"/instances/{timetable['instance_id']}/view",
                              headers=headers).json()
            placed = {(x["day_of_week"], x["slot_number"]): x["subject_id"]
                      for x in view["sessions"]}
            shown = {(d, i + 1): subject for d, day in enumerate(timetable["week"])
                     for i, subject in enumerate(day) if subject is not None}
            assert shown == placed

    @test("publishing classes together sends each person one notification")
    def t_one_notification(client):
        _ids, headers, _batch = _published_pair(client)
        rows = client.get("/notifications/", headers=headers).json()
        assert len(rows) == 1, rows
        assert "and" in rows[0]["body"] and "new timetables" in rows[0]["body"], rows

    @test("a teacher's export covers every class, not only the last published")
    def t_teacher_export(client):
        ids, _headers, _batch = _published_pair(client)
        db = TestingSessionLocal()
        try:
            email = db.get(Faculty, ids["faculty_a"]).email
            db.add(Admin(name="T", email=email, role=AdminRole.TEACHER,
                         password=hash_password("teach123")))
            db.commit()
        finally:
            db.close()
        mine = auth_headers(login_token(client, email=email, password="teach123"))
        week = client.get("/my/schedule", headers=mine).json()["slots"]
        assert len({x["group_name"] for x in week}) == 2, week
        rows = client.get("/my/export/csv", headers=mine).text.strip().splitlines()[1:]
        assert len(rows) == len(week)
        pdf = client.get("/my/export/pdf", headers=mine).content
        assert pdf.count(b"/Type /Page\n") == 1, "a teacher's week is one page"

    @test("the PDF of an option has one page per class")
    def t_option_pdf(client):
        _ids, headers, batch = _published_pair(client)
        r = client.get(f"/batches/{batch['id']}/options/1/pdf", headers=headers)
        assert r.status_code == 200 and r.content[:4] == b"%PDF"
        assert r.content.count(b"/Type /Page\n") == 2
        missing = client.get(f"/batches/{batch['id']}/options/3/pdf", headers=headers)
        assert missing.status_code == 404

    return [t_view, t_remeasure, t_overview, t_one_notification, t_teacher_export, t_option_pdf]
