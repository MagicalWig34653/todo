import { describe, expect, it } from 'vitest';
import * as access from '../src/lib/access.js';
import * as brainMandate from '../src/lib/brainMandate.js';
import * as cardTabs from '../src/lib/cardTabs.js';
import * as commandCenter from '../src/lib/commandCenter.js';
import * as deployBranch from '../src/lib/deployBranch.js';
import * as notify from '../src/lib/notify.js';
import * as oauth from '../src/lib/oauth.js';
import * as pipeline from '../src/lib/pipeline.js';
import * as projectTree from '../src/lib/projectTree.js';
import * as reviewNoteLock from '../src/lib/reviewNoteLock.js';
import * as reviewUndo from '../src/lib/reviewUndo.js';
import * as seats from '../src/lib/seats.js';
import * as sidebarAttention from '../src/lib/sidebarAttention.js';
import * as syncState from '../src/lib/syncState.js';
import * as taskGraph from '../src/lib/taskGraph.js';

/** Card F3B8C445 (Nachforderung): exports that no page or component used (only tests) are gone; nothing reintroduces them. */
const dead: Record<string, [Record<string, unknown>, string[]]> = {
	access: [access, ['maxRole', 'splitRoots']],
	brainMandate: [brainMandate, ['filterProjects', 'toggleProject', 'selectionProblem', 'saveKind']],
	oauth: [oauth, ['resolveGrantProjects', 'projectsWith', 'wouldLeaveEmpty', 'duplicateConnectionIDs', 'surplusConnectionIDs']],
	cardTabs: [cardTabs, ['DATA_TABS']],
	commandCenter: [commandCenter, ['REFRESH_MS', 'questionsOf', 'isEmptyOverview']],
	deployBranch: [deployBranch, ['branchSelection']],
	notify: [notify, ['mailStateKey']],
	pipeline: [pipeline, ['STEP_OF_ROLE']],
	projectTree: [projectTree, ['planMoveTo']],
	reviewNoteLock: [reviewNoteLock, ['isReviewAccept']],
	reviewUndo: [reviewUndo, ['REVIEW_UNDO_WINDOW_MS']],
	seats: [seats, ['codexText']],
	sidebarAttention: [sidebarAttention, ['totalMark']],
	syncState: [syncState, ['filterSync', 'sortSync', 'syncCounts']],
	taskGraph: [taskGraph, ['buildTaskGraph']]
};

describe('unused exports stay removed', () => {
	for (const [file, [mod, names]] of Object.entries(dead)) {
		it(file, () => expect(names.filter((n) => n in mod)).toEqual([]));
	}
});
