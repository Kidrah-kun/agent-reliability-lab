"""Exercise the installed console script and credential path without a network."""
import os
from pathlib import Path
import subprocess
import tempfile
import venv

here = Path(__file__).resolve().parent
subprocess.run(["python3", here / "build.py"], check=True)
with tempfile.TemporaryDirectory() as tmp:
    venv.create(tmp, with_pip=True)
    bin_dir = Path(tmp) / "bin"
    env = {"HOME": tmp, "PATH": os.environ["PATH"]}
    subprocess.run([bin_dir / "pip", "install", "--no-index",
                    here / "agentlab_worker-0.9.0-py3-none-any.whl"], cwd=tmp, env=env, check=True)
    subprocess.run([bin_dir / "agentlab", "worker", "start", "--help"], cwd=tmp, env=env, check=True)
    subprocess.run([bin_dir / "python", "-c", """
from agentlab import AgentLab, decide
from agentlab import cli
from unittest.mock import patch
turn = {"request": {}, "delivery": 0, "scenario": 0, "actions": ["lookup"], "history": []}
try:
    decide(lambda x: "unexpected output", "python", turn)
    raise AssertionError("Unexpected action accepted")
except ValueError:
    pass
with patch.object(cli, "client") as client, patch.object(cli.getpass, "getpass", return_value="lab_"+"a"*64):
    with patch.object(cli.sys, "argv", ["agentlab", "login"]):
        cli.main()
    assert cli.FILE.stat().st_mode & 0o777 == 0o600
    with patch.object(cli, "work") as work:
        AgentLab().register(name="Test", agent=lambda turn: "lookup").start(once=True)
        assert work.call_count == 1
    with patch.object(cli.sys, "argv", ["agentlab", "logout"]):
        cli.main()
    assert not cli.FILE.exists()
"""], cwd=tmp, env=env, check=True)
