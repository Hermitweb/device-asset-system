import { Page, expect } from '@playwright/test';

export async function loginAsAdmin(page: Page) {
  await page.goto('/login');
  await page.fill('input[name="username"]', 'admin');
  await page.fill('input[name="password"]', 'admin123');
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL('/dashboard');
}

export async function logout(page: Page) {
  const dropdown = page.locator('.el-dropdown');
  await dropdown.click();
  await page.click('.el-dropdown-menu__item[role="menuitem"]');
  await expect(page).toHaveURL('/login');
}
