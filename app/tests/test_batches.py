"""Planning many divisions in one batch."""
from app.models.generation import TimetableInstance, TimetableSlot
from app.models.profiles import ProfileResource, ResourceType
from app.models.subject_assignments import SubjectAssignment
from app.tests.conftest import TestingSessionLocal, auth_headers, login_token
from app.tests.test_runner import seed_two_profiles, suite, test


def _share(ids, teacher=True, room=True):
    """Make division B depend on division A's teacher and room."""
    db = TestingSessionLocal()
    try:
        if teacher:
            db.query(SubjectAssignment).filter_by(group_id=ids["group_b"]).update(
                {"faculty_id": ids["faculty_a"]})
            db.query(ProfileResource).filter_by(
                profile_id=ids["profile_b"], resource_type=ResourceType.FACULTY,
            ).update({"resource_id": ids["faculty_a"]})
        if room:
            db.query(ProfileResource).filter_by(
                profile_id=ids["profile_b"], resource_type=ResourceType.ROOM,
            ).update({"resource_id": ids["room_a"]})
        db.commit()
    finally:
        db.close()


def _start(client, headers, **body):
    return client.post("/batches/", headers=headers,
                       json={"academic_year": "2025-26", **body})


def _slots(instance_id):
    db = TestingSessionLocal()
    try:
        return [(s.faculty_id, s.room_id, s.student_group_id, s.day_of_week, s.slot_number)
                for s in db.query(TimetableSlot).filter_by(instance_id=instance_id)]
    finally:
        db.close()


@suite("Batches: many divisions in one run")
def _batches(s):
    @test("every division gets a complete timetable and none of them clash")
    def t_clash_free(client):
        ids = seed_two_profiles()
        _share(ids)
        headers = auth_headers(login_token(client))
        r = _start(client, headers, options=2)
        assert r.status_code == 202, r.text
        assert r.json()["division_count"] == 2

        batch = client.get(f"/batches/{r.json()['id']}", headers=headers).json()
        assert batch["status"] == "COMPLETED", batch
        assert batch["progress"] == 1.0
        assert [o["number"] for o in batch["options"]] == [1, 2]
        for option in batch["options"]:
            assert option["unplaced"] == 0, option
            assert len(option["divisions"]) == 2
            booked = []
            for d in option["divisions"]:
                assert d["hard_violations"] == 0, d
                assert d["quality"]["score"] > 0
                slots = _slots(d["instance_id"])
                assert slots
                booked += slots
            teachers = [(f, day, n) for f, _r, _g, day, n in booked]
            rooms = [(r, day, n) for _f, r, _g, day, n in booked]
            assert len(set(teachers)) == len(teachers), teachers
            assert len(set(rooms)) == len(rooms), rooms

    @test("one option publishes as a whole, and publishing again replaces it")
    def t_publish(client):
        ids = seed_two_profiles()
        _share(ids)
        headers = auth_headers(login_token(client))
        batch = _start(client, headers, options=2).json()
        url = f"/batches/{batch['id']}/publish"
        first = client.post(url, headers=headers, json={"option": 1})
        assert first.status_code == 200, first.text
        assert [o["published"] for o in first.json()["options"]] == [True, False]
        second = client.post(url, headers=headers, json={"option": 2}).json()
        assert [o["published"] for o in second["options"]] == [False, True]
        assert {d["status"] for d in second["options"][0]["divisions"]} == {"ARCHIVED"}
        assert client.post(url, headers=headers, json={"option": 3}).status_code == 404

    @test("publishing refuses to book a teacher twice and changes nothing")
    def t_conflict(client):
        ids = seed_two_profiles()
        _share(ids, room=False)
        headers = auth_headers(login_token(client))
        # Planned separately as drafts, both take the same first slots.
        made = []
        for p in ("profile_a", "profile_b"):
            run = client.post("/generate/", headers=headers, json={
                "profile_id": ids[p], "academic_year": "2025-26",
                "timetable_type": "CLASS", "instances_requested": 1}).json()
            made.append(client.get(f"/instances/{run['id']}", headers=headers).json()[0]["id"])
        assert client.post(f"/instances/{made[0]}/publish", headers=headers).status_code == 200
        r = client.post(f"/instances/{made[1]}/publish", headers=headers)
        assert r.status_code == 409, r.text
        assert "already booked" in r.json()["detail"]
        db = TestingSessionLocal()
        try:
            states = [db.get(TimetableInstance, i).status.value for i in made]
        finally:
            db.close()
        assert states == ["PUBLISHED", "DRAFT"], states

    @test("a running plan shows its classes' weeks, a finished one does not")
    def t_live(client):
        from app.engine import batch as engine
        ids = seed_two_profiles()
        headers = auth_headers(login_token(client))
        seen, store = [], engine._report_progress
        engine._REPORT_EVERY_S, was = 0, engine._REPORT_EVERY_S

        def watch(college_id, batch_id, value, live):
            store(college_id, batch_id, value, live)
            seen.append(client.get(f"/batches/{batch_id}", headers=headers).json())
        engine._report_progress = watch
        try:
            batch = _start(client, headers).json()
        finally:
            engine._report_progress, engine._REPORT_EVERY_S = store, was
        first, second = seen[0]["live"], seen[1]["live"]
        assert first["phase"] == "placing" and first["weeks"] == {}, first
        assert len(first["working"]) == 1 and first["working"][0] in ids.values()
        done = str(first["working"][0])
        assert any(hour for day in second["weeks"][done] for hour in day), second
        after = client.get(f"/batches/{batch['id']}", headers=headers).json()
        assert after["status"] == "COMPLETED" and after["live"] is None, after["live"]

    @test("on Vercel the plan is finished before the answer is sent")
    def t_serverless(client):
        from app.router import batches
        seed_two_profiles()
        headers = auth_headers(login_token(client))
        assert _start(client, headers).json()["status"] == "PENDING"
        batches.settings.VERCEL = True
        try:
            r = _start(client, headers)
        finally:
            batches.settings.VERCEL = False
        assert r.status_code == 202 and r.json()["status"] == "COMPLETED", r.text

    @test("bad requests are refused before anything is stored")
    def t_validation(client):
        ids = seed_two_profiles()
        headers = auth_headers(login_token(client))
        assert _start(client, headers, profile_ids=[99999]).status_code == 404
        assert _start(client, headers, profile_ids=[]).status_code == 400
        assert _start(client, headers, options=9).status_code == 422
        db = TestingSessionLocal()
        try:
            db.query(ProfileResource).filter_by(
                profile_id=ids["profile_b"], resource_type=ResourceType.STUDENT_GROUP,
            ).update({"resource_id": ids["group_a"]})
            db.commit()
        finally:
            db.close()
        r = _start(client, headers)
        assert r.status_code == 400 and "both plan" in r.json()["detail"], r.text
        assert client.get("/batches/", headers=headers).json() == []
        assert client.get("/batches/1", headers=headers).status_code == 404
        assert client.get("/batches/").status_code == 401

    return [t_clash_free, t_publish, t_conflict, t_live, t_serverless, t_validation]
