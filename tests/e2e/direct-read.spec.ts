import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    localStorage.clear();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase('lifeos-kline');
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  });
  await page.reload();
});

test('设置页同源直读验证：点一下能出结果（空库环境下三家来源库为看不到）', async ({ page }) => {
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('direct-read-probe')).toBeVisible();
  await page.getByTestId('direct-read-run').click();
  await expect(page.getByTestId('direct-read-results')).toBeVisible();
  // 全新浏览器环境里三家来源库都不存在，应诚实报“看不到”，而不是报错或卡住。
  await expect(page.getByTestId('direct-read-results')).toContainText('钱在哪');
  await expect(page.getByTestId('direct-read-results')).toContainText('生息');
  await expect(page.getByTestId('direct-read-results')).toContainText('阅迹');
  await expect(page.getByTestId('direct-read-results')).toContainText('看不到');
  await expect(page.getByTestId('direct-read-copy')).toBeVisible();
});
