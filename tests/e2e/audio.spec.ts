import { expect, test } from '@playwright/test';

test('查詢音效以實際 WebKit AudioContext 播放、靜音、調整音量及音名', async ({ page }) => {
  await page.addInitScript(() => {
    const started: number[] = [];
    Object.defineProperty(window, '__audioStarts', { value: started });
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const original = Context.prototype.createOscillator;
    Context.prototype.createOscillator = function () {
      const oscillator = original.call(this);
      const start = oscillator.start.bind(oscillator);
      oscillator.start = (when?: number) => { started.push(oscillator.frequency.value); start(when); };
      return oscillator;
    };
  });
  await page.goto('/');
  const starts = () => page.evaluate(() => (window as unknown as { __audioStarts: number[] }).__audioStarts);
  expect(await starts()).toEqual([]);
  await page.locator('[data-midi="69"]').click();
  await expect.poll(starts).toEqual([440, 880]);
  await page.getByRole('button', { name: '齊奏', exact: true }).click();
  await expect.poll(async () => (await starts()).length).toBe(8);
  await page.getByRole('button', { name: '分解和弦', exact: true }).click();
  await expect.poll(async () => (await starts()).length).toBe(14);
  await page.getByRole('button', { name: '停止播放' }).click();
  await page.getByLabel('音效', { exact: true }).uncheck();
  await expect(page.getByRole('button', { name: '齊奏', exact: true })).toBeDisabled();
  await page.locator('[data-midi="60"]').click();
  expect(await starts()).toHaveLength(14);
  await page.getByLabel('音效', { exact: true }).check();
  await page.getByLabel('音量').fill('0');
  await expect(page.getByRole('button', { name: '分解和弦' })).toBeDisabled();
  await page.getByLabel('音量').fill('50');
  await expect(page.getByRole('button', { name: '齊奏', exact: true })).toBeEnabled();
  await page.getByLabel('顯示音名').uncheck();
  await page.getByRole('button', { name: '練習', exact: true }).click();
  await expect(page.getByLabel('音效', { exact: true })).toBeChecked();
  await page.getByLabel('音效', { exact: true }).uncheck();
  await page.getByRole('radio', { name: /練習 A/ }).check();
  await page.getByRole('button', { name: '開始練習' }).click();
  await expect(page.getByLabel('音效', { exact: true })).not.toBeChecked();
  await expect(page.getByLabel('顯示音名')).not.toBeChecked();
  await page.locator('[data-midi="60"]').click();
  expect(await starts()).toHaveLength(14);
  await page.getByRole('button', { name: '和弦查詢', exact: true }).click();
  await expect(page.getByLabel('顯示音名')).not.toBeChecked();
  await expect(page.getByLabel('音量')).toHaveValue('50');
});

test('音訊失效時保留查詢與作答；練習 A 播放選音而不提前揭露答案', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { value: class { constructor() { throw new Error('unavailable'); } } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: '齊奏', exact: true }).click();
  await expect(page.getByText(/目前無法播放音效/)).toBeVisible();
  await page.getByLabel('和弦名稱', { exact: true }).fill('Cm7');
  await expect(page.getByTestId('chord-symbol')).toHaveText('Cm7');
  await page.getByRole('button', { name: '練習', exact: true }).click();
  await page.getByRole('radio', { name: /練習 A/ }).check();
  await page.getByRole('button', { name: '開始練習' }).click();
  await expect(page.getByRole('button', { name: '齊奏', exact: true })).toBeDisabled();
  await page.locator('[data-midi="60"]').click();
  await expect(page.getByText(/目前無法播放音效/)).toBeVisible();
  await expect(page.getByRole('button', { name: '齊奏', exact: true })).toBeEnabled();
  await expect(page.locator('.piano-key[data-mark]')).toHaveCount(0);
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(page.getByTestId('practice-completed')).toHaveText('1');
});
