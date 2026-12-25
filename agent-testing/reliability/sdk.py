"""Synchronous SDK for trusted local Python adapters on POSIX."""
import json
import math
import os
import secrets
import selectors
import signal
import subprocess
import sys
import time

from . import domains
from .scenarios import Scenario, PACK, World, evaluate


def container_command(image, name):
    if not isinstance(image, str) or not image or image.startswith("-") or any(c.isspace() for c in image):
        raise ValueError("Expected a local Docker image")
    return ["docker", "run", "--rm", "--pull=never", "--name", name, "-i",
            "--network=none", "--read-only", "--cap-drop=ALL", "--user=65532:65532",
            "--security-opt=no-new-privileges", "--memory=256m", "--memory-swap=256m",
            "--pids-limit=32", "--cpus=1", "--log-driver=none",
            "--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=16m", image]


def run(adapter, scenario, *, timeout=5, max_calls=6, cancel=None, model_config=None,
        docker_image=None):
    if not math.isfinite(timeout) or timeout <= 0 or type(max_calls) is not int or max_calls < 1:
        raise ValueError("positive finite budgets required")
    case = scenario if isinstance(scenario, (Scenario, domains.Case)) else PACK[scenario]
    scenario = case.name
    domain = isinstance(case, domains.Case)
    world = domains.Workflow(case) if domain else World(case)
    config = dict(adapter=adapter, request=case.request(), deliveries=case.deliveries,
                  concurrent=case.concurrent)
    usage = []
    if model_config is not None:
        config["model_config"] = model_config
    command = [sys.executable, "-m", "reliability.worker"]
    if docker_image is not None:
        if model_config is not None:
            raise ValueError("Networked inference unavailable in offline containers")
        name = "agent-lab-" + secrets.token_hex(12)
        command = container_command(docker_image, name)
    deadline = time.monotonic() + timeout
    from .providers import KEYS
    allowed_key = KEYS.get((model_config or {}).get("provider")) if adapter == "reliability.llm:build" else None
    env = {k: v for k, v in os.environ.items() if k not in KEYS.values() or k == allowed_key}
    revision = None
    proc = subprocess.Popen(command, env=env,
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
                if "revision" in msg:
                    if revision is not None or not isinstance(msg["revision"], str) or len(msg["revision"]) != 64:
                        raise ValueError("Invalid revision")
                    revision = msg["revision"]
                    continue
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
    except (KeyError, TypeError, ValueError, RecursionError):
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
        if docker_image is not None:
            # Killing the CLI alone does not guarantee termination of its container.
            cleanup = subprocess.run(["docker", "rm", "-f", name], timeout=12, capture_output=True)
            if cleanup.returncode:
                # --rm may already be removing the container. Verify absence by
                # name instead of depending on daemon-specific error text.
                for _ in range(10):
                    check = subprocess.run(["docker", "ps", "-aq", "--filter", "name=^/"+name+"$"],
                                           timeout=3, capture_output=True, check=True)
                    if not check.stdout.strip():
                        break
                    time.sleep(.1)
                else:
                    raise RuntimeError("Container cleanup failed for " + name)
    verdict = (domains.evaluate if domain else evaluate)(case, world.events, world.ledger, statuses)
    if error:
        verdict["result"] = "runner_error"
    return dict(schema="agent-suite/1", revision=revision, adapter=adapter, scenario=scenario,
                manifest=case.manifest(), events=world.events, ledger=world.ledger,
                statuses=statuses, error=error, verdict=verdict,
                **({"usage": usage} if model_config is not None else {}))
