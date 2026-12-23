import { expect, test, type Page } from '@playwright/test';

const chordCases = [
  { suffix: '', formula: ['1', '3', '5'], offsets: [0, 4, 7] },
  { suffix: 'm', formula: ['1', '♭3', '5'], offsets: [0, 3, 7] },
  { suffix: 'aug', formula: ['1', '3', '♯5'], offsets: [0, 4, 8] },
  { suffix: 'dim', formula: ['1', '♭3', '♭5'], offsets: [0, 3, 6] },
  { suffix: 'maj7', formula: ['1', '3', '5', '7'], offsets: [0, 4, 7, 11] },
  { suffix: 'm7', formula: ['1', '♭3', '5', '♭7'], offsets: [0, 3, 7, 10] },
  { suffix: '7', formula: ['1', '3', '5', '♭7'], offsets: [0, 4, 7, 10] },
  { suffix: 'm7b5', formula: ['1', '♭3', '♭5', '♭7'], offsets: [0, 3, 6, 10] },
];
const roots = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

async function expectMarkedKeys(page: Page, midiNotes: number[]) {
  await expect(page.locator('.piano-key[data-mark]')).toHaveCount(midiNotes.length);
  await expect(page.locator('.piano-key[data-mark="root"]')).toHaveCount(1);
  await expect(page.locator('.piano-key[data-mark="root"]')).toHaveAttribute('data-midi', String(midiNotes[0]));
  const actual = await page.locator('.piano-key[data-mark]').evaluateAll(keys => keys.map(key => Number(key.getAttribute('data-midi'))));
  expect(actual).toEqual(midiNotes);
}

test('預設查詢與實際鍵盤琴鍵數符合規格', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '和弦查詢', exact: true })).toBeVisible();
  await expect(page.getByTestId('chord-symbol')).toHaveText('C');
  await expect(page.locator('.note-spelling')).toHaveText(['C', 'E', 'G']);
  await expect(page.locator('.piano-key--white')).toHaveCount(14);
  await expect(page.locator('.piano-key--black')).toHaveCount(10);
  await expectMarkedKeys(page, [60, 64, 67]);
});

test('全部 96 組文字查詢顯示正確公式與原位鍵位', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  const input = page.getByLabel('和弦名稱', { exact: true });
  for (const [pitch, root] of roots.entries()) {
    for (const chord of chordCases) {
      await input.fill(root + chord.suffix);
      const symbol = (root + chord.suffix).replaceAll('#', '♯').replaceAll('b', '♭');
      await expect(page.getByTestId('chord-symbol')).toHaveText(symbol);
      await expect(page.locator('.degree-cell')).toHaveText(chord.formula);
      await expect(page.locator('.note-spelling')).toHaveCount(chord.offsets.length);
      await expectMarkedKeys(page, chord.offsets.map(offset => 60 + pitch + offset));
    }
  }
});

test('別名、重升音、等音選單與即時更新', async ({ page }) => {
  await page.goto('/');
  const input = page.getByLabel('和弦名稱', { exact: true });
  await input.fill('C#aug');
  await expect(page.locator('.note-spelling')).toHaveText(['C♯', 'E♯', 'G𝄪']);
  await expectMarkedKeys(page, [61, 65, 69]);
  await page.getByRole('combobox', { name: '根音', exact: true }).selectOption('Db');
  await expect(page.getByTestId('chord-symbol')).toHaveText('D♭aug');
  await expectMarkedKeys(page, [61, 65, 69]);
  await page.getByRole('combobox', { name: '和弦類型', exact: true }).selectOption('major7');
  await expect(page.locator('.note-spelling')).toHaveText(['D♭', 'F', 'A♭', 'C']);
  await expectMarkedKeys(page, [61, 65, 68, 72]);
  await input.fill('Cø7');
  await expect(page.getByTestId('chord-symbol')).toHaveText('Cm7♭5');
  await expect(page.getByRole('combobox', { name: '和弦類型', exact: true })).toHaveValue('halfDiminished7');
  await expect(page.locator('.note-spelling')).toHaveText(['C', 'E♭', 'G♭', 'B♭']);
  await input.fill('B#aug');
  await expect(page.getByRole('combobox', { name: '根音', exact: true })).toHaveValue('B#');
  await expectMarkedKeys(page, [60, 64, 68]);
  await page.getByRole('button', { name: 'Cmaj7', exact: true }).click();
  await expect(page.getByTestId('chord-symbol')).toHaveText('Cmaj7');
});

test('無效、未支援與清空輸入皆清除前一次結果，可使用選單恢復', async ({ page }) => {
  await page.goto('/');
  const input = page.getByLabel('和弦名稱', { exact: true });
  await input.fill('Cdim7');
  await expect(page.getByText('目前版本尚未支援此和弦。')).toBeVisible();
  await expect(page.getByTestId('chord-symbol')).toHaveCount(0);
  await expect(page.locator('.piano-key[data-mark]')).toHaveCount(0);
  await input.fill('H7');
  await expect(page.getByText('無法辨識和弦名稱，請確認輸入格式。')).toBeVisible();
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('button', { name: '清除和弦名稱' }).click();
  await expect(input).toHaveValue('');
  await expect(page.locator('.piano-key[data-mark]')).toHaveCount(0);
  await page.getByRole('button', { name: '查詢選定和弦' }).click();
  await expect(page.getByTestId('chord-symbol')).toHaveText('C');
  await expectMarkedKeys(page, [60, 64, 67]);
});

test('琴鍵可點選、鍵盤操作、取消與清除，自選音不改變查詢結果', async ({ page }) => {
  await page.goto('/');
  const white = page.locator('[data-midi="60"]');
  const black = page.locator('[data-midi="61"]');
  await white.click();
  await expect(white).toHaveAttribute('aria-pressed', 'true');
  await expectMarkedKeys(page, [60, 64, 67]);
  await black.focus();
  await black.press('Space');
  await expect(black).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('已選 2 音')).toBeVisible();
  await black.press('Enter');
  await expect(black).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '清除選音' }).click();
  await expect(page.locator('.piano-key[aria-pressed="true"]')).toHaveCount(0);
  await page.getByLabel('顯示音名').uncheck();
  await expect(page.locator('.key-names')).toHaveCount(0);
  await expect(white).toHaveAccessibleName(/C4，根音 C/);
  await expect(black).toHaveAccessibleName('C♯4 / D♭4');
  await page.getByLabel('顯示音名').check();
  await expect(page.locator('.key-names')).toHaveCount(24);
});

test.describe('手機觸控操作', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('頁面不橫向溢出且兩個八度皆可觸及', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('和弦名稱', { exact: true }).fill('Bmaj7');
    await expectMarkedKeys(page, [71, 75, 78, 82]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    const scroll = page.getByRole('region', { name: '兩八度鋼琴鍵盤，可橫向捲動' });
    expect(await scroll.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
    const lastKey = page.locator('[data-midi="83"]');
    await lastKey.scrollIntoViewIfNeeded();
    await lastKey.tap();
    await expect(lastKey).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('已選 1 音')).toBeVisible();
    await lastKey.tap();
    await expect(lastKey).toHaveAttribute('aria-pressed', 'false');
  });
});
