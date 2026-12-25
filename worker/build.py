"""Build a reproducible pure Python wheel with no network or build dependencies."""
from base64 import urlsafe_b64encode
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo

root = Path(__file__).parent
name = "agentlab_worker-0.9.0"
info = name + ".dist-info/"
out = root / (name + "-py3-none-any.whl")
parts = {"agentlab/" + f.name: f.read_bytes() for f in sorted((root / "agentlab").glob("*.py"))}
parts[info+"METADATA"] = b"Metadata-Version: 2.1\nName: agentlab-worker\nVersion: 0.9.0\nRequires-Python: >=3.11\n\n"
parts[info+"WHEEL"] = b"Wheel-Version: 1.0\nGenerator: agentlab\nRoot-Is-Purelib: true\nTag: py3-none-any\n"
parts[info+"entry_points.txt"] = b"[console_scripts]\nagentlab = agentlab.cli:main\n"
records = []
with ZipFile(out, "w") as wheel:
    for path, body in parts.items():
        wheel.writestr(ZipInfo(path), body)
        digest = urlsafe_b64encode(sha256(body).digest()).decode().rstrip("=")
        records.append(f"{path},sha256={digest},{len(body)}")
    records.append(info+"RECORD,,")
    wheel.writestr(ZipInfo(info+"RECORD"), "\n".join(records)+"\n")
print(sha256(out.read_bytes()).hexdigest(), out.name)
