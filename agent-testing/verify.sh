#!/bin/sh
# Run from agent-testing/ with a POSIX Python installation.
set -eu
python3 -m unittest discover -s tests -v
python3 -m reliability.benchmark
python3 -m reliability.golden
python3 -m reliability.checks
python3 -m reliability.report --out output/legacy
python3 -m reliability.regrade output/legacy/trials.json > output/regraded.json
python3 -m reliability.suite --baseline reliability.agents:unsafe --strict --out output/comparison
python3 -m reliability.suite --agent examples.pilot_agent:build --strict --out output/pilot
