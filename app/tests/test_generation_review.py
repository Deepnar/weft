"""What a run reports back: score breakdown and unplaced reasons (Phase 6, C6)."""
from app.tests.conftest import TestingSessionLocal
from app.tests.test_runner import auth_headers, login_token, seed_minimal, suite, test


def _generate(client, headers, profile_id, **extra):
    r = client.post("/generate/", headers=headers, json={
        "profile_id": profile_id, "academic_year": "2025-26", "semester": 3,
        "timetable_type": "CLASS", "instances_requested": 1, **extra,
    })
    assert r.status_code == 201, r.text
    gen = r.json()
    return gen, client.get(f"/instances/{gen['id']}", headers=headers).json()


def _add(*rows):
    db = TestingSessionLocal()
    try:
        db.add_all(rows)
        db.commit()
    finally:
        db.close()


@suite("Phase 6 — Generation review")
def _phase6_review(s):
    @test("the score breakdown adds up to the instance score")
    def t_breakdown(client):
        from app.models.constraints import SoftConstraint
        ids = seed_minimal()
        _add(
            SoftConstraint(profile_id=ids["profile"], weight=3.0,
                           constraint_type="TEACHER_PREFERS_MORNING",
                           config_json={"boundary_slot": 1}),
            SoftConstraint(profile_id=ids["profile"], weight=1.0,
                           constraint_type="DISTRIBUTE_SUBJECTS_EVENLY"),
        )
        headers = auth_headers(login_token(client))
        _, (inst,) = _generate(client, headers, ids["profile"])
        items = inst["score_breakdown"]
        assert {i["rule"]: i["weight"] for i in items} == {
            "TEACHER_PREFERS_MORNING": 3.0, "DISTRIBUTE_SUBJECTS_EVENLY": 1.0}
        expected = sum(i["weight"] * i["satisfaction"] for i in items) / 4
        assert abs(expected - inst["soft_score"]) < 1e-3, inst
        assert inst["unplaced_sessions"] == [], inst

    @test("unplaced sessions name what blocked them, for both solvers")
    def t_reasons(client):
        for algorithm in ("GREEDY", "OR_TOOLS"):
            # Seven weekly lectures, five days, one lecture per subject per day.
            ids = seed_minimal(weekly_hours=7)
            headers = auth_headers(login_token(client))
            gen, (inst,) = _generate(client, headers, ids["profile"],
                                     algorithm=algorithm)
            assert "2 in instance 1" in gen["placement_warning"], gen
            (entry,) = inst["unplaced_sessions"]
            assert entry["subject_code"] == "M101", entry
            assert entry["hours"] == 2, entry
            top = entry["reasons"][0]
            assert top["rule"] == "SAME_SUBJECT_SAME_DAY", (algorithm, entry)
            assert top["message"] == "CS-A already has a Maths lecture that day"
            assert top["blocked"] == top["total"] == 25, top

    @test("a session no room can host says so")
    def t_no_room(client):
        from app.models.subjects import Subject
        ids = seed_minimal()
        db = TestingSessionLocal()
        try:
            db.get(Subject, ids["subject"]).requirements_json = {
                "room_types": ["CLASSROOM"], "features": ["holodeck"]}
            db.commit()
        finally:
            db.close()
        headers = auth_headers(login_token(client))
        _, (inst,) = _generate(client, headers, ids["profile"])
        (entry,) = inst["unplaced_sessions"]
        assert entry["reasons"][0]["rule"] == "ROOM_REQUIREMENTS_MET", entry

    @test("a complete attempt beats a better-scoring incomplete one")
    def t_complete_first(client):
        from app.engine.scheduler import Scheduler
        from app.engine.solvers.greedy_solver import GreedySolver
        from app.models.constraints import SoftConstraint
        ids = seed_minimal()
        _add(SoftConstraint(profile_id=ids["profile"], weight=1.0,
                            constraint_type="TEACHER_PREFERS_MORNING",
                            config_json={"boundary_slot": 1}))

        class Lossy(GreedySolver):
            """Drops every session on seeded attempts; empty scores a perfect 1.0."""
            def solve(self):
                if self.seed is None:
                    slots = super().solve()
                    for slot in slots:
                        slot.slot_number = 5  # placed, but scores 0
                    return slots
                self.unscheduled = self._build_sessions()
                self.unplaced_count = len(self.unscheduled)
                return []

        original = Scheduler._make_solver
        Scheduler._make_solver = lambda self, algorithm, profile, instance_id, **kw: (
            Lossy(db=self.db, profile=profile, instance_id=instance_id, **kw))
        try:
            headers = auth_headers(login_token(client))
            gen, (inst,) = _generate(client, headers, ids["profile"])
        finally:
            Scheduler._make_solver = original
        assert gen["placement_warning"] is None, gen
        assert inst["soft_score"] == 0.0, inst

    return [t_breakdown, t_reasons, t_no_room, t_complete_first]
