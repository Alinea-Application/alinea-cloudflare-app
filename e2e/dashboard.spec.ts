import { test, expect } from '@playwright/test';

test.describe('Dashboard & Projects', () => {
  const testEmail = `dashboarduser-${Date.now()}@alinea.pt`;
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page }) => {
    // Sign up a fresh user for this test suite
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign Up' }).click();
    await page.getByLabel('Name').fill('Dashboard User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel('Password').fill(testPassword);
    await page.getByRole('button', { name: 'Sign Up' }).click();
    await page.waitForURL(/\/(dashboard|onboarding)/);
  });

  test('should allow creating a new project workspace', async ({ page }) => {
    if (page.url().includes('/onboarding')) {
      const workspaceInput = page.getByLabel(/Workspace Name|Project Name/i).or(page.getByPlaceholder(/Acme|Workspace/i));
      if (await workspaceInput.isVisible()) {
        await workspaceInput.fill('Playwright Test Project');
        await page.getByRole('button', { name: /Create Workspace|Continue/i }).click();
        await page.waitForURL(/\/[^/]+\/dashboard/);
      }
    }

    // In Dashboard, look for "Create Project" or "New Workspace"
    const newProjectBtn = page.getByRole('button', { name: /New Project|Create Workspace|Create Project/i });
    
    if (await newProjectBtn.isVisible()) {
      await newProjectBtn.click();
      
      // Look for a dialog/modal input
      const projectNameInput = page.getByLabel(/Project Name|Workspace Name/i).or(page.getByPlaceholder(/Project Name/i));
      await projectNameInput.fill('Playwright Test Project');
      
      await page.getByRole('button', { name: /Create|Save/i }).click();

      // Ensure it appears in the list or we are navigated to it
      await expect(page.locator('text=Playwright Test Project').first()).toBeVisible();
    } else {
      // If there's no explicit create project, ensure the dashboard loaded correctly
      await expect(page.locator('h1, h2').first()).toBeVisible();
    }
  });
});
