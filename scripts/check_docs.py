#!/usr/bin/env python3
"""The short check of test level "docs": relative links in Markdown files exist, no credentials in texts.

    check_docs.py    check every tracked text file, exit 1 on findings
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LINK = re.compile(r'\]\(<?([^)>\s]+)>?(?:\s+"[^"]*")?\)')
CODE = re.compile(r'```.*?```|`[^`\n]*`', re.S)
SECRETS = re.compile(r'-----BEGIN [A-Z ]*PRIVATE KEY-----\s*(?:[A-Za-z0-9+/=]{20}|$)|gh[pousr]_[A-Za-z0-9]{36}|'
                     r'github_pat_[A-Za-z0-9_]{60}|sk-(?:ant|proj)-[A-Za-z0-9_-]{32}|AKIA[0-9A-Z]{16}')


def problems(path, text):
    found = [f'{path}: looks like a credential ({match[0][:12]}…)' for match in SECRETS.finditer(text)]
    if path.endswith('.md') and not path.startswith('docs-site/'):   # site links point into the built site
        for target in LINK.findall(CODE.sub('', text)):
            name = target.split('#')[0]
            if name and not re.match(r'[a-z][a-z0-9+.-]*:', name) and not (ROOT / path).parent.joinpath(name).exists():
                found.append(f'{path}: broken link {target}')
    return found


def main():
    listed = subprocess.run(['git', 'ls-files', '-z', '*.md', '*.txt', 'docs/*.html', 'docs/*.json'], cwd=ROOT,
                            capture_output=True, check=True).stdout.decode()
    found = [p for path in listed.split('\0') if path
             for p in problems(path, (ROOT / path).read_text(errors='replace'))]
    print('\n'.join(found) or 'links and credentials ok')
    return 1 if found else 0


if __name__ == '__main__':
    sys.exit(main())
