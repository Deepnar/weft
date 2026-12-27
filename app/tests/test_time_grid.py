"""The served timetable grid: real slot times and break rows (Phase 6, C3/C4)."""
import json
from datetime import time
from types import SimpleNamespace

from app.engine.time_grid import grid_layout
from app.tests.conftest import TestingSessionLocal
from app.tests.test_lab_windows import _setup_window
from app.tests.test_my_schedule import (
    _seed_student_with_timetable, _seed_teacher_with_schedule,
)
from app.tests.test_runner import auth_headers, login_token, seed_minimal, suite, test

# Five uneven slots with the break in slot 2: nothing the 60-minute default
# grid could produce by accident.
SLOT_TIMES = [["08:15", "09:05"], ["09:05", "09:25"], ["09:25", "10:15"],
              ["10:15", "11:05"], ["11:05", "11:55"]]


def _set_params(profile_id, **params):
    from app.models.profiles import ParamType, ProfileParameter
    db = TestingSessionLocal()
    try:
        for key, value in params.items():
            db.add(ProfileParameter(
                profile_id=profile_id, param_key=key,
                param_value=json.dumps(value), param_type=ParamType.JSON))
        db.commit()
    finally:
        db.close()


def _generate_one(client, headers, profile_id):
    r = client.post("/generate/", headers=headers, json={
        "profile_id": profile_id, "academic_year": "2025-26", "semester": 3,
        "timetable_type": "CLASS", "instances_requested": 1,
    })
    assert r.status_code == 201, r.text
    return client.get(f"/instances/{r.json()['id']}", headers=headers).json()[0]


def _slot(day, number, start=None, end=None):
    return SimpleNamespace(day_of_week=day, slot_number=number,
                           start_time=start, end_time=end)


@suite("Phase 6 — Timetable grid (breaks and slot times)")
def _phase6_grid(s):
    @test("the grid endpoint serves the profile's own times and break")
    def t_instance_grid(client):
        ids = seed_minimal()
        _set_params(ids["profile"], slot_times=SLOT_TIMES, break_slots=[2])
        headers = auth_headers(login_token(client))
        inst = _generate_one(client, headers, ids["profile"])
        grid = client.get(f"/instances/{inst['id']}/grid", headers=headers).json()
        assert grid["days"] == [0, 1, 2, 3, 4], grid
        assert [(r["slot"], r["kind"]) for r in grid["rows"]] == [
            (1, "slot"), (2, "break"), (3, "slot"), (4, "slot"), (5, "slot")], grid
        assert grid["rows"][1]["start"] == "09:05:00", grid
        assert grid["rows"][1]["end"] == "09:25:00", grid

        assert client.get("/instances/99999/grid", headers=headers).status_code == 404

    @test("a computed lunch gap becomes a break row between slots")
    def t_gap(client):
        grid = grid_layout([{"slots_per_day": 3, "lunch_break_after_slot": 2,
                             "lunch_break_duration_minutes": 45}], [])
        assert [(r["slot"], r["kind"]) for r in grid["rows"]] == [
            (1, "slot"), (2, "slot"), (None, "break"), (3, "slot")], grid
        assert (grid["rows"][2]["start"], grid["rows"][2]["end"]) == (
            time(11, 0), time(11, 45)), grid

    @test("a teacher's grid only shows breaks all their divisions share")
    def t_shared_breaks(client):
        a = {"slot_times": SLOT_TIMES, "break_slots": [2, 4]}
        b = {"slot_times": SLOT_TIMES, "break_slots": [2, 3]}

        def breaks(slots):
            return [r["slot"] for r in grid_layout([a, b], slots)["rows"]
                    if r["kind"] == "break"]

        assert breaks([_slot(0, 1)]) == [2]
        # Never hide a class behind a break label.
        assert breaks([_slot(0, 2)]) == []

    @test("slots keep their stored times when the profile lost its grid")
    def t_fallback(client):
        grid = grid_layout([{}], [_slot(5, 2, time(10), time(11))])
        assert grid["rows"] == [{"kind": "slot", "slot": 2,
                                 "start": time(10), "end": time(11)}], grid
        assert 5 in grid["days"], grid

    @test("teacher and student portals carry the grid")
    def t_portals(client):
        for seed, email, password, path in (
            (_seed_teacher_with_schedule, "alice@x.com", "teach123", "/my/schedule"),
            (_seed_student_with_timetable, "s@x.com", "stud123", "/my/timetable"),
        ):
            seed()
            headers = auth_headers(login_token(client, email, password))
            grid = client.get(path, headers=headers).json()["grid"]
            # Five one-hour slots from 09:00 with lunch after the third.
            assert [r["slot"] for r in grid["rows"]] == [1, 2, 3, None, 4, 5], grid

    @test("moving a slot takes the real grid's times and refuses the break")
    def t_override_times(client):
        ids = seed_minimal(weekly_hours=1)
        _set_params(ids["profile"], slot_times=SLOT_TIMES, break_slots=[2])
        headers = auth_headers(login_token(client))
        inst = _generate_one(client, headers, ids["profile"])
        slot = client.get(f"/instances/{inst['id']}/slots", headers=headers).json()[0]
        url = f"/instances/{inst['id']}/slots/{slot['id']}"

        moved = client.patch(url, headers=headers, json={
            "slot_number": 4, "override_reason": "test"})
        assert moved.status_code == 200, moved.text
        assert moved.json()["start_time"] == "10:15:00", moved.json()

        refused = client.patch(url, headers=headers, json={
            "slot_number": 2, "override_reason": "test"})
        assert refused.status_code == 409, refused.text

    @test("one lab batch can change room without clashing with its siblings")
    def t_lab_batch_edit(client):
        from app.models.profiles import ProfileResource, ResourceType
        from app.models.rooms import Room, RoomType
        ids = seed_minimal(requires_lab=True, weekly_hours=1)
        db = TestingSessionLocal()
        try:
            _setup_window(ids, ids["group"], ids["profile"], db)
            spare = Room(name="L9", room_code="L9", room_type=RoomType.LAB,
                         capacity=40, building="A")
            db.add(spare)
            db.commit()
            spare_id = spare.id
        finally:
            db.close()
        headers = auth_headers(login_token(client))
        inst = _generate_one(client, headers, ids["profile"])
        slots = client.get(f"/instances/{inst['id']}/slots", headers=headers).json()
        lab = next(sl for sl in slots if sl["batch_number"] is not None)

        draft = client.post(
            f"/instances/{inst['id']}/slots/{lab['id']}/revalidate",
            headers=headers, json={"room_id": spare_id})
        assert draft.json()["violations"] == [], draft.json()

        change = client.post(f"/instances/{inst['id']}/overrides", headers=headers, json={
            "slot_id": lab["id"], "override_type": "ROOM_CHANGE",
            "new_room_id": spare_id, "reason": "projector broken"})
        assert change.status_code == 201, change.text

    return [t_instance_grid, t_gap, t_shared_breaks, t_fallback, t_portals,
            t_override_times, t_lab_batch_edit]
