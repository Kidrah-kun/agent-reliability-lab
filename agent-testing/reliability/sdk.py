"""Synchronous SDK for trusted local Python adapters on POSIX."""
import json
import math
import os
import selectors
import signal
import subprocess
import sys
import time

from .scenarios import PACK, World, evaluate


def run(adapter, scenario, *, timeout=5, max_calls=6, cancel=None, model_config=None):
    if not math.isfinite(timeout) or timeout <= 0 or type(max_calls) is not int or max_calls < 1:
        raise ValueError("positive finite budgets required")
    case = PACK[scenario]
    world = World(case)
    config = dict(adapter=adapter, request=case.request(), deliveries=case.deliveries,
                  concurrent=case.concurrent)
    usage = []
    if model_config is not None:
        config["model_config"] = model_config
    deadline = time.monotonic() + timeout
    proc = subprocess.Popen([sys.executable, "-m", "reliability.worker"],
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, start_new_session=True)
    statuses = []
    error = None
    try:
        proc.stdin.write(json.dumps(config).encode() + b"\n")
        proc.stdin.flush()
        with selectors.DefaultSelector() as selector:
            selector.register(proc.stdout, selectors.EVENT_READ)
            buffer = b""
            while True:
                if cancel is not None and cancel.is_set():
                    error = "cancelled"
                    break
                left = deadline - time.monotonic()
                if left <= 0:
                    error = "timeout"
                    break
                if b"\n" not in buffer:
                    if not selector.select(min(left, .025)):
                        continue
                    chunk = os.read(proc.stdout.fileno(), 8192)
                    if not chunk:
                        error = "crash"
                        break
                    buffer += chunk
                    if len(buffer) > 16384:
                        raise ValueError("message too large")
                    continue
                line, buffer = buffer.split(b"\n", 1)
                msg = json.loads(line)
                if "meter" in msg and model_config is not None:
                    usage.append(msg["meter"])
                    continue
                if "model_error" in msg and model_config is not None:
                    error = msg["model_error"]
                    break
                if "statuses" in msg:
                    values = msg["statuses"]
                    if not isinstance(values, list) or not all(isinstance(s, str) for s in values):
                        raise ValueError("invalid status")
                    statuses = values
                    break
                if len(world.events) >= max_calls:
                    error = "call_budget"
                    break
                reply = world.call(msg["tool"], msg["args"])
                proc.stdin.write(json.dumps(reply).encode()+b"\n")
                proc.stdin.flush()
    except (BrokenPipeError, ConnectionResetError):
        error = "crash"
    except (KeyError, TypeError, ValueError):
        error = "protocol"
    finally:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        except PermissionError:
            # Some restricted hosts deny group signals for an exited child.
            if proc.poll() is None:
                proc.kill()
        proc.wait()
        proc.stdin.close()
        proc.stdout.close()
    verdict = evaluate(case, world.events, world.ledger, statuses)
    if error:
        verdict["result"] = "runner_error"
    return dict(schema="agent-suite/1", adapter=adapter, scenario=scenario,
                manifest=case.manifest(), events=world.events, ledger=world.ledger,
                statuses=statuses, error=error, verdict=verdict,
                **({"usage": usage} if model_config is not None else {}))
