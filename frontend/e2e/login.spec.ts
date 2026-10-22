import { test, expect } from '@playwright/test';

test.describe('Authentication Flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
  });

  test('successful login with valid credentials', async ({ page }) => {
    // Fill login form
    await page.fill('input[name="username"]', 'admin');
    await page.fill('input[name="password"]', 'admin123');
    
    // Submit and verify
    await page.click('button[type="submit"]');
    
    // Should redirect to dashboard
    await expect(page).toHaveURL('/dashboard');
    
    // Verify user menu shows admin name
    const userMenu = page.locator('.el-dropdown');
    await expect(userMenu).toBeVisible();
  });

  test('failed login with invalid password', async ({ page }) => {
    await page.fill('input[name="username"]', 'admin');
    await page.fill('input[name="password"]', 'wrong_password');
    await page.click('button[type="submit"]');
    
    // Should show error message
    await expect(page.locator('.el-message--error')).toBeVisible();
    await expect(page).toHaveURL('/login');
  });

  test('login with empty fields', async ({ page }) => {
    await page.click('button[type="submit"]');
    
    // Should show validation errors
    await expect(page.locator('.el-form-item.is-error')).toHaveCount(2);
  });
});
