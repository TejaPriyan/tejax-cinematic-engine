import sys, unittest
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

def have(mod):
    try:
        __import__(mod); return True
    except ImportError:
        return False
