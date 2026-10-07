import { test, expect } from '@playwright/test';

test.describe('Authentication Flow', () => {
  const testEmail = `testuser-${Date.now()}@alinea.pt`;
  const testPassword = 'Password123!';
  const testName = 'Test User';

  test('should allow a new user to sign up, sign out, and sign back in', async ({ page }) => {
    // 1. Navigate to Login Page
    await page.goto('/login');
    
    // Switch to Sign Up mode
    await page.getByRole('button', { name: 'Sign Up' }).click();

    // Fill in sign up credentials
    await page.getByLabel('Name').fill(testName);
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel('Password').fill(testPassword);
    
    // Submit Sign Up
    await page.getByRole('button', { name: 'Sign Up' }).click();

    // Wait for redirect to dashboard
    await page.waitForURL('**/dashboard');
    await expect(page).toHaveURL(/.*\/dashboard/);

    // 2. Sign Out
    // Look for user menu in the dashboard header
    // Using a broader selector for the profile dropdown or sign out button
    const userMenu = page.locator('button:has-text("Sign Out"), button:has-text("Logout"), button:has-text("Test User"), [aria-label="User menu"]');
    if (await userMenu.first().isVisible()) {
      await userMenu.first().click();
    }
    
    // Fallback: If there's a direct sign out text visible after clicking menu
    const signOutBtn = page.locator('text=Sign Out, text=Logout, text=Log out').first();
    if (await signOutBtn.isVisible()) {
      await signOutBtn.click();
    }

    // Verify redirected back to login
    await page.waitForURL('**/login');
    await expect(page).toHaveURL(/.*\/login/);

    // 3. Sign In again
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel('Password').fill(testPassword);
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Verify successful login
    await page.waitForURL('**/dashboard');
    await expect(page).toHaveURL(/.*\/dashboard/);
  });
});
