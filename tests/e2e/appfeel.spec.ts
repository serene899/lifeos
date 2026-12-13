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
  await page.getByTestId('story').waitFor();
  const inputSelect = await page.evaluate(() => {
    const el = document.querySelector('textarea, input');
    return el ? getComputedStyle(el).userSelect : null;
  });
  expect(inputSelect).toBe('text');

  // 页面切换带过渡层：回首页后 .screen-anim 存在且动画名为 screen-in
  await page.goto('./');
  await page.locator('.screen-anim').waitFor();
  const anim = await page.evaluate(() => {
    const el = document.querySelector('.screen-anim');
    return el ? getComputedStyle(el).animationName : null;
  });
  expect(anim).toBe('screen-in');
});

test('v0.4.9 设置页顶部只剩返回胶囊、没有整条吸顶横幅', async ({ page }) => {
  await page.getByTestId('open-settings').click();
  const back = page.getByTestId('back-home');
  await expect(back).toBeVisible();
  await expect(back).toHaveClass(/back-pill/);
  // 设置页里不应再有 .sticky-head 横幅（人物页的标题栏不在本页，不受影响）
  await expect(page.locator('.sticky-head')).toHaveCount(0);
  // 往下滚，返回胶囊仍吸在顶部可点
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(back).toBeVisible();
  await back.click();
  await expect(page.getByTestId('record-today')).toBeVisible();
});

test('底栏占位，只有点按切页，左右滑动不切页', async ({ page }) => {
  await expect(page.getByTestId('nav-pill')).toHaveCount(0);
  const bar = await page.getByTestId('tab-bar').boundingBox();
  const main = await page.locator('main').boundingBox();
  expect(main!.y + main!.height).toBeLessThanOrEqual(bar!.y + 1);
  expect(bar!.y + bar!.height).toBeCloseTo(page.viewportSize()!.height, 0);
  await expect(page.getByTestId('tab-bar')).toBeVisible();

  // 点按切换
  await page.getByTestId('tab-people').click();
  await expect(page.getByTestId('add-person')).toBeVisible();
  await expect(page.getByTestId('people-list-head')).toBeVisible();
  await page.getByTestId('tab-home').click();
  await expect(page.getByTestId('record-today')).toBeVisible();

  // 右滑留在首页
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="app-root"]') as HTMLElement;
    const mk = (type: string, x: number, active: boolean) => {
      const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 });
      el.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches: active ? [t] : [],
          changedTouches: [t],
          targetTouches: active ? [t] : [],
        }),
      );
    };
    mk('touchstart', 80, true);
    mk('touchmove', 200, true);
    mk('touchend', 200, false);
  });
  await expect(page.getByTestId('record-today')).toBeVisible();
  await page.getByTestId('tab-people').click();

  // 左滑留在人物
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="app-root"]') as HTMLElement;
    const mk = (type: string, x: number, active: boolean) => {
      const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 });
      el.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches: active ? [t] : [],
          changedTouches: [t],
          targetTouches: active ? [t] : [],
        }),
      );
    };
    mk('touchstart', 280, true);
    mk('touchmove', 100, true);
    mk('touchend', 100, false);
  });
  await expect(page.getByTestId('add-person')).toBeVisible();
});
