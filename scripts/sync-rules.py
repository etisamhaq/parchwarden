#!/usr/bin/env python3
"""Copy the rule pack into the website after changing it."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
pack = json.loads((root / 'backend/reviews/rulepacks/dora.json').read_text())
keys = ('id', 'title', 'reference', 'applies_to', 'severity', 'requirement', 'clause')
out = {'version': pack['version'], 'rules': [{k: r[k] for k in keys} for r in pack['rules']]}
(root / 'frontend/src/site/rules.json').write_text(json.dumps(out, indent=1, ensure_ascii=False) + '\n')
