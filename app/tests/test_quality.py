"""Timetable quality: what counts as a gap, and what the improver does."""
from types import SimpleNamespace

from app.engine.quality import Grid, Weights, assess, group_day_cost, teacher_day_cost
from app.engine.scorer import SOFT_CONSTRAINT_REGISTRY, ScoringContext
from app.tests.conftest import auth_headers, login_token
from app.tests.test_runner import seed_minimal, suite, test

# 08:30 onwards, one-hour slots, slot 4 is the break.
WITH_BREAK = {
    "slot_times": [[f"{h:02d}:30", f"{h + 1:02d}:30"] for h in range(8, 16)],
    "break_slots": [4],
}
NO_BREAK = {**WITH_BREAK, "break_slots": []}


def _slot(day, n, faculty=1, batch=None):
    return SimpleNamespace(day_of_week=day, slot_number=n, faculty_id=faculty,
                           student_group_id=1, batch_number=batch)


def _value(result, key):
    return next(i["value"] for i in result["items"] if i["key"] == key)


@suite("Quality: measuring a week")
def _(s):
    @test("a fixed break is lunch, not an idle hour")
    def t1(client):
        q = assess([_slot(0, n) for n in (3, 5)], WITH_BREAK)
        assert _value(q, "student_idle_hours") == 0, q

    @test("an empty slot between classes is an idle hour")
    def t2(client):
        q = assess([_slot(0, n) for n in (1, 3)], WITH_BREAK)
        assert _value(q, "student_idle_hours") == 1, q

    @test("without a fixed break, a long day owes one free midday hour")
    def t3(client):
        straight = assess([_slot(0, n) for n in (1, 2, 3, 4, 5)], NO_BREAK)
        paused = assess([_slot(0, n) for n in (1, 2, 3, 5, 6)], NO_BREAK)
        assert _value(straight, "days_without_lunch") == 1
        assert _value(paused, "days_without_lunch") == 0
        assert _value(paused, "student_idle_hours") == 0
        assert paused["score"] > straight["score"]

    @test("parallel batches count as one hour")
    def t4(client):
        q = assess([_slot(0, 1, 1, 1), _slot(0, 1, 2, 2), _slot(0, 2)], WITH_BREAK)
        assert _value(q, "student_idle_hours") == 0
        assert _value(q, "day_difference") == 0

    @test("a teacher's classes elsewhere count towards their idle hours")
    def t5(client):
        mine = [_slot(0, 1)]
        assert _value(assess(mine, WITH_BREAK), "teacher_idle_hours") == 0
        q = assess(mine, WITH_BREAK, {(1, 0, 6), (99, 0, 8)})
        assert _value(q, "teacher_idle_hours") == 3, q

    @test("costs prefer compact, even, early days")
    def t6(client):
        grid, w = Grid.from_params(WITH_BREAK), Weights()
        day = lambda *n: group_day_cost(set(n), grid, w)  # noqa: E731
        assert day(1, 2, 3) < day(1, 2, 5)
        assert day(1, 2, 3) < day(5, 6, 7)
        assert day(1, 2) + day(1, 2) < day(1, 2, 3) + day(1)
        assert teacher_day_cost({1, 2, 3, 4, 5}, w) > teacher_day_cost({1, 2, 3, 5, 6}, w)

    @test("free-slot soft rules ignore breaks and parallel batches")
    def t7(client):
        rule = SOFT_CONSTRAINT_REGISTRY["MINIMIZE_STUDENT_FREE_SLOTS"]
        ctx = ScoringContext(None, {4})
        assert rule([_slot(0, 3), _slot(0, 5)], None, ctx) == 1.0
        parallel = [_slot(0, 1, 1, 1), _slot(0, 1, 2, 2), _slot(0, 3)]
        assert abs(rule(parallel, None, ctx) - 2 / 3) < 1e-9

    return [t1, t2, t3, t4, t5, t6, t7]


@suite("Quality: generated timetables")
def _(s):
    @test("every generated instance carries its measurements")
    def t8(client):
        ids = seed_minimal(weekly_hours=4)
        headers = auth_headers(login_token(client))
        r = client.post("/generate/", headers=headers, json={
            "profile_id": ids["profile"], "academic_year": "2025-26",
            "timetable_type": "CLASS", "instances_requested": 1})
        assert r.status_code in (200, 201), r.text
        body = client.get(f"/instances/{r.json()['id']}", headers=headers)
        instance = body.json()[0]
        assert instance["quality"]["score"] > 0.5, instance
        assert _value(instance["quality"], "student_idle_hours") == 0

    @test("regenerating a published class is not blocked by its own timetable")
    def t9(client):
        ids = seed_minimal(weekly_hours=5)
        headers = auth_headers(login_token(client))
        payload = {"profile_id": ids["profile"], "academic_year": "2025-26",
                   "timetable_type": "CLASS", "instances_requested": 1}
        weeks = []
        for _i in range(2):
            run = client.post("/generate/", headers=headers, json=payload).json()
            instance = client.get(f"/instances/{run['id']}",
                                  headers=headers).json()[0]
            assert client.post(f"/instances/{instance['id']}/publish",
                               headers=headers).status_code == 200
            weeks.append(instance["quality"])
        assert weeks[0] == weeks[1], weeks

    return [t8, t9]
