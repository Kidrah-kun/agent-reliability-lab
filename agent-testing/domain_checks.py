"""Generate deterministic evidence for both built-in policies on all domains."""
import json
from pathlib import Path
from reliability.domains import CATALOG, definition
from reliability.suite import compare


def main():
    out = Path("reports/domains")
    out.mkdir(parents=True,exist_ok=True)
    evidence = []
    for domain in CATALOG:
        rows = compare(spec=definition(domain))
        for row in rows:
            assert row["error"] is None
            if row["role"] == "candidate":
                assert row["verdict"]["result"] == "pass"
            evidence.append(row)
        print(domain, sum(r["verdict"]["result"]=="pass" for r in rows[1::2]),
              "reference passes,", sum(r["verdict"]["result"]=="violation" for r in rows[::2]),
              "baseline violations")
    (out/"controls.jsonl").write_text("".join(json.dumps(r)+"\n" for r in evidence))


if __name__ == "__main__":
    main()
