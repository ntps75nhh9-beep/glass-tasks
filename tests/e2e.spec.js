import { test, expect } from '@playwright/test';

test('quick capture, progress, filters, AI dialog and deletion', async ({page}) => {
  const errors=[];
  page.on('pageerror', err=>errors.push(err.message));
  await page.goto('/');
  await expect(page.locator('#app')).toBeVisible();
  await expect(page.locator('#skeleton')).toHaveCount(0);
  await page.locator('#quick-input').fill('E2E テストタスク');
  await page.locator('#capture button').click();
  await expect(page.locator('.task')).toHaveCount(1);
  await expect(page.locator('#progress-count')).toContainText('0 / 1');
  await page.locator('.task .check').click();
  await expect(page.locator('.task.done')).toHaveCount(1);
  await expect(page.locator('#progress-count')).toContainText('1 / 1');
  await page.locator('.filters button[data-filter="todo"]').click();
  await expect(page.locator('.task')).toHaveCount(0);
  await page.locator('.filters button[data-filter="all"]').click();
  await expect(page.locator('.task')).toHaveCount(1);
  await page.locator('#ai-trigger').click();
  await page.locator('#ai-input').fill('買い物、掃除');
  await page.locator('#ai-run').click();
  await expect(page.locator('.task')).toHaveCount(3);
  await page.locator('.task .delete').first().click();
  await expect(page.locator('.task')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('swipe right sets doing and swipe left sets done', async ({page}) => {
  await page.goto('/');
  await page.locator('#quick-input').fill('スワイプ確認');
  await page.locator('#capture button').click();
  const face=page.locator('.task-face').first();
  await face.dispatchEvent('pointerdown',{pointerType:'touch',clientX:40,clientY:140,bubbles:true});
  await face.dispatchEvent('pointermove',{pointerType:'touch',clientX:150,clientY:140,bubbles:true});
  await face.dispatchEvent('pointerup',{pointerType:'touch',clientX:150,clientY:140,bubbles:true});
  await expect(page.locator('.task.doing')).toHaveCount(1);
  const face2=page.locator('.task-face').first();
  await face2.dispatchEvent('pointerdown',{pointerType:'touch',clientX:180,clientY:140,bubbles:true});
  await face2.dispatchEvent('pointermove',{pointerType:'touch',clientX:50,clientY:140,bubbles:true});
  await face2.dispatchEvent('pointerup',{pointerType:'touch',clientX:50,clientY:140,bubbles:true});
  await expect(page.locator('.task.done')).toHaveCount(1);
});
