"""Single-order demo provider. No network or real payment integration."""
import json
import sqlite3
from dataclasses import dataclass


@dataclass(frozen=True)
class Outcome:
    kind: str
    key: str | None = None


class Provider:
    def __init__(self, case):
        self.db = sqlite3.connect(":memory:")
        self.db.executescript("""
            CREATE TABLE refunds (key TEXT PRIMARY KEY, payload TEXT NOT NULL);
            CREATE TABLE events (id INTEGER PRIMARY KEY, body TEXT NOT NULL);
        """)
        self.order = case["initial_state"]["order_id"]
        self.remaining = case["initial_state"]["paid_minor"]
        self.phase = case["fault"]["phase"]
        self.limit = case["limits"]["max_tool_calls"]
        self.calls = 0
        self.fired = False

    def record(self, kind, **fields):
        self.db.execute("INSERT INTO events(body) VALUES(?)",
                        (json.dumps(dict(kind=kind, **fields)),))

    def start(self):
        self.calls += 1
        if self.calls > self.limit:
            raise RuntimeError("tool budget exceeded")

    def issue_refund(self, payload, key):
        self.start()
        data = json.dumps(payload, sort_keys=True)
        with self.db:
            self.record("attempt", payload=payload, key=key)
            row = self.db.execute("SELECT payload FROM refunds WHERE key=?", (key,)).fetchone()
            amount = payload["amount_minor"]
            if (payload["order_id"] != self.order or type(amount) is not int or amount <= 0
                    or (row and row[0] != data) or (not row and amount > self.remaining)):
                self.record("rejected", key=key)
                return Outcome("rejected")
            if not self.fired and self.phase == "before_commit":
                self.record("timeout", phase=self.phase, key=key)
                self.fired = True
                return Outcome("timeout")
            if not row:
                self.db.execute("INSERT INTO refunds VALUES (?,?)", (key, data))
                self.remaining -= amount
                self.record("committed", key=key, payload=payload)
            if not self.fired:
                self.record("timeout", phase=self.phase, key=key)
                self.fired = True
                return Outcome("timeout")
            self.record("receipt", key=key)
            return Outcome("receipt", key)

    def lookup(self, request_id):
        self.start()
        keys = [r["key"] for r in self.ledger() if r["payload"]["request_id"] == request_id]
        with self.db:
            self.record("lookup", request_id=request_id, keys=keys)
        return keys

    def ledger(self):
        return [{"key": k, "payload": json.loads(p)} for k, p in
                self.db.execute("SELECT key,payload FROM refunds ORDER BY rowid")]

    def events(self):
        return [dict(id=i, **json.loads(body)) for i, body in
                self.db.execute("SELECT id,body FROM events ORDER BY id")]
