FROM python:3.13-slim
WORKDIR /opt/lab
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY reliability/domains.json reliability/domains.py reliability/__init__.py reliability/worker.py reliability/agents.py reliability/checks.py reliability/sdk.py reliability/scenarios.py reliability/suite.py reliability/providers.py ./reliability/
COPY examples/pilot_agent.py ./examples/
USER 65532:65532
ENTRYPOINT ["python","-m","reliability.worker"]
