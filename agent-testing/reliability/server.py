"""Single-user dashboard service for trusted local adapters."""
import argparse
from contextlib import closing
import fcntl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import threading
import time

from .contract import digest
from .scenarios import PACK, compile_suite
from .providers import KEYS, selection
from .sdk import run

DEFAULTS = ("reliability.agents:reference", "reliability.agents:unsafe")
SUITE = digest(["refund-v1", [case.manifest() for case in PACK.values()]])
DASHBOARD = Path(__file__).with_name("dashboard.html")


class Lab:
    """Serialize jobs and commit each trial before reporting it to clients."""

    def __init__(self, path, allowed=(), models=(), ollama_port=11434, docker_image=None, cloud=()):
        if (models or cloud) and docker_image is not None:
            raise ValueError("Offline Docker execution cannot use network models")
        for target in cloud:
            provider, _ = selection(target)
            if not os.environ.get(KEYS[provider]):
                raise ValueError("Missing " + KEYS[provider])
        self.docker_image = docker_image
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = self.path.with_suffix(".lock").open("a")
        try:
            fcntl.flock(self.lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            self.lock.close()
            raise RuntimeError("Workspace is already running") from None
        self.targets = list(dict.fromkeys([*DEFAULTS, *allowed, *("ollama:"+m for m in models), *("cloud:"+m for m in cloud)]))
        self.port = ollama_port
        self.guard = threading.Lock()
        self.cancel = threading.Event()
        self.worker = None
        self.active = None
        with closing(self.db()) as db, db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS agents (
                    id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, target TEXT);
                CREATE TABLE IF NOT EXISTS runs (
                    id INTEGER PRIMARY KEY, agent INTEGER REFERENCES agents(id),
                    started INTEGER, repeats INTEGER, suite TEXT, state TEXT, reason TEXT);
                CREATE TABLE IF NOT EXISTS trials (
                    run INTEGER REFERENCES runs(id), seq INTEGER, passed INTEGER,
                    data TEXT, PRIMARY KEY(run,seq));
            """)
            db.execute("UPDATE runs SET state='interrupted' WHERE state='running'")

    def db(self):
        db = sqlite3.connect(self.path)
        db.row_factory = sqlite3.Row
        return db

    def close(self):
        self.cancel.set()
        if self.worker:
            self.worker.join()
        self.lock.close()

    def index(self):
        with closing(self.db()) as db:
            agents = [dict(row) for row in db.execute("SELECT * FROM agents ORDER BY id DESC")]
            runs = [dict(row) for row in db.execute("""
                SELECT r.*,a.name,a.target,count(t.seq) AS done,coalesce(sum(t.passed),0) AS passed
                FROM runs r JOIN agents a ON r.agent=a.id LEFT JOIN trials t ON t.run=r.id
                GROUP BY r.id ORDER BY r.id DESC""")]
        for row in runs:
            if row["suite"] and row["suite"].startswith("{"):
                row["benchmark"] = json.loads(row["suite"])["spec"]
        return dict(agents=agents, runs=runs, targets=self.targets, cases=len(PACK))

    def detail(self, rid):
        with closing(self.db()) as db:
            if not db.execute("SELECT 1 FROM runs WHERE id=?", (rid,)).fetchone():
                raise ValueError("Unknown run")
            return [json.loads(r[0]) for r in db.execute(
                "SELECT data FROM trials WHERE run=? ORDER BY seq", (rid,))]

    def register(self, name, target):
        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 48:
            raise ValueError("Choose a name of 1 to 48 characters")
        if target not in self.targets:
            raise ValueError("Enable this target at server startup")
        with closing(self.db()) as db, db:
            try:
                return db.execute("INSERT INTO agents(name,target) VALUES(?,?)",
                                  (name.strip(), target)).lastrowid
            except sqlite3.IntegrityError:
                raise ValueError("Agent name already registered") from None

    def start(self, agent, repeats, spec=None):
        cases = compile_suite(spec)
        suite = json.dumps({"version": SUITE, "spec": spec}, sort_keys=True) if spec else SUITE
        if type(agent) is not int or type(repeats) is not int or not 1 <= repeats <= 5:
            raise ValueError("Choose an agent and 1 to 5 repeats")
        with self.guard:
            if self.active is not None:
                raise ValueError("Another benchmark is running")
            with closing(self.db()) as db, db:
                row = db.execute("SELECT * FROM agents WHERE id=?", (agent,)).fetchone()
                if not row or row["target"] not in self.targets:
                    raise ValueError("Unknown or disabled agent")
                rid = db.execute("""INSERT INTO runs(agent,started,repeats,suite,state)
                                    VALUES(?,?,?,?,'running')""",
                                 (agent, int(time.time()), repeats, suite)).lastrowid
            self.active = rid
            self.cancel.clear()
            self.worker = threading.Thread(target=self.execute, args=(rid, row, repeats, cases))
            self.worker.start()
            return rid

    def stop(self, rid):
        with self.guard:
            if rid != self.active:
                raise ValueError("Run is not active")
            self.cancel.set()

    def execute(self, rid, agent, repeats, cases):
        target = agent["target"]
        state, reason = "completed", None
        seq = 0
        model_digest = None
        try:
            if target.startswith("ollama:"):
                from .llm import api
                try:
                    models = api(self.port,"tags")["models"]
                    model_digest = next((m["digest"] for m in models if m["name"]==target[7:]),None)
                except (OSError, KeyError, ValueError):
                    pass
            with closing(self.db()) as db:
                for attempt in range(repeats):
                    seed = 1000 + attempt
                    for scenario in cases.values():
                        if self.cancel.is_set():
                            state = "cancelled"
                            return
                        config = None
                        adapter = target
                        if target.startswith("ollama:"):
                            config = dict(model=target[7:], port=self.port, seed=seed, temperature=.4)
                            adapter = "reliability.llm:build"
                        elif target.startswith("cloud:"):
                            provider, model = selection(target[6:])
                            config = dict(provider=provider, model=model, seed=seed, temperature=0)
                            adapter = "reliability.llm:build"
                        now = time.monotonic()
                        result = run(adapter, scenario, cancel=self.cancel, max_calls=10,
                                     timeout=60 if config else 5, model_config=config,
                                     docker_image=self.docker_image)
                        if result["error"] == "cancelled":
                            state = "cancelled"
                            return
                        result.update(model_digest=model_digest, target=target, model=agent["name"], seed=seed,
                                      elapsed_ms=round((time.monotonic()-now)*1000, 2))
                        seq += 1
                        with db:
                            db.execute("INSERT INTO trials VALUES(?,?,?,?)",
                                       (rid, seq, result["verdict"]["result"] == "pass",
                                        json.dumps(result, allow_nan=False)))
                        if result["error"]:
                            state, reason = "failed", result["error"]
                            return
        except Exception as exc:
            state, reason = "failed", type(exc).__name__
        finally:
            with self.guard:
                with closing(self.db()) as db, db:
                    db.execute("UPDATE runs SET state=?, reason=? WHERE id=?", (state, reason, rid))
                self.active = None


def service(lab, port, html=DASHBOARD):
    token = secrets.token_hex(24)
    shell = html.read_text().replace("<head>", f'<head><meta name="lab" content="{token}">', 1)

    class Handler(BaseHTTPRequestHandler):
        def reply(self, value, status=200, page=False):
            data = (value if page else json.dumps(value)).encode()
            self.send_response(status)
            self.send_header("Content-Type", "text/html; charset=utf-8" if page else "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.end_headers()
            self.wfile.write(data)

        def handle_route(self):
            host = f"127.0.0.1:{self.server.server_port}"
            if self.headers.get("Host") != host or self.headers.get("Origin", "http://"+host) != "http://"+host:
                return self.reply({"error": "Invalid origin"}, 403)
            if self.command == "GET" and self.path == "/":
                return self.reply(shell, page=True)
            if self.headers.get("X-Lab") != token:
                return self.reply({"error": "Reload the local dashboard"}, 403)
            try:
                if self.command == "GET":
                    if self.path == "/api":
                        return self.reply(lab.index())
                    if match := re.fullmatch(r"/api/runs/(\d{1,12})", self.path):
                        return self.reply(lab.detail(int(match[1])))
                else:
                    size = int(self.headers.get("Content-Length", "0"))
                    if not 0 < size <= 4096 or self.headers.get_content_type() != "application/json":
                        raise ValueError("Expected a small JSON request")
                    body = json.loads(self.rfile.read(size))
                    if not isinstance(body, dict):
                        raise ValueError("Expected a JSON object")
                    if self.path == "/api/agents":
                        return self.reply({"id": lab.register(body.get("name"), body.get("target"))}, 201)
                    if self.path == "/api/runs":
                        return self.reply({"id": lab.start(body.get("agent"), body.get("repeats"), body.get("benchmark"))}, 202)
                    if match := re.fullmatch(r"/api/runs/(\d{1,12})/cancel", self.path):
                        lab.stop(int(match[1]))
                        return self.reply({"ok": True})
                return self.reply({"error": "Unknown resource"}, 404)
            except (ValueError, OverflowError) as exc:
                return self.reply({"error": str(exc)}, 400)

        do_GET = do_POST = handle_route

        def log_message(self, *args):
            pass

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8787)
    parser.add_argument("--db", default="output/lab.sqlite")
    parser.add_argument("--allow", action="append", default=[], metavar="module:factory")
    parser.add_argument("--docker-image", help="Run every Python trial in this local image")
    parser.add_argument("--model", action="append", default=[], metavar="LOCAL_TAG")
    parser.add_argument("--cloud", action="append", default=[], help="Allow paid provider:model")
    parser.add_argument("--ollama-port", type=int, default=11434)
    args = parser.parse_args()
    if any(not re.fullmatch(r"[a-zA-Z_]\w*(?:\.[a-zA-Z_]\w*)*:[a-zA-Z_]\w*", a)
           or a.startswith(("ollama:", "cloud:")) for a in args.allow):
        parser.error("Use --allow module:factory")
    if any("cloud" in m.lower() or not m for m in args.model):
        parser.error("Use only local Ollama tags")
    os.umask(0o077)
    with closing(Lab(args.db, args.allow, args.model, args.ollama_port, args.docker_image, args.cloud)) as lab:
        with service(lab, args.port) as http:
            print(f"http://127.0.0.1:{http.server_port}", flush=True)
            try:
                http.serve_forever()
            except KeyboardInterrupt:
                pass


if __name__ == "__main__":
    main()
