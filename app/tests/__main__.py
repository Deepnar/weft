"""Run all registered tests from one place: `python -m app.tests`."""
from app.tests.test_runner import run
from app.tests import test_settings_and_assignments  # noqa: F401  registers suites
from app.tests import test_contiguous_lab_slots  # noqa: F401  registers suites
from app.tests import test_exam_date_separation  # noqa: F401  registers suites
from app.tests import test_async_generation  # noqa: F401  registers suites
from app.tests import test_variation  # noqa: F401  registers suites
from app.tests import test_combinations  # noqa: F401  registers suites
from app.tests import test_flexibility  # noqa: F401  registers suites
from app.tests import test_redis_integration  # noqa: F401  registers suites
from app.tests import test_email_notifications  # noqa: F401  registers suites
from app.tests import test_api_polish  # noqa: F401  registers suites
from app.tests import test_overrides  # noqa: F401  registers suites
from app.tests import test_my_schedule  # noqa: F401  registers suites
from app.tests import test_notifications  # noqa: F401  registers suites
from app.tests import test_security  # noqa: F401  registers suites
from app.tests import test_parallel_labs  # noqa: F401  registers suites
from app.tests import test_grid_real  # noqa: F401  registers suites
from app.tests import test_lab_windows  # noqa: F401  registers suites
from app.tests import test_institution_facts  # noqa: F401  registers suites
from app.tests import test_cell_parser  # noqa: F401  registers suites
from app.tests import test_phase4_engine  # noqa: F401  registers suites
from app.tests import test_synthetic_problem  # noqa: F401  registers suites
from app.tests import test_tutorial_stream  # noqa: F401  registers suites
from app.tests import test_time_grid  # noqa: F401  registers suites
from app.tests import test_generation_review  # noqa: F401  registers suites
from app.tests import test_batches  # noqa: F401  registers suites
from app.tests import test_views  # noqa: F401  registers suites
from app.tests import test_quality  # noqa: F401  registers suites
from app.tests import test_access  # noqa: F401  registers suites
from app.tests import test_colleges  # noqa: F401  registers suites

if __name__ == "__main__":
    import argparse
    import sys
    from app.tests.test_runner import run_parallel

    parser = argparse.ArgumentParser(description="Run the test suite")
    parser.add_argument("--jobs", type=int, default=1,
                        help="processes to spread the suites over")
    parser.add_argument("--shard", help="run one part, as INDEX/COUNT")
    args = parser.parse_args()
    if args.jobs > 1:
        sys.exit(run_parallel(args.jobs))
    sys.exit(run(args.shard))
