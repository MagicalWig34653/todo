import { expect, type Page } from './systemprotokolle';

/** The overview lists only projects of the "Projektmanagement" view: switch to it once through the project page (as reviews-bulk does). */
export async function showManagementView(page: Page, projectID: string) {
	await page.goto(`/project/${projectID}`);
	if (!(await page.getByTestId('project-tabs').isVisible())) {
		await page.getByTestId('display-menu').click();
		await page.getByTestId('mode-management').click();
		await page.keyboard.press('Escape');
	}
	await expect(page.getByTestId('project-tabs')).toBeVisible();
}
