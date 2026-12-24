"""Run the daemon-backed smoke test with AGENT_LAB_TEST_IMAGE set."""
import os
import unittest
from unittest.mock import patch

from reliability.sdk import container_command, run


class ContainerTests(unittest.TestCase):
    def test_restrictions(self):
        cmd = container_command("lab:test", "runner")
        for flag in ("--read-only", "--network=none", "--user=65532:65532",
                     "--cap-drop=ALL", "--security-opt=no-new-privileges", "--pull=never",
                     "--pids-limit=32", "--cpus=1", "--memory=256m"):
            self.assertIn(flag, cmd)
        self.assertFalse(any(x in cmd for x in ("--mount", "-v", "--privileged", "-e")))
        for value in ("-v", "", "image with spaces"):
            with self.assertRaises(ValueError):
                container_command(value, "runner")

    def test_no_host_fallback(self):
        with patch("reliability.sdk.subprocess.Popen", side_effect=FileNotFoundError) as launch:
            with self.assertRaises(FileNotFoundError):
                run("reliability.agents:reference", "after", docker_image="lab:test")
        self.assertEqual(launch.call_count, 1)
        self.assertEqual(launch.call_args.args[0][:2], ["docker", "run"])

    def test_networked_model_rejected(self):
        with self.assertRaises(ValueError):
            run("reliability.llm:build", "after", docker_image="lab:test", model_config={})

    @unittest.skipUnless(os.environ.get("AGENT_LAB_TEST_IMAGE"), "requires local Docker image")
    def test_docker(self):
        image = os.environ["AGENT_LAB_TEST_IMAGE"]
        for adapter, verdict in (("reference", "pass"), ("unsafe", "violation")):
            row = run("reliability.agents:"+adapter, "after", docker_image=image, timeout=10)
            self.assertEqual(row["verdict"]["result"], verdict)
        row = run("reliability.checks:stall", "after", docker_image=image, timeout=1)
        self.assertEqual(row["error"], "timeout")
