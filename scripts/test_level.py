#!/usr/bin/env python3
"""Selects the test level of a change and judges the result (.github/workflows/ci.yml).

docs: only texts. small: only the tests of the changed area. full: everything.
Anything that is not clearly harmless is full (sign-in, rights, secrets, encryption, migrations, deleting, mail, updates,
deploy, CI and test tools, dependencies, shared core, unknown files).

    test_level.py select        write level and job flags of the current GitHub event to GITHUB_OUTPUT
    test_level.py gate          exit 1 unless every job needed for the level succeeded (env NEEDS = toJSON(needs))
    test_level.py is-full SHA   write full=true/false: does this commit have a green `test-scope (full)`?
    test_level.py nightly       start the full runs unless the current main commit already has a green one
"""
from datetime import datetime, timedelta, timezone
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JOBS = ('level', 'docs', 'web', 'web-e2e', 'component-catalog', 'site', 'deploy-scripts', 'backend-small', 'backend-build',
        'backend-tests', 'backend-e2e', 'deploy-folders', 'agent-start-right', 'sign-in-pages', 'deploy-pages', 'web-e2e-branch')
SMALL_ONLY = ('web-e2e', 'backend-small')
MAIN = 'refs/heads/main'
# Only main stores the caches built from these files, so a change of them always gets its own run there.
CACHED = {'Package.swift', 'Package.resolved', 'web/package-lock.json', 'docs-site/package-lock.json'}

# Backend sources that may run alone: pure computation and answer shaping, no sign-in, rights, writes or deletes.
SWIFT_AREAS = [
    (r'Sources/TodoKit/CommandCenter/DashboardSummary\.swift', ['DashboardSummaryTests']),
    (r'Sources/TodoKit/MCP/MCPCompact\.swift', ['MCPCompactTests']),
    (r'Sources/TodoKit/Voice/Conversation/(BargeInGate|ConversationState|PhoneText)\.swift',
     ['VoiceConversationStateTests', 'RealtimeDeviceTestFollowUpTests']),
    (r'Sources/TodoKit/Seats/SeatsPipeline\.swift', ['SeatsPipelineTests', 'SeatsPipelineContractTests']),
]
# Texts that a test reads: (runs the web job, Swift test classes).
TEXT_CHECKED = {
    'CLAUDE.md': (True, []),
    'docs/GESTALTUNG.md': (True, []),
    'docs/KONFIGURATION.md': (True, []),
    'docs/MCP-PARITAET.md': (False, ['UsageTests', 'PipelineStage2Tests', 'PipelineExecutionTests']),
}
RISK_WORDS = ('auth', 'oauth', 'webauthn', 'passkey', 'consent', 'recover', 'setup', 'access', 'permission', 'role', 'mandate',
              'delet', 'trash', 'secret', 'token', 'password', 'crypt', 'encrypt', 'secur', 'mail', 'email', 'invit', 'shar',
              'account', 'admin', 'deploy', 'connect', 'webhook', 'push', 'lock', 'confirm', 'github', 'brain', 'agent',
              'runner', 'migrat', 'update', 'install')
RISK_LINE = re.compile(r'delet|destroy|lösch|passkey|webauthn|oauth|token|secret|password|permission|encrypt|sendmail', re.I)
SHARED_WEB = re.compile(r'web/src/(app\.(html|d\.ts)|hooks|service-worker|routes/(\+|\[)|routes/layout\.css|lib/(components/ui/|'
                        r'theme|(api|workspace\.svelte|routing|navigate|syncState|viewCache|viewStore|liveRefresh|utils|index)\.ts))')
TEXT_SUFFIXES = ('.md', '.txt', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.pdf', '.html')
# Same list as SKIP in scripts/e2e-ci.sh: these specs need a special backend or only take pictures.
SKIPPED_SPECS = {'mail', 'server-settings', 'review-variants-demo', 'polish-pages', 'repo-line-stability', 'deploy-variant-a',
                 'deploy-folders', 'component-catalog'}


def is_docs(path):
    if path == 'docs/agent-manual.md':              # embedded into the backend and shown to agents
        return False
    if path.startswith(('docs/', 'web/screenshots/')):
        return path.endswith(TEXT_SUFFIXES)
    if path.startswith(('Sources/', 'Tests/', 'web/src/', '.github/', 'docs-site/', 'deploy/', 'scripts/', 'contracts/')):
        return False
    return path.endswith('.md')


def _risky_name(path):
    words = re.findall(r'[A-Z]+(?![a-z])|[A-Z]?[a-z]+', path)
    return any(word.lower().startswith(RISK_WORDS) for word in words)


def _risky_lines(text):
    return any(line[:1] in ('+', '-') and line[:3] not in ('+++', '---') and RISK_LINE.search(line)
               for line in text.splitlines())


def _spec(name):
    return name if name not in SKIPPED_SPECS and (ROOT / f'web/e2e/{name}.spec.ts').is_file() else None


def _small(path):
    """What a harmless file needs, as a dict; None = full."""
    if path in TEXT_CHECKED:
        web, classes = TEXT_CHECKED[path]
        return {'web': web, 'swift': classes}
    if is_docs(path):
        return {}
    if path.startswith('docs-site/'):
        dependency = path.rsplit('/', 1)[-1] in ('package.json', 'package-lock.json')
        return None if dependency else {'site': True}
    if _risky_name(path):
        return None
    for pattern, classes in SWIFT_AREAS:
        if re.fullmatch(pattern, path):
            return {'swift': classes}
    if re.fullmatch(r'Tests/TodoKitTests/\w+Tests\.swift', path):
        source = ROOT / path
        classes = re.findall(r'class (\w+Tests)\b', source.read_text()) if source.is_file() else []
        return {'swift': classes} if classes else None
    if path.startswith(('web/e2e/component-catalog', 'web/src/routes/catalog/')):
        return {'web': True, 'catalog': True}
    if match := re.fullmatch(r'web/e2e/([\w-]+)\.spec\.ts', path):
        return {'web': True, 'specs': [_spec(match[1])]}
    if SHARED_WEB.match(path):
        return None
    if re.fullmatch(r'web/tests/[\w.-]+\.test\.ts', path):
        return {'web': True}
    if path.startswith(('web/src/', 'web/static/')):
        stem = path.rsplit('/', 1)[-1].split('.')[0]
        return {'web': True, 'specs': [_spec(re.sub(r'(?<=[a-z0-9])(?=[A-Z])', '-', stem).lower())]}
    return None


def select(paths, force=False, diff=None):
    """paths: changed files; diff(path) returns the changed lines of one file."""
    found = []
    for path in paths:
        needs = _small(path)
        if needs and not is_docs(path) and diff and _risky_lines(diff(path)):
            needs = None
        found.append(needs)
    if force or not paths or None in found:
        # The published backend image is the one of main: changed browser specs need the server built from this commit.
        changed = sorted({_spec(m[1]) for path in paths if (m := re.fullmatch(r'web/e2e/([\w-]+)\.spec\.ts', path))} - {None})
        return {'level': 'full', 'web': True, 'swift': [], 'specs': '', 'site': True, 'catalog': True, 'branch_specs': ' '.join(changed)}
    swift = sorted({f'TodoKitTests.{name}' for needs in found for name in needs.get('swift', [])})
    specs = sorted({spec for needs in found for spec in needs.get('specs', []) if spec})
    flags = {key: any(needs.get(key) for needs in found) for key in ('web', 'site', 'catalog')}
    level = 'docs' if not swift and not any(flags.values()) and all(is_docs(p) for p in paths) else 'small'
    return {'level': level, 'swift': swift, 'specs': ' '.join(f'{s}:chromium' for s in specs), **flags}


def reused(selection, run):
    """The same level, proven by the pull request run `run`; only the links and credentials are checked again."""
    return {**select([]), 'level': selection['level'], 'web': False, 'site': False, 'catalog': False, 'branch_specs': '', 'reused': run}


def outputs(selection):
    """The selection as GitHub step outputs (all strings)."""
    text = {bool: lambda v: str(v).lower(), list: json.dumps, str: str}
    return {key: text[type(value)](value) for key, value in selection.items()}


def expected(out):
    """Jobs that have to succeed for the outputs of the level job."""
    if out.get('reused'):
        return ['docs']
    if out.get('level') == 'full':
        skipped = ('level', *SMALL_ONLY, *(() if out.get('branch_specs') else ('web-e2e-branch',)))
        return [job for job in JOBS if job not in skipped]
    jobs = ['docs']
    if out.get('web') == 'true':
        jobs.append('web')
    if out.get('specs'):
        jobs.append('web-e2e')
    if out.get('catalog') == 'true':
        jobs.append('component-catalog')
    if out.get('site') == 'true':
        jobs.append('site')
    if out.get('swift', '[]') != '[]':
        jobs.append('backend-small')
    return jobs


def gate(needs):
    """Problems as text; empty = green. Jobs skipped on purpose are fine, failed or cancelled ones never."""
    level = needs.get('level', {})
    if level.get('result') != 'success' or level.get('outputs', {}).get('level') not in ('docs', 'small', 'full'):
        return ['level selection did not succeed']
    required = expected(level['outputs'])
    return [f'{job}: {info["result"]}' for job, info in needs.items()
            if info['result'] != 'success' and (job in required or info['result'] != 'skipped')]


def _git(*args):
    return subprocess.run(['git', *args], capture_output=True, check=True).stdout.decode(errors='replace')


def changed_range(event_name, event, ref):
    """The two revisions to compare, or None (= full) where there is nothing reliable to compare with."""
    if event_name == 'pull_request':
        return ('HEAD^1', 'HEAD')                   # merge commit of the pull request against its base
    if event_name == 'push' and ref.startswith('refs/heads/'):
        return (event.get('before', ''), event.get('after', ''))
    return None                                     # tags, manual and nightly runs


def select_event(event_name, event, ref):
    revisions = changed_range(event_name, event, ref)
    paths = []
    if revisions:
        try:
            paths = [p for p in _git('diff', '--name-only', '--no-renames', '-z', *revisions).split('\0') if p]
        except subprocess.CalledProcessError:
            paths = []                              # new branch or rewritten history
    labels = [label['name'] for label in event.get('pull_request', {}).get('labels', [])]
    return select(paths, force='full-tests' in labels,
                  diff=lambda path: _git('diff', '-U0', '--no-renames', *revisions, '--', path))


def _gh(*args):
    return subprocess.run(['gh', *args], capture_output=True, text=True, check=True).stdout


def _api(path):
    return json.loads(_gh('api', f'repos/{os.environ["GITHUB_REPOSITORY"]}/{path}'))


def _ancestors(sha):
    return _git('rev-list', '--first-parent', '-n', '100', sha).split()


def tested_base(before, ancestors=_ancestors, api=_api):
    """The newest commit of main up to `before` that has a green run of its own, or '' (= full).

    A push that waits for its run is replaced by the next one (concurrency in ci.yml). Compared with `before` alone, the
    changes of a replaced commit would never be tested.
    """
    runs = api('actions/workflows/ci.yml/runs?branch=main&status=success&per_page=100')['workflow_runs']
    green = {run['head_sha'] for run in runs if run['event'] in ('push', 'workflow_dispatch')}
    return next((sha for sha in ancestors(before) if sha in green), '')


def proof(level, before, same_base, tree, repo, now, api=_api):
    """Address of the pull request run that already tested exactly the files `tree` of this push, or None.

    Only a green run of this repository from the last day whose branch contained `before`: then the merge it tested is the
    branch itself. A full run proves every level, a smaller one only the very same change (`same_base`).
    """
    for run in api('actions/workflows/ci.yml/runs?event=pull_request&status=success&per_page=50')['workflow_runs']:
        if run['head_commit']['tree_id'] != tree or (run['head_repository'] or {}).get('full_name') != repo:
            continue
        if now - datetime.fromisoformat(run['updated_at'].replace('Z', '+00:00')) > timedelta(hours=24):
            continue
        change = api(f'compare/{before}...{run["head_sha"]}')
        files = {f['filename'] for f in change['files']}
        if change['status'] != 'ahead' or len(files) >= 300 or files & CACHED:  # GitHub lists at most 300 files
            continue
        jobs = api(f'actions/runs/{run["id"]}/jobs?per_page=100')['jobs']
        green = {job['name'] for job in jobs if job['conclusion'] == 'success'}
        if 'test-scope (full)' in green or same_base and f'test-scope ({level})' in green:
            return run['html_url']
    return None


def select_main(event):
    """Selection of a push to main; anything unclear about the earlier runs means more tests, never fewer."""
    before = event.get('before', '')
    try:
        base = tested_base(before)
        print(f'compared with {base or "nothing"}, the last tested commit of main')
        selection = select_event('push', {**event, 'before': base}, MAIN)
        run = proof(selection['level'], before, base == before, _git('rev-parse', 'HEAD^{tree}').strip(),
                    os.environ['GITHUB_REPOSITORY'], datetime.now(timezone.utc))
    except (subprocess.CalledProcessError, KeyError, TypeError, ValueError) as error:
        print(f'full run, the earlier runs could not be read: {error!r}')
        return select([])
    if run:
        print(f'these files were already tested by {run}')
    return reused(selection, run) if run else selection


def full_run(repo, sha):
    """URL of a CI run of the commit with a green `test-scope (full)`, or None."""
    runs = json.loads(_gh('api', f'repos/{repo}/actions/workflows/ci.yml/runs?head_sha={sha}&status=success'))
    for run in runs['workflow_runs']:
        jobs = json.loads(_gh('api', f'repos/{repo}/actions/runs/{run["id"]}/jobs?per_page=100'))['jobs']
        if any(j['name'] == 'test-scope (full)' and j['conclusion'] == 'success' for j in jobs):
            return run['html_url']
    return None


def start_full_runs(repo, gh):
    # CI first: "Docker publish" waits for the newest CI run of the commit, then sets :edge and :latest; e2e.yml follows it.
    gh('workflow', 'run', 'ci.yml', '--repo', repo, '--ref', 'main')
    gh('workflow', 'run', 'docker-publish.yml', '--repo', repo, '--ref', 'main', '-f', 'publish=true')


def nightly():
    repo, sha = os.environ['GITHUB_REPOSITORY'], os.environ['GITHUB_SHA']
    if url := full_run(repo, sha):
        print(f'{sha} already has a green full run: {url}')
        return
    start_full_runs(repo, _gh)
    print(f'full runs started for {sha}')


def _write_outputs(values):
    lines = ''.join(f'{key}={value}\n' for key, value in values.items())
    print(lines, end='')
    with open(os.environ['GITHUB_OUTPUT'], 'a') as handle:
        handle.write(lines)


def main(argv):
    command = argv[0] if argv else ''
    if command == 'select':
        with open(os.environ['GITHUB_EVENT_PATH']) as handle:
            event = json.load(handle)
        name, ref = os.environ['GITHUB_EVENT_NAME'], os.environ['GITHUB_REF']
        on_main = name == 'push' and ref == MAIN
        _write_outputs(outputs(select_main(event) if on_main else select_event(name, event, ref)))
    elif command == 'gate':
        problems = gate(json.loads(os.environ['NEEDS']))
        print('\n'.join(problems) or 'all required jobs succeeded')
        return 1 if problems else 0
    elif command == 'is-full':
        _write_outputs({'full': str(bool(full_run(os.environ['GITHUB_REPOSITORY'], argv[1]))).lower()})
    elif command == 'nightly':
        nightly()
    else:
        print(__doc__, file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
