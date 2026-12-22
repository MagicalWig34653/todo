#!/bin/sh
# Keep the user table schema inside the shared E2E fixture helper.
set -eu
cd "$(dirname "$0")"
python3 - <<'PY'
import re
from pathlib import Path

insert_user = re.compile(
    r"\binsert\s+(?:(?:or\s+\w+|ignore)\s+)?into\s+"
    r"(?:[`\"\[]?\w+[`\"\]]?\s*\.\s*)?[`\"\[]?users\b",
    re.IGNORECASE,
)
violations = []
for path in sorted(Path('.').rglob('*')):
    if path.suffix not in {'.py', '.sh', '.sql'} or path == Path('e2e_lib.py') or not path.is_file():
        continue
    text = path.read_text(encoding='utf-8')
    for match in insert_user.finditer(text):
        line = text.count('\n', 0, match.start()) + 1
        violations.append(f'{path}:{line}')
if violations:
    print('Create E2E accounts through e2e_lib.py. Direct user inserts found in:')
    print('\n'.join(violations))
    raise SystemExit(1)
print('All E2E account inserts use e2e_lib.py.')
PY
