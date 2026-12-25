"""Online SQLite snapshots and checked restores to a new path, never in place."""
import argparse
from contextlib import closing
import os
from pathlib import Path
import sqlite3


def copy_db(source, destination):
    src, dst = Path(source).resolve(strict=True), Path(destination)
    if not src.stat().st_size:
        raise ValueError("Empty database")
    fd = os.open(dst, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    os.close(fd)
    try:
        with closing(sqlite3.connect(src.as_uri()+"?mode=ro", uri=True)) as origin, closing(sqlite3.connect(dst)) as target:
            origin.backup(target)
            tables = {r[0] for r in target.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if (not {"agents", "runs"} <= tables or target.execute("PRAGMA integrity_check").fetchall() != [("ok",)]
                    or target.execute("PRAGMA foreign_key_check").fetchone()):
                raise ValueError("Invalid lab snapshot")
    except BaseException:
        dst.unlink(missing_ok=True)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source")
    parser.add_argument("destination")
    args = parser.parse_args()
    copy_db(args.source, args.destination)
