import { expect, test, type Page } from '@playwright/test';

function key(page: Page, midi: number) {
  return page.locator(`.piano-key[data-midi="${midi}"]`);
}

async function openSettings(page: Page) {
  await page.goto('/');
  await page.evaluate(() => { Math.random = () => 0.9999; });
  await page.getByRole('button', { name: '練習', exact: true }).click();
  await expect(page.getByRole('heading', { name: '練習設定' })).toBeVisible();
}

async function openPracticeA(page: Page) {
  await openSettings(page);
  await page.getByRole('radio', { name: /練習 A/ }).check();
  await page.getByRole('radio', { name: '僅 C' }).check();
  await page.getByRole('button', { name: '開始練習' }).click();
  await expect(page.getByTestId('practice-symbol')).toHaveText('C');
}

async function openAugmentedB(page: Page) {
  await openSettings(page);
  await page.getByRole('radio', { name: /練習 B/ }).check();
  await page.getByRole('radio', { name: '僅 C' }).check();
  await page.getByRole('button', { name: '清除類型' }).click();
  await page.getByRole('checkbox', { name: /增三和弦/ }).check();
  await page.getByRole('button', { name: '開始練習' }).click();
  await expect(page.locator('.piano-key[data-mark="question"]')).toHaveCount(3);
  for (const midi of [60, 64, 68]) {
    await expect(key(page, midi)).toHaveAttribute('data-mark', 'question');
  }
}

test('練習 A 未確認不透露答案，接受不同八度、鎖定作答、下一題', async ({ page }) => {
  await openPracticeA(page);
  await expect(page.getByTestId('practice-completed')).toHaveText('0');
  await expect(page.locator('.piano-key[data-mark]')).toHaveCount(0);
  await expect(page.locator('.key-names')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '答案解析' })).toHaveCount(0);
  await page.getByLabel('顯示音名').check();
  await expect(page.locator('.key-names')).toHaveCount(24);

  await key(page, 72).click();
  await key(page, 72).click();
  await expect(key(page, 72)).toHaveAttribute('aria-pressed', 'false');
  await key(page, 61).click();
  await page.getByRole('button', { name: '重置作答' }).click();
  await expect(page.locator('.piano-key[aria-pressed="true"]')).toHaveCount(0);
  await expect(page.getByTestId('practice-completed')).toHaveText('0');

  for (const midi of [79, 72, 76]) await key(page, midi).click();
  await expect(page.locator('.piano-key[data-mark]')).toHaveCount(0);
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(page.getByText('答對了！')).toBeVisible();
  await expect(page.getByTestId('practice-completed')).toHaveText('1');
  await expect(page.getByTestId('practice-correct')).toHaveText('1');
  await expect(page.getByRole('heading', { name: '答案解析' })).toBeVisible();
  await expect(page.locator('.note-spelling')).toHaveText(['C', 'E', 'G']);
  for (const midi of [79, 72, 76]) {
    await expect(key(page, midi)).toHaveAttribute('data-feedback', 'correct');
    await expect(key(page, midi)).toBeDisabled();
  }
  await expect(key(page, 60)).toHaveAttribute('data-mark', 'root');
  await expect(page.getByRole('button', { name: '確認答案' })).toHaveCount(0);
  await key(page, 61).dispatchEvent('click');
  await expect(key(page, 61)).toHaveAttribute('data-selected', 'false');
  await expect(page.getByTestId('practice-completed')).toHaveText('1');
  await page.getByRole('button', { name: '下一題' }).click();
  await expect(page.getByTestId('practice-symbol')).toHaveText('Cm');
  await expect(page.locator('.piano-key[data-mark]')).toHaveCount(0);
  await expect(page.locator('.piano-key[aria-pressed="true"]')).toHaveCount(0);
  await expect(page.getByTestId('practice-completed')).toHaveText('1');
});

test('練習 A 錯選、漏選、重複音級與本次錯題', async ({ page }) => {
  await openPracticeA(page);
  for (const midi of [60, 72, 63, 67]) await key(page, midi).click();
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(page.getByText('答錯了', { exact: true })).toBeVisible();
  await expect(key(page, 60)).toHaveAttribute('data-feedback', 'correct');
  await expect(key(page, 67)).toHaveAttribute('data-feedback', 'correct');
  await expect(key(page, 63)).toHaveAttribute('data-feedback', 'incorrect');
  await expect(key(page, 72)).toHaveAttribute('data-feedback', 'duplicate');
  await expect(key(page, 64)).toHaveAttribute('data-feedback', 'missing');
  await expect(key(page, 64)).toHaveAttribute('data-mark', 'tone');
  await expect(page.getByTestId('practice-incorrect')).toHaveText('1');
  await page.getByText('本次錯題（1）').click();
  await expect(page.locator('.session-mistakes li')).toContainText('C練習 A');
  await page.getByRole('button', { name: '下一題' }).click();
  await expect(page.locator('.piano-key[data-feedback]')).toHaveCount(0);
  await expect(page.getByTestId('practice-incorrect')).toHaveText('1');
});

test('練習 B 題目音樣式相同、無效輸入不計數、等音與別名可作答', async ({ page }) => {
  await openAugmentedB(page);
  await expect(page.locator('.piano-key[data-mark="root"]')).toHaveCount(0);
  await expect(page.locator('.piano-key[data-mark="tone"]')).toHaveCount(0);
  await expect(page.getByTestId('practice-symbol')).toHaveCount(0);
  await expect(page.locator('.key-names')).toHaveCount(0);
  await expect(page.locator('.piano-key[data-mark="question"] .key-degree')).toHaveText(['●', '●', '●']);
  await expect(key(page, 60)).toHaveAccessibleName('C4，題目音');
  await expect(key(page, 64)).toHaveAccessibleName('E4，題目音');
  await expect(key(page, 60)).toBeDisabled();
  await key(page, 60).dispatchEvent('click');
  await expect(key(page, 60)).toHaveAttribute('data-mark', 'question');
  const input = page.getByLabel('你的和弦名稱');
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(page.getByText('請先輸入和弦名稱。')).toBeVisible();
  await input.fill('Cdim7');
  await input.press('Enter');
  await expect(page.getByText('目前版本尚未支援此和弦。')).toBeVisible();
  await expect(page.getByTestId('practice-completed')).toHaveText('0');
  await expect(input).toBeEnabled();
  await page.getByRole('button', { name: '重置作答' }).click();
  await expect(input).toHaveValue('');
  await input.fill('B♯+');
  await input.press('Enter');
  await expect(page.getByText('答對了！')).toBeVisible();
  await expect(input).toBeDisabled();
  await expect(page.getByTestId('practice-correct')).toHaveText('1');
  await expect(page.getByTestId('chord-symbol')).toHaveText('Caug');
  await expect(key(page, 60)).toHaveAttribute('data-mark', 'root');
  await expect(page.getByText('根音正確', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '下一題' }).click();
  await expect(input).toHaveValue('');
  await expect(input).toBeEnabled();
  await expect(page.locator('.piano-key[data-mark="root"]')).toHaveCount(0);
  await expect(page.getByTestId('practice-completed')).toHaveText('1');
});

test('練習 B 增三和弦的對稱音集合判錯，結束與返回設定區隔本次練習', async ({ page }) => {
  await openAugmentedB(page);
  await page.getByLabel('你的和弦名稱').fill('Eaug');
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(page.getByText('答錯了', { exact: true })).toBeVisible();
  await expect(page.getByText('根音錯誤', { exact: true })).toBeVisible();
  await expect(page.getByText('和弦類型正確', { exact: true })).toBeVisible();
  await expect(page.getByText(/增三和弦的音集合具有對稱性/)).toBeVisible();
  await expect(page.getByTestId('chord-symbol')).toHaveText('Caug');
  await page.getByRole('button', { name: '結束練習' }).click();
  await expect(page.getByRole('heading', { name: '練習結果' })).toBeVisible();
  await expect(page.getByTestId('result-incorrect')).toHaveText('1');
  await expect(page.locator('.result-mistake-list li')).toContainText('Caug');
  await page.getByRole('button', { name: '返回設定' }).click();
  await page.getByRole('radio', { name: /練習 A/ }).check();
  await page.getByRole('button', { name: '開始練習' }).click();
  await expect(page.getByTestId('practice-completed')).toHaveText('0');
  await expect(page.locator('.piano-key[data-mark]')).toHaveCount(0);
  await key(page, 60).click();
  await page.getByRole('button', { name: '和弦查詢', exact: true }).click();
  await expect(page.getByRole('heading', { name: '和弦查詢', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '練習', exact: true }).click();
  await expect(page.getByTestId('result-completed')).toHaveText('0');
  await expect(page.getByTestId('result-incorrect')).toHaveText('0');
});

test.describe('手機練習觸控', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('練習 A 可橫向捲動、觸控作答與進入下一題', async ({ page }) => {
    await openPracticeA(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    for (const midi of [72, 76, 79]) {
      await key(page, midi).scrollIntoViewIfNeeded();
      await key(page, midi).tap();
    }
    await page.getByRole('button', { name: '確認答案' }).tap();
    await expect(page.getByText('答對了！')).toBeVisible();
    await expect(page.getByTestId('practice-completed')).toHaveText('1');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: '下一題' }).tap();
    await expect(page.getByTestId('practice-symbol')).toHaveText('Cm');
  });

  test('練習 B 可觸控輸入與確認，不會橫向溢出', async ({ page }) => {
    await openAugmentedB(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByLabel('你的和弦名稱').fill('C+');
    await page.getByRole('button', { name: '確認答案' }).tap();
    await expect(page.getByText('答對了！')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test('練習設定預設值、全部題庫、自訂根音及空題庫阻擋開始', async ({ page }) => {
  await openSettings(page);
  await expect(page.getByTestId('pool-size')).toHaveText('14');
  await expect(page.getByRole('radio', { name: /A\/B 混合/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: '七個白鍵' })).toBeChecked();
  await expect(page.getByRole('radio', { name: '20 題', exact: true })).toBeChecked();
  await expect(page.getByLabel('顯示音名')).not.toBeChecked();

  await page.getByRole('radio', { name: '全部十二音' }).check();
  await page.getByRole('button', { name: '全選類型' }).click();
  await expect(page.getByTestId('pool-size')).toHaveText('96');
  await page.getByRole('button', { name: '清除根音' }).click();
  await expect(page.getByRole('radio', { name: '自訂' })).toBeChecked();
  await expect(page.getByTestId('pool-size')).toHaveText('0');
  await expect(page.getByRole('button', { name: '開始練習' })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'C♯ / D♭', exact: true }).check();
  await expect(page.getByTestId('pool-size')).toHaveText('8');
  await page.getByRole('button', { name: '清除類型' }).click();
  await expect(page.getByTestId('pool-size')).toHaveText('0');
  await expect(page.getByRole('button', { name: '開始練習' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /大七和弦/ }).check();
  await expect(page.getByTestId('pool-size')).toHaveText('1');
  await page.getByRole('radio', { name: /練習 B/ }).check();
  await page.getByRole('radio', { name: '10 題', exact: true }).check();
  await page.getByLabel('顯示音名').check();
  await page.getByRole('button', { name: '開始練習' }).click();
  await expect(page.getByTestId('current-question')).toHaveText('第 1 / 10 題');
  await expect(page.locator('.key-names')).toHaveCount(24);
  await expect(page.locator('.piano-key[data-mark="question"]')).toHaveCount(4);
  for (const midi of [61, 65, 68, 72]) await expect(key(page, midi)).toHaveAttribute('data-mark', 'question');
  await page.getByLabel('你的和弦名稱').fill('Dbmaj7');
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(page.getByText('答對了！')).toBeVisible();
  await page.getByRole('button', { name: '結束練習' }).click();
  await expect(page.getByTestId('result-completed')).toHaveText('1');
  await expect(page.getByTestId('result-accuracy')).toHaveText('100%');
});

test('10 題完成後結算 7 答對、3 答錯與錯題，重練使用同一設定', async ({ page }) => {
  await openSettings(page);
  await page.getByRole('radio', { name: /練習 B/ }).check();
  await page.getByRole('radio', { name: '僅 C' }).check();
  await page.getByRole('checkbox', { name: /小三和弦/ }).uncheck();
  await page.getByRole('radio', { name: '10 題', exact: true }).check();
  await page.getByRole('button', { name: '開始練習' }).click();
  for (let i = 0; i < 10; i++) {
    await expect(page.getByTestId('current-question')).toHaveText(`第 ${i + 1} / 10 題`);
    await page.getByLabel('你的和弦名稱').fill(i < 7 ? 'C' : 'Cm');
    await page.getByRole('button', { name: '確認答案' }).click();
    await expect(page.getByTestId('practice-completed')).toHaveText(String(i + 1));
    if (i < 9) await page.getByRole('button', { name: '下一題' }).click();
  }
  await expect(page.getByRole('button', { name: '下一題' })).toHaveCount(0);
  await page.getByRole('button', { name: '查看結果' }).click();
  await expect(page.getByTestId('result-completed')).toHaveText('10');
  await expect(page.getByTestId('result-correct')).toHaveText('7');
  await expect(page.getByTestId('result-incorrect')).toHaveText('3');
  await expect(page.getByTestId('result-accuracy')).toHaveText('70%');
  await expect(page.locator('.result-mistake-list li')).toHaveCount(3);
  await expect(page.locator('.mistake-chord')).toHaveText(['C', 'C', 'C']);
  await page.getByRole('button', { name: '再練一次' }).click();
  await expect(page.getByTestId('current-question')).toHaveText('第 1 / 10 題');
  await expect(page.getByTestId('practice-completed')).toHaveText('0');
});

test('混合不限題數均衡出題、手動結束不計未確認題目', async ({ page }) => {
  await openSettings(page);
  await page.getByRole('radio', { name: '僅 C' }).check();
  await page.getByRole('checkbox', { name: /小三和弦/ }).uncheck();
  await page.getByRole('radio', { name: '不限', exact: true }).check();
  await page.getByRole('button', { name: '開始練習' }).click();
  let countA = 0;
  let countB = 0;
  for (let index = 0; index < 4; index++) {
    await expect(page.getByTestId('current-question')).toHaveText(`第 ${index + 1} 題`);
    if (await page.getByTestId('practice-symbol').count()) {
      countA++;
      for (const midi of [60, 64, 67]) await key(page, midi).click();
    } else {
      countB++;
      await page.getByLabel('你的和弦名稱').fill('C');
    }
    await page.getByRole('button', { name: '確認答案' }).click();
    await expect(page.getByText('答對了！')).toBeVisible();
    await page.getByRole('button', { name: '下一題' }).click();
  }
  expect(countA).toBe(2);
  expect(countB).toBe(2);
  await page.getByRole('button', { name: '結束練習' }).click();
  await expect(page.getByTestId('result-completed')).toHaveText('4');
  await expect(page.getByTestId('result-accuracy')).toHaveText('100%');
  await page.getByRole('button', { name: '返回設定' }).click();
  await expect(page.getByRole('radio', { name: '不限', exact: true })).toBeChecked();
});

test('零作答結算、50 題選項和恢復預設', async ({ page }) => {
  await openSettings(page);
  await page.getByRole('radio', { name: '50 題', exact: true }).check();
  await page.getByRole('button', { name: '開始練習' }).click();
  await expect(page.getByTestId('current-question')).toHaveText('第 1 / 50 題');
  await page.getByRole('button', { name: '結束練習' }).click();
  await expect(page.getByTestId('result-completed')).toHaveText('0');
  await expect(page.getByTestId('result-accuracy')).toHaveText('—');
  await expect(page.getByText('尚無作答紀錄')).toBeVisible();
  await page.getByRole('button', { name: '返回設定' }).click();
  await expect(page.getByRole('radio', { name: '50 題', exact: true })).toBeChecked();
  await page.getByRole('button', { name: '恢復預設' }).click();
  await expect(page.getByRole('radio', { name: '20 題', exact: true })).toBeChecked();
  await expect(page.getByTestId('pool-size')).toHaveText('14');
});

test.describe('手機練習設定與結算', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('手機可選擇全部設定並進入零作答結算', async ({ page }) => {
    await openSettings(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('radio', { name: '全部十二音' }).tap();
    await page.getByRole('button', { name: '全選類型' }).tap();
    await expect(page.getByTestId('pool-size')).toHaveText('96');
    await page.getByRole('button', { name: '開始練習' }).tap();
    await page.getByRole('button', { name: '結束練習' }).tap();
    await expect(page.getByTestId('result-completed')).toHaveText('0');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
