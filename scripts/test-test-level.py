#!/usr/bin/env python3
"""Tests for the selection of the three test levels (scripts/test_level.py)."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
import os
import re
import subprocess
import sys
import unittest

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_docs  # noqa: E402
import test_level as tl  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


def select(*paths, diff='', **kw):
    """Selection with a fake diff, so a test does not depend on the git history."""
    return tl.select(list(paths), diff=lambda path: diff, **kw)


class Selection(unittest.TestCase):
    def test_docs_only(self):
        for paths in (['README.md'], ['docs/STATUS.md', 'docs/screenshots/a.png'], ['AGENTS.md', 'docs/skizzen/x.html']):
            got = select(*paths)
            self.assertEqual(got['level'], 'docs', paths)
            self.assertEqual((got['web'], got['swift'], got['specs'], got['site'], got['catalog']), (False, [], '', False, False))

    def test_texts_read_by_tests_run_those_tests(self):
        got = select('docs/GESTALTUNG.md')
        self.assertEqual((got['level'], got['web']), ('small', True))
        got = select('docs/MCP-PARITAET.md')
        self.assertEqual(got['level'], 'small')
        self.assertIn('TodoKitTests.UsageTests', got['swift'])

    def test_small_web_change(self):
        got = select('web/src/lib/timeline.ts', 'web/tests/timeline.test.ts', 'docs/STATUS.md')
        self.assertEqual((got['level'], got['web'], got['swift'], got['specs']), ('small', True, [], 'timeline:chromium'))

    def test_small_changed_spec_runs_that_spec(self):
        got = select('web/e2e/calendar.spec.ts')
        self.assertEqual((got['level'], got['specs'], got['web']), ('small', 'calendar:chromium', True))

    def test_catalog_page_runs_the_catalog(self):
        got = select('web/src/routes/catalog/+page.svelte')
        self.assertEqual((got['level'], got['catalog']), ('small', True))

    def test_docs_site_is_small(self):
        got = select('docs-site/home.html')
        self.assertEqual((got['level'], got['site'], got['web']), ('small', True, False))

    def test_small_backend_change_runs_its_test_classes(self):
        got = select('Sources/TodoKit/MCP/MCPCompact.swift')
        self.assertEqual((got['level'], got['swift'], got['web']), ('small', ['TodoKitTests.MCPCompactTests'], False))
        got = select('Tests/TodoKitTests/TimelineTests.swift')
        self.assertEqual((got['level'], got['swift']), ('small', ['TodoKitTests.TimelineTests']))

    def test_every_risk_area_is_full(self):
        risk = {
            'login': 'web/src/lib/webauthn.ts',
            'login (backend)': 'Sources/TodoKit/Auth/AuthController.swift',
            'rights': 'web/src/lib/access.ts',
            'rights (backend)': 'Sources/TodoKit/Sharing/EffectiveAccess.swift',
            'secrets': 'Sources/TodoKit/LiveSession/SecretFilter.swift',
            'encryption': 'Sources/TodoKit/ServerSettings/SettingsCrypto.swift',
            'migration': 'Sources/TodoKit/Models/Migrations.swift',
            'delete': 'web/src/lib/components/trash/TrashView.svelte',
            'delete (bundles)': 'web/src/lib/deletionBundles.ts',
            'mail': 'Sources/TodoKit/Mail/MailService.swift',
            'update': 'deploy/swarm/update.sh',
            'deploy': 'web/src/lib/deploy.ts',
            'installation': 'compose.yaml',
            'image': 'Dockerfile',
            'CI file': '.github/workflows/ci.yml',
            'test tool': 'scripts/test_level.py',
            'test helper': 'Tests/TodoKitTests/TestSupport.swift',
            'e2e helper': 'web/e2e/support/session.ts',
            'security test': 'Tests/TodoKitTests/OAuthTests.swift',
            'dependency': 'Package.resolved',
            'web dependency': 'web/package-lock.json',
            'site dependency': 'docs-site/package.json',
            'shared core (catalog)': 'web/src/lib/components/ui/button/button.svelte',
            'shared core (api)': 'web/src/lib/api.ts',
            'shared core (backend)': 'Sources/TodoKit/Routes.swift',
            'API contract': 'contracts/openapi.yaml',
            'embedded manual': 'docs/agent-manual.md',
            'unknown file': 'somewhere/new.thing',
        }
        for why, path in risk.items():
            got = select(path)
            self.assertEqual(got['level'], 'full', f'{why}: {path}')
            self.assertEqual((got['web'], got['site'], got['catalog'], got['swift'], got['specs']),
                             (True, True, True, [], ''), why)

    def test_risky_changed_lines_make_a_harmless_file_full(self):
        for line in ('+  await api.deleteTask(id);', '-  if (!permission) return;', '+const token = "x";',
                     '+<Button>Endgültig löschen</Button>'):
            self.assertEqual(select('web/src/lib/timeline.ts', diff=line)['level'], 'full', line)

    def test_one_risky_file_makes_the_whole_change_full(self):
        self.assertEqual(select('web/src/lib/timeline.ts', 'Package.resolved')['level'], 'full')

    def test_forced_and_unreadable_changes_are_full(self):
        self.assertEqual(select('README.md', force=True)['level'], 'full')
        self.assertEqual(select()['level'], 'full')

    def test_deleted_test_file_is_full(self):
        self.assertEqual(select('Tests/TodoKitTests/GoneTests.swift')['level'], 'full')

    def test_every_named_test_class_exists(self):
        sources = '\n'.join(p.read_text() for p in (ROOT / 'Tests/TodoKitTests').glob('*.swift'))
        for path, classes in list(tl.SWIFT_AREAS) + list(tl.TEXT_CHECKED.values()):
            for name in classes or []:
                self.assertRegex(sources, rf'class {name}\b', name)


class Gate(unittest.TestCase):
    FULL = select('Package.resolved')

    def needs(self, selection, **results):
        needs = {job: {'result': 'skipped', 'outputs': {}} for job in tl.JOBS}
        needs['level'] = {'result': 'success', 'outputs': tl.outputs(selection)}
        for job in tl.expected(needs['level']['outputs']):
            needs[job] = {'result': 'success'}
        needs.update({job: {'result': result} for job, result in results.items()})
        return needs

    def test_skipped_on_purpose_is_fine(self):
        for selection in (select('README.md'), select('web/src/lib/timeline.ts'), self.FULL):
            self.assertEqual(tl.gate(self.needs(selection)), [], selection['level'])

    def test_full_runs_the_changed_specs_against_the_backend_of_the_branch(self):
        got = select('Sources/TodoKit/MCP/MCPSharingTools.swift', 'web/e2e/calendar.spec.ts', 'web/e2e/polish-pages.spec.ts',
                     'web/e2e/support/stack.ts', 'web/e2e/gone.spec.ts')
        self.assertEqual((got['level'], got['branch_specs']), ('full', 'calendar'))
        self.assertIn('web-e2e-branch', tl.expected(tl.outputs(got)))
        without = tl.outputs(select('Sources/TodoKit/MCP/MCPSharingTools.swift'))
        self.assertEqual(without['branch_specs'], '')
        self.assertNotIn('web-e2e-branch', tl.expected(without))

    def test_jobs_per_level(self):
        self.assertEqual(tl.expected(tl.outputs(select('README.md'))), ['docs'])
        self.assertEqual(tl.expected(tl.outputs(select('web/src/lib/timeline.ts'))), ['docs', 'web', 'web-e2e'])
        self.assertEqual(tl.expected(tl.outputs(select('Sources/TodoKit/MCP/MCPCompact.swift'))), ['docs', 'backend-small'])
        full = tl.expected(tl.outputs(self.FULL))
        self.assertEqual(sorted(full), sorted(set(tl.JOBS) - {'level', 'web-e2e', 'backend-small', 'web-e2e-branch'}))

    def test_expected_jobs_must_succeed(self):
        for result in ('failure', 'cancelled', 'skipped'):
            self.assertEqual(len(tl.gate(self.needs(self.FULL, **{'backend-tests': result}))), 1, result)

    def test_a_failed_or_cancelled_extra_job_is_not_green(self):
        self.assertTrue(tl.gate(self.needs(select('README.md'), site='failure')))
        self.assertTrue(tl.gate(self.needs(select('README.md'), web='cancelled')))

    def test_failed_selection_is_not_green(self):
        needs = self.needs(self.FULL)
        needs['level'] = {'result': 'failure', 'outputs': {}}
        self.assertTrue(tl.gate(needs))


class MainRuns(unittest.TestCase):
    """What a push to main is compared with, and when the run of its pull request already tested the same files."""

    NOW = datetime(2027, 1, 2, 12, tzinfo=timezone.utc)

    def base(self, *runs):
        answer = {'workflow_runs': [{'head_sha': sha, 'event': event} for sha, event in runs]}
        return tl.tested_base('c3', ancestors=lambda sha: ['c3', 'c2', 'c1'], api=lambda path: answer)

    def test_compares_with_the_newest_commit_that_was_tested(self):
        self.assertEqual(self.base(('c3', 'push'), ('c1', 'push')), 'c3')
        # c3 and c2 were replaced while they waited: their changes belong to this run.
        self.assertEqual(self.base(('c1', 'push')), 'c1')
        self.assertEqual(self.base(('c2', 'workflow_dispatch'), ('c1', 'push')), 'c2')
        # A pull request run is no run of main, and nothing tested means a full run.
        self.assertEqual(self.base(('c3', 'pull_request')), '')
        self.assertEqual(tl.select_event('push', {'before': '', 'after': 'HEAD'}, tl.MAIN)['level'], 'full')

    def proof(self, level='full', same_base=True, **change):
        facts = {'tree': 'tree', 'repo': 'o/r', 'age': timedelta(hours=1), 'status': 'ahead', 'files': ['Sources/a.swift'],
                 'job': 'test-scope (full)', 'conclusion': 'success', **change}
        answers = {
            'actions/workflows/ci.yml/runs?event=pull_request&status=success&per_page=50': {'workflow_runs': [{
                'id': 7, 'html_url': 'https://example.test/7', 'head_sha': 'head', 'head_commit': {'tree_id': facts['tree']},
                'head_repository': facts['repo'] and {'full_name': facts['repo']},
                'updated_at': (self.NOW - facts['age']).isoformat()}]},
            'compare/before...head': {'status': facts['status'], 'files': [{'filename': f} for f in facts['files']]},
            'actions/runs/7/jobs?per_page=100': {'jobs': [{'name': facts['job'], 'conclusion': facts['conclusion']}]},
        }
        return tl.proof(level, 'before', same_base, 'tree', 'o/r', now=self.NOW, api=answers.__getitem__)

    def test_a_full_run_of_the_same_files_counts(self):
        self.assertEqual(self.proof(), 'https://example.test/7')
        self.assertEqual(self.proof('small', same_base=False), 'https://example.test/7')

    def test_a_smaller_run_counts_only_for_the_same_change(self):
        self.assertEqual(self.proof('small', job='test-scope (small)'), 'https://example.test/7')
        self.assertIsNone(self.proof('small', same_base=False, job='test-scope (small)'))
        self.assertIsNone(self.proof('full', job='test-scope (small)'))

    def test_anything_unclear_is_no_proof(self):
        for change in ({'tree': 'other'}, {'repo': 'fork/r'}, {'repo': None}, {'age': timedelta(hours=25)},
                       {'status': 'diverged'}, {'files': ['Package.resolved']}, {'files': ['web/package-lock.json']},
                       {'files': [str(n) for n in range(300)]}, {'conclusion': 'failure'}, {'job': 'Backend build'}):
            self.assertIsNone(self.proof(**change), change)

    def test_a_proven_commit_keeps_its_level_and_the_credentials_check(self):
        for paths in (['Package.swift'], ['web/src/lib/timeline.ts']):
            level = select(*paths)['level']
            out = tl.outputs(tl.reused(select(*paths), 'https://example.test/7'))
            self.assertEqual((out['level'], tl.expected(out)), (level, ['docs']))
            self.assertEqual((out['web'], out['site'], out['catalog'], out['specs'], out['branch_specs'], out['swift']),
                             ('false', 'false', 'false', '', '', '[]'))
            needs = {job: {'result': 'success' if job == 'docs' else 'skipped'} for job in tl.JOBS}
            needs['level'] = {'result': 'success', 'outputs': out}
            self.assertEqual(tl.gate(needs), [])
            needs['docs'] = {'result': 'skipped'}
            self.assertTrue(tl.gate(needs))


class DocsCheck(unittest.TestCase):
    def test_broken_relative_link(self):
        found = check_docs.problems('docs/x.md', 'see [a](missing.md) and [b](STATUS.md#top) and [c](https://e.invalid/y)')
        self.assertEqual(found, ['docs/x.md: broken link missing.md'])

    def test_code_is_not_a_link(self):
        self.assertEqual(check_docs.problems('docs/x.md', '`[a](nope)`\n```\n[b](nope)\n```\n'), [])

    def test_credentials(self):
        for text in ('-----BEGIN ' + 'PRIVATE KEY-----', 'ghp_' + 'a' * 36, 'sk-ant-' + 'a' * 40):
            self.assertEqual(len(check_docs.problems('docs/x.md', text)), 1, text[:8])


class Workflows(unittest.TestCase):
    def read(self, name):
        return (ROOT / '.github/workflows' / name).read_text()

    def test_ci_has_every_job_and_the_collecting_job(self):
        ci = self.read('ci.yml')
        self.assertIn("name: test-scope (${{", ci)
        for job in tl.JOBS:
            self.assertRegex(ci, rf'(?m)^  {job}:$')
        gate = ci[ci.index('\n  gate:'):]
        for job in tl.JOBS:
            self.assertRegex(gate, rf'needs: \[[^\]]*\b{job}\b', job)

    def test_the_jobs_of_a_full_run_ask_whether_the_files_are_already_tested(self):
        ci = self.read('ci.yml')
        self.assertIn('reused: ${{ steps.select.outputs.reused }}', ci)
        for condition in re.findall(r"(?m)^    if: (.*outputs\.level == 'full'.*)$", ci):
            self.assertEqual(condition, "needs.level.outputs.level == 'full' && !needs.level.outputs.reused")

    def test_latest_and_edge_only_after_a_full_run(self):
        publish = self.read('docker-publish.yml')
        for line in (line for line in publish.splitlines() if 'type=edge' in line or 'value=latest' in line):
            self.assertIn("steps.scope.outputs.full == 'true'", line)
        self.assertIn('scripts/test_level.py is-full', publish)

    def test_nightly_runs_on_a_schedule(self):
        nightly = self.read('nightly.yml')
        self.assertIn('cron:', nightly)
        self.assertIn('scripts/test_level.py nightly', nightly)

    def test_browser_tests_follow_the_published_image(self):
        # Started side by side with the publication, they would look for an image that does not exist yet.
        started = []
        tl.start_full_runs('o/r', lambda *args: started.append(args[2]))
        self.assertEqual(started, ['ci.yml', 'docker-publish.yml'])
        self.assertNotIn("workflow_run.event == 'push'", self.read('e2e.yml'))


class BrowserShards(unittest.TestCase):
    """e2e.yml deals the full browser list out to several runners: together they must run all of it, each entry once."""

    def runs(self, shard=''):
        env = {**os.environ, 'E2E_LIST': '1', 'E2E_SHARD': shard}
        return subprocess.run(['sh', str(ROOT / 'scripts/e2e-ci.sh'), 'image'], env=env, capture_output=True, text=True, check=True).stdout.split()

    def test_the_shards_of_the_workflow_cover_the_full_list(self):
        workflow = (ROOT / '.github/workflows/e2e.yml').read_text(encoding='utf-8')
        matrix = re.search(r"\|\| '\[([\d,]+)\]'", workflow).group(1).split(',')
        parts = int(re.search(r"format\('\{0\}/(\d+)', matrix\.shard\)", workflow).group(1))
        self.assertEqual(matrix, [str(i) for i in range(1, parts + 1)])
        whole = self.runs()
        dealt = [run for i in matrix for run in self.runs(f'{i}/{parts}')]
        self.assertEqual(sorted(dealt), sorted(whole))
        self.assertIn('passkey-flow:chromium', whole)
        self.assertIn('mobile-wide-card:webkit', whole)

    def test_a_shard_outside_the_range_is_an_error(self):
        with self.assertRaises(subprocess.CalledProcessError):
            self.runs('6/5')


if __name__ == '__main__':
    unittest.main()
