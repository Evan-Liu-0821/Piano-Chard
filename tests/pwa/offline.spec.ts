import { expect, test, type Page } from '@playwright/test';

async function ready(page: Page, path = '/trainer/') {
  await page.goto(path);
  await expect(page.getByTestId('pwa-state')).toHaveAttribute('data-cache-state', 'ready', { timeout: 20_000 });
  expect(await page.evaluate(() => window.isSecureContext && !!navigator.serviceWorker.controller)).toBe(true);
}

async function singleB(page: Page) {
  await page.getByRole('button', { name: '練習', exact: true }).click();
  await page.getByRole('radio', { name: /練習 B/ }).check();
  await page.getByRole('radio', { name: '僅 C' }).check();
  await page.getByRole('button', { name: '清除類型' }).click();
  await page.getByRole('checkbox', { name: /大三和弦/ }).check();
  await page.getByLabel('音效', { exact: true }).uncheck();
  await page.getByRole('button', { name: '開始練習' }).click();
}

test('正式建置 manifest、圖示及完整快取，子路徑 scope 正確', async ({ page, request }) => {
  await ready(page);
  const manifest = await (await request.get('/trainer/manifest.webmanifest')).json();
  expect(manifest.start_url).toBe('./');
  expect(manifest.scope).toBe('./');
  expect(manifest.display).toBe('standalone');
  for (const icon of manifest.icons) {
    const response = await request.get('/trainer/' + icon.src.replace('./', ''));
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toBe('image/png');
    const image = await response.body();
    const [width, height] = icon.sizes.split('x').map(Number);
    expect(image.readUInt32BE(16)).toBe(width);
    expect(image.readUInt32BE(20)).toBe(height);
  }
  const state = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    const keys = await caches.keys();
    const appCache = keys.find(key => key.startsWith('piano-chord-trainer:' + registration?.scope + ':'));
    const resources = appCache ? (await (await caches.open(appCache)).keys()).map(request => request.url) : [];
    return { scope: registration?.scope, resources };
  });
  expect(state.scope).toBe('http://127.0.0.1:4174/trainer/');
  expect(state.resources.some(url => url.endsWith('/index.html'))).toBe(true);
  expect(state.resources.some(url => /\/assets\/.*\.js$/.test(url))).toBe(true);
  expect(state.resources.some(url => /\/assets\/.*\.css$/.test(url))).toBe(true);
  expect(state.resources.length).toBeGreaterThanOrEqual(8);
});

test('首次快取完成後斷網查詢、練習及伺服器無法連線時重載保留紀錄', async ({ page, context, request }) => {
  await ready(page, '/offline/');
  await context.setOffline(true);
  await expect(page.getByTestId('pwa-state')).toHaveAttribute('data-online', 'false');
  await expect(page.getByTestId('pwa-state')).toContainText('離線模式');
  await page.getByLabel('和弦名稱', { exact: true }).fill('Dbmaj7');
  await expect(page.getByTestId('chord-symbol')).toHaveText('D♭maj7');
  await singleB(page);
  await page.getByLabel('你的和弦名稱').fill('C');
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(page.getByTestId('practice-completed')).toHaveText('1');
  await page.getByRole('button', { name: '錯題／統計' }).click();
  await expect(page.getByTestId('stats-completed')).toHaveText('1');
  // WebKit's offline emulation can abort navigation before a service worker sees it.
  // Simulate a genuinely unreachable origin at the socket level for reload validation.
  await context.setOffline(false);
  await request.post('/__test/offline');
  try {
    await expect(request.get('/offline/index.html', { timeout: 3000 })).rejects.toThrow();
    await page.reload();
    await expect(page.getByTestId('pwa-state')).toHaveAttribute('data-cache-state', 'ready', { timeout: 20_000 });
    await page.getByLabel('和弦名稱', { exact: true }).fill('F#dim');
    await expect(page.getByTestId('chord-symbol')).toHaveText('F♯dim');
    await page.getByRole('button', { name: '錯題／統計' }).click();
    await expect(page.getByTestId('stats-correct')).toHaveText('1');
    await singleB(page);
    await page.getByLabel('你的和弦名稱').fill('Cm');
    await page.getByRole('button', { name: '確認答案' }).click();
    await expect(page.getByTestId('practice-incorrect')).toHaveText('1');
    await page.getByRole('button', { name: '錯題／統計' }).click();
    await expect(page.getByTestId('stats-completed')).toHaveText('2');
  } finally {
    await request.post('/__test/offline');
  }
});

test('Service Worker 不可用時安全降級，線上功能仍可使用', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'serviceWorker', { value: undefined }));
  await page.goto('/trainer/');
  await expect(page.getByTestId('pwa-state')).toHaveAttribute('data-cache-state', 'unavailable');
  await expect(page.getByText(/線上查詢與練習仍可使用/)).toBeVisible();
  await page.getByLabel('和弦名稱', { exact: true }).fill('Cdim');
  await expect(page.getByTestId('chord-symbol')).toHaveText('Cdim');
  await singleB(page);
  await page.getByLabel('你的和弦名稱').fill('C');
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(page.getByTestId('practice-correct')).toHaveText('1');
});

test('新版在作答期間等待，結束後確認更新並保留紀錄；不清除其他快取', async ({ page, request }) => {
  await ready(page, '/update/');
  await page.evaluate(() => caches.open('unrelated-cache'));
  const original = await page.evaluate(async () => (await caches.keys()).find(key => key.startsWith('piano-chord-trainer:' + location.origin + '/update/:')));
  await singleB(page);
  await page.getByLabel('你的和弦名稱').fill('C');
  await request.post('/__test/update');
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
  await expect(page.getByRole('button', { name: '更新版本' })).toBeDisabled({ timeout: 20_000 });
  await expect(page.getByRole('status', { name: '' }).filter({ hasText: '結束本次練習後即可更新。' })).toBeVisible();
  await expect(page.getByLabel('你的和弦名稱')).toHaveValue('C');
  await page.getByRole('button', { name: '確認答案' }).click();
  await page.getByRole('button', { name: '結束練習' }).click();
  await expect(page.getByRole('button', { name: '更新版本' })).toBeEnabled();
  await page.getByRole('button', { name: '更新版本' }).click();
  await expect(page.getByRole('heading', { name: '和弦查詢', exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('pwa-state')).toHaveAttribute('data-cache-state', 'ready', { timeout: 20_000 });
  const keys = await page.evaluate(() => caches.keys());
  expect(keys).toContain('unrelated-cache');
  expect(keys).not.toContain(original);
  expect(keys.some(key => key.endsWith('-update'))).toBe(true);
  await page.getByRole('button', { name: '錯題／統計' }).click();
  await expect(page.getByTestId('stats-correct')).toHaveText('1');
});

test('快取被清除後可重新準備離線資源', async ({ page }) => {
  await ready(page);
  await page.evaluate(async () => {
    const key = (await caches.keys()).find(key => key.startsWith('piano-chord-trainer:' + location.origin + '/trainer/:'));
    if (key) await caches.delete(key);
  });
  await page.reload();
  await expect(page.getByTestId('pwa-state')).toHaveAttribute('data-cache-state', 'ready', { timeout: 20_000 });
  await expect(page.getByTestId('chord-symbol')).toHaveText('C');
});

test('不完整或混合版本資源不得啟用快取，線上查詢仍可用且可重試', async ({ page, request }) => {
  await page.goto('/broken/');
  await expect(page.getByTestId('pwa-state')).toHaveAttribute('data-cache-state', 'unavailable', { timeout: 20_000 });
  await page.getByLabel('和弦名稱', { exact: true }).fill('Cm7');
  await expect(page.getByTestId('chord-symbol')).toHaveText('Cm7');
  expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
  const cacheKeys = await page.evaluate(() => caches.keys());
  expect(cacheKeys.some(key => key.startsWith('piano-chord-trainer:' + new URL(page.url()).origin + '/broken/:'))).toBe(false);
  await request.post('/__test/repair');
  await page.getByRole('button', { name: '重試', exact: true }).click();
  await expect(page.getByTestId('pwa-state')).toHaveAttribute('data-cache-state', 'ready', { timeout: 20_000 });
});

test('其他分頁開啟時不強制切換其 Service Worker', async ({ page, context, request }) => {
  await ready(page, '/update/');
  const other = await context.newPage();
  await ready(other, '/update/');
  await request.post('/__test/update');
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
  await expect(page.getByRole('button', { name: '更新版本' })).toBeEnabled({ timeout: 20_000 });
  await page.getByRole('button', { name: '更新版本' }).click();
  await expect(page.getByText('請先關閉其他使用此網頁的分頁，再更新。')).toBeVisible();
  await expect(other.getByRole('heading', { name: '和弦查詢', exact: true })).toBeVisible();
  await other.close();
  await page.getByRole('button', { name: '更新版本' }).click();
  await expect(page.getByRole('button', { name: '更新版本' })).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByTestId('pwa-state')).toHaveAttribute('data-cache-state', 'ready', { timeout: 20_000 });
});
