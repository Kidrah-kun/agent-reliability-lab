import argparse
import getpass
import importlib
import json
import os
from pathlib import Path
import re
import secrets
import signal
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener, HTTPRedirectHandler

from . import decide, example

SITE = "https://agent-reliability-lab.melodicmorel64.chatgpt.site"
FILE = Path.home() / ".agentlab" / "key"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def client(token, site=SITE):
    if not re.fullmatch(r"lab_[0-9a-f]{64}", token):
        raise SystemExit("Missing worker key. Run agentlab login.")
    opener = build_opener(NoRedirect)

    def post(operation, **payload):
        req = Request(site + "/v1/local/" + operation, json.dumps(payload).encode(),
                      {"Content-Type": "application/json", "Authorization": "Bearer " + token})
        with opener.open(req, timeout=15) as response:
            return json.load(response)
    return post


def work(post, name, framework, agent, tools, once=False):
    identity = post("register", name=name, framework=framework, tools=tools)
    print("Connected. Start a local benchmark from the dashboard.", flush=True)
    try:
        while True:
            turn = post("poll", **identity)
            while not turn.get("idle"):
                fields = {k: turn[k] for k in ("request", "history", "delivery", "actions", "scenario")}
                params = dict(identity, job=turn["job"], revision=turn["revision"])
                try:
                    signal.alarm(60)
                    action = decide(agent, framework, fields)
                except Exception:
                    post("fail", **params)
                    raise SystemExit("Local decision failed. Check the adapter and allowed actions.") from None
                finally:
                    signal.alarm(0)
                turn = post("step", action=action, **params)
            if turn.get("state"):
                print("Run", turn["state"], flush=True)
                if once:
                    return
            time.sleep(4)
    finally:
        try:
            post("stop", **identity)
        except (OSError, ValueError):
            pass


def timeout(*_):
    raise TimeoutError("decision exceeded 60 seconds")


def connect(name, framework, agent, tools, once=False):
    post = client(os.environ.get("AGENTLAB_KEY") or (FILE.read_text() if FILE.exists() else ""))
    if not hasattr(signal, "alarm"):
        raise SystemExit("Use Linux, WSL or macOS")
    previous = signal.signal(signal.SIGALRM, timeout)
    try:
        work(post, name, framework, agent, tools, once)
    finally:
        signal.signal(signal.SIGALRM, previous)


def main():
    p = argparse.ArgumentParser(prog="agentlab")
    commands = p.add_subparsers(dest="command", required=True)
    commands.add_parser("login")
    commands.add_parser("logout")
    start = commands.add_parser("worker")
    start.add_argument("start", choices=["start"])
    start.add_argument("--agent", help="trusted module:object, default is the refund demo")
    start.add_argument("--framework", choices=["python", "langgraph", "crewai", "openai"], default="python")
    start.add_argument("--name", default="Local demo")
    start.add_argument("--tools", default="", help="comma-separated synthetic write names")
    start.add_argument("--once", action="store_true")
    a = p.parse_args()
    if a.command == "logout":
        FILE.unlink(missing_ok=True)
        return
    try:
        if a.command == "login":
            key = getpass.getpass("Worker key: ").strip()
            client(key)("login")
            FILE.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            tmp = FILE.with_name(secrets.token_hex(12))
            with os.fdopen(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as f:
                f.write(key)
            tmp.replace(FILE)
            print("Connected. Run agentlab worker start")
            return
        agent = example
        if a.agent:
            module, sep, attr = a.agent.partition(":")
            if not sep:
                p.error("Use module:object")
            sys.path.insert(0, str(Path.cwd()))
            agent = getattr(importlib.import_module(module), attr)
        connect(a.name, a.framework if a.agent else "demo", agent,
             a.tools.split(",") if a.tools else [], a.once)
    except HTTPError as exc:
        raise SystemExit(f"Worker HTTP {exc.code}. Check key, name, session or run status.") from None
    except URLError:
        raise SystemExit("Agent Lab is unreachable. Check your network.") from None
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
