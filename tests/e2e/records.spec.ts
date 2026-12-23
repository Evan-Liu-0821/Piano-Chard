import { expect, test, type Page } from '@playwright/test';

const storageKey = 'piano-chord-trainer:v1';

async function openSettings(page: Page) {
  await page.getByRole('button', { name: '練習', exact: true }).click();
  await expect(page.getByRole('heading', { name: '練習設定' })).toBeVisible();
}

async function configureSingleB(page: Page) {
  await page.getByRole('radio', { name: /練習 B/ }).check();
  await page.getByRole('radio', { name: '僅 C' }).check();
  await page.getByRole('button', { name: '清除類型' }).click();
  await page.getByRole('checkbox', { name: /大三和弦/ }).check();
  await page.getByRole('radio', { name: '一般', exact: true }).check();
  await page.getByLabel('音效', { exact: true }).uncheck();
  await page.getByRole('button', { name: '開始練習' }).click();
}

async function answer(page: Page, value: string) {
  await page.getByLabel('你的和弦名稱').fill(value);
  await page.getByRole('button', { name: '確認答案' }).click();
}

async function statistics(page: Page) {
  await page.getByRole('button', { name: '錯題／統計' }).click();
  await expect(page.getByRole('heading', { name: '錯題與統計' })).toBeVisible();
}

test('首次確認即持久化，重載保留設定與紀錄，可依根音類型及題型篩選', async ({ page }) => {
  await page.goto('/');
  await openSettings(page);
  await configureSingleB(page);
  await answer(page, 'Cdim7');
  await expect(page.getByTestId('practice-completed')).toHaveText('0');
  await answer(page, 'Cm');
  await expect(page.getByTestId('practice-completed')).toHaveText('1');
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), storageKey);
  expect(saved.attempts).toHaveLength(1);
  expect(saved.attempts[0]).toMatchObject({ rootPitchClass: 0, type: 'major', mode: 'B', correct: false });
  expect(saved.attempts[0].sessionId).toBeTruthy();
  expect(saved.attempts[0].elapsedMs).toBeGreaterThanOrEqual(0);
  await page.reload();
  await statistics(page);
  await expect(page.getByTestId('stats-completed')).toHaveText('1');
  await expect(page.getByTestId('stats-accuracy')).toHaveText('0%');
  await expect(page.getByTestId('attempt-record')).toHaveCount(1);
  await expect(page.getByTestId('review-record')).toContainText('待複習');
  await page.getByRole('combobox', { name: '題型', exact: true }).selectOption('A');
  await expect(page.getByTestId('stats-completed')).toHaveText('0');
  await expect(page.getByTestId('stats-accuracy')).toHaveText('—');
  await page.getByRole('combobox', { name: '題型', exact: true }).selectOption('B');
  await page.getByRole('combobox', { name: '根音', exact: true }).selectOption('0');
  await page.getByRole('combobox', { name: '和弦類型', exact: true }).selectOption('major');
  await expect(page.getByTestId('stats-completed')).toHaveText('1');
  await page.getByRole('combobox', { name: '和弦類型', exact: true }).selectOption('minor');
  await expect(page.getByTestId('stats-completed')).toHaveText('0');
  await openSettings(page);
  await expect(page.getByRole('radio', { name: /練習 B/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: '僅 C' })).toBeChecked();
  await expect(page.getByLabel('音效', { exact: true })).not.toBeChecked();
});

test('錯題複習連續答對兩次掌握、一般模式復發、二次確認清除', async ({ page }) => {
  await page.goto('/');
  await openSettings(page);
  await configureSingleB(page);
  await answer(page, 'Cm');
  await statistics(page);
  await page.getByRole('button', { name: '開始錯題複習' }).click();
  await expect(page.getByRole('radio', { name: '錯題', exact: true })).toBeChecked();
  await expect(page.getByTestId('pool-size')).toHaveText('1');
  await page.getByRole('button', { name: '開始練習' }).click();
  await answer(page, 'C');
  await expect(page.getByText('答對了！')).toBeVisible();
  await page.getByRole('button', { name: '下一題' }).click();
  await answer(page, 'CM');
  await expect(page.getByRole('button', { name: '下一題' })).toHaveCount(0);
  await page.getByRole('button', { name: '查看結果' }).click();
  await expect(page.getByTestId('result-correct')).toHaveText('2');
  await expect(page.getByText(/已無待複習錯題/)).toBeVisible();
  await statistics(page);
  await expect(page.getByTestId('review-record')).toContainText('已掌握');
  await expect(page.getByTestId('review-record')).toContainText('2/2');
  await expect(page.getByRole('button', { name: '開始錯題複習' })).toBeDisabled();
  await page.reload();
  await statistics(page);
  await expect(page.getByTestId('review-record')).toContainText('已掌握');
  await openSettings(page);
  await configureSingleB(page);
  await answer(page, 'Cm');
  await statistics(page);
  await expect(page.getByTestId('stats-completed')).toHaveText('4');
  await expect(page.getByTestId('review-record')).toContainText('待複習');
  await expect(page.getByTestId('review-record')).toContainText('0/2');
  await expect(page.getByTestId('review-record')).toContainText('歷史錯誤 2 次');
  await page.getByRole('button', { name: '清除紀錄' }).click();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.getByTestId('stats-completed')).toHaveText('4');
  await page.getByRole('button', { name: '清除紀錄' }).click();
  await page.getByRole('button', { name: '確認清除全部紀錄' }).click();
  await expect(page.getByTestId('stats-completed')).toHaveText('0');
  await expect(page.getByTestId('review-record')).toHaveCount(0);
  await page.reload();
  await statistics(page);
  await expect(page.getByTestId('stats-completed')).toHaveText('0');
  await openSettings(page);
  await expect(page.getByRole('radio', { name: /練習 B/ })).toBeChecked();
});

test('空錯題庫限制開始並可回一般模式，查詢音效音名偏好重載保存', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('顯示音名').uncheck();
  await page.getByLabel('音效', { exact: true }).uncheck();
  await page.getByLabel('音量').fill('30');
  await page.reload();
  await expect(page.getByLabel('顯示音名')).not.toBeChecked();
  await expect(page.getByLabel('音效', { exact: true })).not.toBeChecked();
  await expect(page.getByLabel('音量')).toHaveValue('30');
  await openSettings(page);
  await page.getByRole('radio', { name: '錯題', exact: true }).check();
  await expect(page.getByTestId('pool-size')).toHaveText('0');
  await expect(page.getByRole('button', { name: '開始練習' })).toBeDisabled();
  await page.getByRole('button', { name: '回一般模式' }).click();
  await expect(page.getByTestId('pool-size')).toHaveText('14');
});

test('模擬 LocalStorage 寫入失敗，仍可練習及查看本次記憶體紀錄', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new Error('quota'); };
  });
  await page.goto('/');
  await openSettings(page);
  await configureSingleB(page);
  await expect(page.getByText(/無法寫入本機儲存/)).toBeVisible();
  await answer(page, 'C');
  await statistics(page);
  await expect(page.getByTestId('stats-completed')).toHaveText('1');
  await expect(page.getByTestId('stats-correct')).toHaveText('1');
});

test.describe('手機錯題統計', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  test('手機可瀏覽錯題、統計及歷史，不產生頁面橫向溢出', async ({ page }) => {
    await page.goto('/');
    await openSettings(page);
    await configureSingleB(page);
    await answer(page, 'Cm');
    await statistics(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByTestId('review-record')).toBeVisible();
    await expect(page.getByTestId('attempt-record')).toBeVisible();
    await page.getByRole('button', { name: '開始錯題複習' }).tap();
    await expect(page.getByTestId('pool-size')).toHaveText('1');
  });
});
