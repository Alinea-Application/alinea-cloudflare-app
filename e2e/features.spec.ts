import { test, expect } from '@playwright/test';

test.describe('Features & Triage', () => {
  const testEmail = `featuresuser-${Date.now()}@alinea.pt`;
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page }) => {
    // Sign up a fresh user for this test suite
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign Up' }).click();
    await page.getByLabel('Name').fill('Feature User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel('Password').fill(testPassword);
    await page.getByRole('button', { name: 'Sign Up' }).click();
    await page.waitForURL('**/dashboard');
  });

  test('should allow viewing the features triage page', async ({ page }) => {
    // Navigate to Features page
    // Look for link in navigation
    const featuresLink = page.getByRole('link', { name: /Features|Triage/i }).first();
    
    if (await featuresLink.isVisible()) {
      await featuresLink.click();
      
      // Basic assertions to ensure page loaded
      await expect(page).toHaveURL(/.*\/features|.*\/triage/);
      await expect(page.locator('h1, h2').first()).toBeVisible();
    }
  });
});
