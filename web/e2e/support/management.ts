import type { Page } from './systemprotokolle';
import { chooseMode } from './project';

/** The overview lists only projects of the "Projektmanagement" view: switch to it once through the project page (as reviews-bulk does). */
export async function showManagementView(page: Page, projectID: string) {
	await page.goto(`/project/${projectID}`);
	await chooseMode(page, 'management');
}
