from unittest import TestCase
from pr_compare import compare_images


class PullRequestEvidence(TestCase):
    def test_compares_same_cases_even_when_totals_match(self):
        def run(adapter, case, docker_image, timeout):
            fail = "before" if docker_image == "lab:base" else "after"
            return {"error": None, "verdict": {"result": "violation" if case.name == fail else "pass"}}

        self.assertEqual(compare_images(run), {
            "total": 52, "base": 51, "head": 51, "lost": "after", "fixed": "before"})

    def test_aborts_on_runner_failure(self):
        with self.assertRaisesRegex(RuntimeError, "timeout"):
            compare_images(lambda *args, **kwargs: {"error": "timeout"})
