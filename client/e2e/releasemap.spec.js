import { test, expect } from '@playwright/test';

const SCREENSHOT_DIR = '../docs/screenshots';

test.describe('ReleaseMap Refined UI Verification', () => {
  test('Library, Planner 3-step Checkout migration, step selection, rollback, history auto-select, and screenshots', async ({
    page,
  }) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Environment Library' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Demonstrations' })).toBeVisible();
    await expect(page.getByText('Checkout API migration')).toBeVisible();
    await expect(page.getByText('Recommended', { exact: true })).toBeVisible();

    await page.screenshot({ path: `${SCREENSHOT_DIR}/01-library.png`, fullPage: true });

    // Open Checkout API migration -> lands on Planner
    await page.getByRole('link', { name: 'Checkout API migration' }).click();
    await expect(page.getByRole('heading', { name: 'Checkout API migration' })).toBeVisible();
    await expect(page.locator('.react-flow__node')).toHaveCount(2);

    await page.screenshot({ path: `${SCREENSHOT_DIR}/02-planner.png`, fullPage: true });

    // Generate 3-action forward plan -> auto-selects Step 1
    await page.getByRole('button', { name: 'Generate Deployment Plan' }).click();
    await expect(page.getByRole('heading', { name: 'Compatible deployment path found' })).toBeVisible();
    await expect(page.getByText('3 actions')).toBeVisible();
    await expect(page.getByText('Dependency Diagram — Step 1')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Generate Rollback from Step 1' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Regenerate Plan' })).toBeVisible();

    await page.screenshot({ path: `${SCREENSHOT_DIR}/03-found-plan.png`, fullPage: true });

    // Verify Release Sequence Matrix selection synchronizes Dependency Diagram & Rollback button
    const matrix = page.getByRole('region', { name: 'Release Sequence Matrix' });
    await expect(matrix).toBeVisible();
    await matrix.getByRole('button', { name: /Step 2/ }).click();
    await expect(page.getByText('Dependency Diagram — Step 2')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Generate Rollback from Step 2' })).toBeVisible();

    // Select Step 3 and generate contextual rollback
    await matrix.getByRole('button', { name: /Step 3/ }).click();
    await page.getByRole('button', { name: 'Generate Rollback from Step 3' }).click();
    await expect(page.getByRole('heading', { name: 'Rollback Plan (from Step 3)' })).toBeVisible();

    // Independent selection: forward remains on Step 3 while rollback has its own Step 1 & graph
    await expect(page.getByText('Dependency Diagram — Step 3')).toBeVisible();
    await expect(page.getByText('Dependency Diagram — Rollback Step 1')).toBeVisible();

    await page.screenshot({ path: `${SCREENSHOT_DIR}/04-rollback-plan.png`, fullPage: true });

    // Check Plan History auto-selects most recent plan, supports matrix selection, and persists across refresh
    await page.getByRole('link', { name: 'Plan History' }).click();
    await expect(page.getByRole('heading', { name: /Plan History/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Snapshot Plan/ })).toBeVisible();
    const historyMatrix = page.getByRole('region', { name: 'Release Sequence Matrix' });
    await expect(historyMatrix).toBeVisible();
    await historyMatrix.getByRole('button', { name: /Step 2/ }).click();
    await expect(page.getByText('Dependency Diagram — Rollback Step 2')).toBeVisible();

    // Filter resets and preserves inspection
    await page.getByRole('button', { name: 'Deploy', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Snapshot Plan/ })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/07-history.png`, fullPage: true });
    await page.reload();
    await expect(page.getByRole('heading', { name: /Snapshot Plan/ })).toBeVisible();

    // Capture clean Configuration page screenshot
    await page.getByRole('link', { name: '← Workspace' }).click();
    await page.getByRole('link', { name: 'Edit Configuration' }).click();
    await expect(page.getByRole('heading', { name: '1. Services and Versions' })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/06-configuration.png`, fullPage: true });

    expect(consoleErrors).toEqual([]);
  });

  test('Direct-only blocked, Non-reversible, and Already-at-target scenarios', async ({ page }) => {
    await page.goto('/');

    // Direct-only blocked
    await page.getByRole('link', { name: 'Direct-only migration (blocked)' }).click();
    await page.getByRole('button', { name: 'Generate Deployment Plan' }).click();
    await expect(page.getByRole('heading', { name: 'Deployment plan blocked' })).toBeVisible();
    await expect(page.getByText(/Why candidate transitions were rejected/)).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/05-blocked-plan.png`, fullPage: true });

    // Non-reversible
    await page.goto('/');
    await page.getByRole('link', { name: 'Non-reversible migration' }).click();
    await page.getByRole('button', { name: 'Generate Deployment Plan' }).click();
    await expect(page.getByRole('heading', { name: 'Compatible deployment path found' })).toBeVisible();
    await page.getByRole('region', { name: 'Release Sequence Matrix' }).getByRole('button', { name: /Step 3/ }).click();
    await page.getByRole('button', { name: 'Generate Rollback from Step 3' }).click();
    await expect(page.getByRole('heading', { name: 'Rollback Plan (from Step 3)' })).toBeVisible();

    // Already at target
    await page.goto('/');
    await page.getByRole('link', { name: 'Already at target' }).click();
    await page.getByRole('button', { name: 'Generate Deployment Plan' }).click();
    await expect(page.getByRole('heading', { name: 'Compatible deployment path found' })).toBeVisible();
    await expect(page.getByText('0 actions')).toBeVisible();
    await expect(page.getByText('All services are already at their target versions.')).toBeVisible();
  });

  test('Create environment, navigate to Configuration, edit, save, and mobile layout', async ({ page }) => {
    await page.goto('/');
    const uniqueName = `E2E Refined Env ${Date.now()}`;
    await page.getByLabel('Environment Name').fill(uniqueName);
    await page.getByRole('button', { name: 'Create Environment' }).click();

    await expect(page.getByRole('heading', { name: uniqueName })).toBeVisible();

    // Navigate to Edit Configuration
    await page.getByRole('link', { name: 'Edit Configuration' }).click();
    await expect(page.getByRole('heading', { name: '1. Services and Versions' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /2\. API Compatibility/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /3\. Allowed Transitions/ })).toBeVisible();

    await page.getByRole('button', { name: '+ Add Service' }).click();
    await page.getByRole('button', { name: '+ Add Service' }).click();
    // Remove middle service (service-2) and add another -> should not duplicate service-3
    await page.getByRole('button', { name: 'Remove' }).nth(1).click();
    await page.getByRole('button', { name: '+ Add Service' }).click();
    await expect(page.getByText('Unsaved changes')).toBeVisible();
    await page.getByRole('button', { name: 'Save Configuration' }).click();
    await expect(page.getByText('Saved')).toBeVisible();
    await expect(page.getByText('Rev 2')).toBeVisible();

    // Back to Planner & mobile/tablet viewport check
    await page.getByRole('link', { name: '← Back to Planner' }).click();
    for (const width of [390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(page.getByRole('button', { name: 'Generate Deployment Plan' })).toBeVisible();
    }
  });
});
