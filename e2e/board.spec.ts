import { test, expect } from '@playwright/test';

test.describe('Board Page', () => {
  test('should load the application and show login or dashboard', async ({ page }) => {
    // Navigate to the root (which redirects to login or dashboard)
    await page.goto('/');
    
    // Just a simple check to ensure the app boots without crashing
    const pageTitle = await page.title();
    expect(pageTitle).not.toBe('');
  });
});
