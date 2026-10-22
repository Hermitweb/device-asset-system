import { test, expect } from '@playwright/test';
import { loginAsAdmin } from '../helpers/auth.helpers';

test.describe('Asset Lifecycle Management', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test('create and view asset', async ({ page }) => {
    await page.goto('/assets');
    
    // Click create button
    await page.click('[data-testid="create-asset-button"]');
    
    // Fill asset form
    await page.fill('input[name="asset_code"]', 'TEST-001');
    await page.fill('input[name="asset_name"]', 'Test Laptop Dell XPS');
    
    // Select dropdowns (mock data)
    await page.selectOption('select[name="category_id"]', '1');
    await page.selectOption('select[name="department_id"]', '1');
    
    // Save asset
    await page.click('[data-testid="save-asset-button"]');
    
    // Verify success message
    await expect(page.locator('.el-message.success')).toContainText('成功');
    
    // Verify asset appears in list
    const assetRow = page.locator('tbody').getByText('TEST-001');
    await expect(assetRow).toBeVisible();
  });

  test('transfer asset to different department', async ({ page }) => {
    await page.goto('/assets');
    
    // Open transfer modal for first asset
    await page.click('.action-transfer:first-child');
    
    // Select new department
    await page.selectOption('select[name="target_department"]', '2');
    
    // Add remark
    await page.fill('textarea[name="remark"]', 'Transfer for project assignment');
    
    // Submit transfer
    await page.click('[data-testid="submit-transfer-button"]');
    
    // Wait for approval workflow
    await expect(page.locator('.el-message')).toContainText('调拨申请已提交');
  });

  test('repair process for asset', async ({ page }) => {
    await page.goto('/repairs');
    
    // Create repair request
    await page.click('[data-testid="create-repair-button"]');
    
    // Fill repair details
    await page.selectOption('select[name="asset_id"]', '1');
    await page.fill('textarea[name="issue_description"]', 'Screen flickering issue');
    await page.fill('input[name="estimated_cost"]', '500');
    
    // Submit
    await page.click('[data-testid="submit-repair-button"]');
    await expect(page.locator('.el-message')).toContainText('维修申请已创建');
  });
});
