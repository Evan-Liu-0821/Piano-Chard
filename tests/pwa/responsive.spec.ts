import { expect, test } from '@playwright/test';

const devices = [
  { name: 'iPhone 小螢幕直向', width: 320, height: 568, mobile: true },
  { name: 'iPhone 直向', width: 390, height: 844, mobile: true },
  { name: 'iPhone 橫向', width: 844, height: 390, mobile: true },
  { name: 'iPad 直向', width: 768, height: 1024, mobile: true },
  { name: 'iPad 橫向', width: 1024, height: 768, mobile: true },
  { name: 'macOS 桌面', width: 1280, height: 900, mobile: false },
];

for (const device of devices) {
  test.describe(device.name, () => {
    test.use({ viewport: { width: device.width, height: device.height }, isMobile: device.mobile, hasTouch: device.mobile });
    test('正式建置查詢、練習設定、鍵盤、答題、統計可達且不橫向溢出', async ({ page }) => {
      const checkWidth = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.goto('/');
      await expect(page.getByTestId('pwa-state')).toHaveAttribute('data-cache-state', 'ready', { timeout: 20_000 });
      await checkWidth();
      await page.getByLabel('和弦名稱', { exact: true }).fill('Bmaj7');
      await expect(page.getByTestId('chord-symbol')).toHaveText('Bmaj7');
      await checkWidth();
      const lastKey = page.locator('.piano-key[data-midi="83"]');
      await lastKey.scrollIntoViewIfNeeded();
      if (device.mobile) await lastKey.tap();
      else await lastKey.click();
      await expect(lastKey).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: '練習', exact: true }).click();
      await checkWidth();
      await page.getByRole('radio', { name: /練習 A/ }).check();
      await page.getByRole('radio', { name: '僅 C' }).check();
      await page.getByRole('button', { name: '清除類型' }).click();
      await page.getByRole('checkbox', { name: /大三和弦/ }).check();
      await page.getByLabel('音效', { exact: true }).uncheck();
      await page.getByRole('button', { name: '開始練習' }).click();
      await expect(page.getByTestId('practice-symbol')).toHaveText('C');
      for (const midi of [72, 76, 79]) {
        const key = page.locator(`.piano-key[data-midi="${midi}"]`);
        await key.scrollIntoViewIfNeeded();
        if (device.mobile) await key.tap();
        else await key.click();
      }
      const confirm = page.getByRole('button', { name: '確認答案' });
      await confirm.scrollIntoViewIfNeeded();
      const bounds = await confirm.boundingBox();
      expect(bounds && bounds.width >= 40 && bounds.x >= 0 && bounds.x + bounds.width <= device.width + 1).toBe(true);
      await confirm.click();
      await expect(page.getByText('答對了！')).toBeVisible();
      await checkWidth();
      await page.getByRole('button', { name: '結束練習' }).click();
      await expect(page.getByTestId('result-correct')).toHaveText('1');
      await page.getByRole('button', { name: '錯題／統計' }).click();
      await expect(page.getByTestId('stats-completed')).toHaveText('1');
      await checkWidth();
    });
  });
}
