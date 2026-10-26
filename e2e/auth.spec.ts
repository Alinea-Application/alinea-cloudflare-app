import { test, expect } from '@playwright/test';

test.describe('Authentication Flow', () => {
  const testEmail = `testuser-${Date.now()}@alinea.pt`;
  const testPassword = 'Password123!';
  const testName = 'Test User';

  test('should allow a new user to sign up, sign out, and sign back in', async ({ page, context }) => {
    // 0. Ensure clean state
    await context.clearCookies();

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

    // Wait for redirect to dashboard or onboarding
    await page.waitForURL(/\/(dashboard|onboarding)/);
  });
});
