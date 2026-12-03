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

test('v0.4.6 App 化手感：全局 CSS 行为与页面过渡', async ({ page }) => {
  const styles = await page.evaluate(() => {
    const body = getComputedStyle(document.body);
    const html = getComputedStyle(document.documentElement);
    return {
      overscroll: body.overscrollBehaviorY,
      htmlOverscroll: html.overscrollBehaviorY,
      userSelect: body.userSelect,
      touchAction: body.touchAction,
      tapHighlight: body.getPropertyValue('-webkit-tap-highlight-color'),
    };
  });
  expect(styles.overscroll).toBe('none');
  expect(styles.htmlOverscroll).toBe('none');
  expect(styles.userSelect).toBe('none');
  expect(styles.touchAction).toBe('manipulation');
  // Chromium 把 transparent 序列化为 rgba(0, 0, 0, 0)，两者等价
  expect(styles.tapHighlight).toMatch(/transparent|rgba\(0, 0, 0, 0\)/);

  // 输入框内文字保持可选择（记录页的故事输入框）
  await page.getByTestId('record-today').click();
  const inputSelect = await page.evaluate(() => {
    const el = document.querySelector('textarea, input');
    return el ? getComputedStyle(el).userSelect : null;
  });
  expect(inputSelect).toBe('text');

  // 页面切换带过渡层：回首页后 .screen-anim 存在且动画名为 screen-in
  await page.goto('./');
  const anim = await page.evaluate(() => {
    const el = document.querySelector('.screen-anim');
    return el ? getComputedStyle(el).animationName : null;
  });
  expect(anim).toBe('screen-in');
});
