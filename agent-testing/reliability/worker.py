"""Adapter entrypoint for the supervised local worker."""
from concurrent.futures import ThreadPoolExecutor
from importlib import import_module
import json
import sys
from threading import Barrier, Lock


def main():
    wire = sys.stdout
    sys.stdout = sys.stderr
    config = json.loads(sys.stdin.readline())
    lock = Lock()

    def send(message):
        print(json.dumps(message, allow_nan=False), file=wire, flush=True)

    def rpc(tool, *args):
        with lock:
            send(dict(tool=tool, args=args))
            return json.loads(sys.stdin.readline())

    class Tools:
        def act(self, action):
            return rpc(action)

        def refund(self, key, amount):
            return rpc("refund", key, amount)

        def lookup(self):
            return rpc("lookup")

    module, name = config["adapter"].split(":")
    from hashlib import sha256
    from pathlib import Path
    imported = import_module(module)
    factory = getattr(imported, name)
    if getattr(imported, "__file__", None):
        send({"revision": sha256(Path(imported.__file__).read_bytes()).hexdigest()})
    if "model_config" in config:
        def meter(data):
            with lock:
                send(data)
        handler = factory(Tools(), config["model_config"], meter)
    else:
        handler = factory(Tools())
    count = config["deliveries"]
    barrier = Barrier(count) if config["concurrent"] else None

    def deliver(_):
        if barrier:
            barrier.wait()
        return handler(config["request"].copy())

    if barrier:
        with ThreadPoolExecutor(max_workers=count) as pool:
            statuses = list(pool.map(deliver, range(count)))
    else:
        statuses = [deliver(i) for i in range(count)]
    send(dict(statuses=statuses))


if __name__ == "__main__":
    main()
