"""Deprecated: delegates to scripts/refresh-valuation-baseline.mjs (10-year CSI PE baseline)."""
import subprocess
import sys
from pathlib import Path

script = Path(__file__).with_name("refresh-valuation-baseline.mjs")
print("Notice: update-index-valuations.py is deprecated; forwarding to scripts/refresh-valuation-baseline.mjs", file=sys.stderr)
raise SystemExit(subprocess.call(["node", str(script), *sys.argv[1:]]))
