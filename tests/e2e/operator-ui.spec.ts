import { expect, test, type Page, type Request, type Response } from '@playwright/test';
import { ADMIN_API_KEY_STORAGE_KEY } from '../../src/ui/react-app/src/lib/admin-auth.js';
import type { OperatorUiBrowserHarness } from '../fixtures/operator-ui-browser-harness.js';
import { startOperatorUiBrowserHarness } from '../fixtures/operator-ui-browser-harness.js';

async function goToUiRoute(page: Page, app: OperatorUiBrowserHarness, route = ''): Promise<void> {
  const url = `${app.uiBaseUrl}${route}`;
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('[data-slot="app-shell"]')).toBeVisible({ timeout: 5000 });
      return;
    } catch (error) {
      lastError = error;
      if (attempt === 2) {
        break;
      }
      await page.waitForTimeout(250);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`Failed to load operator UI route ${url}`);
}

async function preloadSavedAdminKey(page: Page, app: OperatorUiBrowserHarness): Promise<void> {
  await page.addInitScript(
    ({ storageKey, adminApiKey }) => {
      window.sessionStorage.setItem(storageKey, adminApiKey);
    },
    {
      storageKey: ADMIN_API_KEY_STORAGE_KEY,
      adminApiKey: app.adminApiKey,
    },
  );
}

function waitForAdminRequest(
  page: Page,
  app: OperatorUiBrowserHarness,
  path: string,
  method: string,
): Promise<Request> {
  return page.waitForRequest((request) => {
    const url = new URL(request.url());
    return request.method() === method && url.origin === app.adminBaseUrl && url.pathname === path;
  });
}

function waitForAdminResponse(
  page: Page,
  app: OperatorUiBrowserHarness,
  path: string,
  method: string,
): Promise<Response> {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return response.request().method() === method && url.origin === app.adminBaseUrl && url.pathname === path;
  });
}

async function expectAdminApiKey(requestPromise: Promise<Request>, app: OperatorUiBrowserHarness): Promise<void> {
  const request = await requestPromise;
  expect(await request.headerValue('x-api-key')).toBe(app.adminApiKey);
}

async function chooseComboboxOption(
  page: Page,
  label: string | RegExp,
  optionName: string | RegExp,
): Promise<void> {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: optionName }).click();
}

async function confirmDialogAction(
  page: Page,
  dialogName: string | RegExp,
  buttonName: string | RegExp,
): Promise<void> {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: buttonName }).click();
}

test.describe('operator UI browser flows', () => {
  let app: OperatorUiBrowserHarness;

  test.beforeEach(async () => {
    app = await startOperatorUiBrowserHarness();
  });

  test.afterEach(async () => {
    await app.stop();
  });

  test('shows first-run dashboard guidance and updates live after new traffic', async ({ page }) => {
    await preloadSavedAdminKey(page, app);
    const healthRequestPromise = waitForAdminRequest(page, app, '/health', 'GET');
    const sseRequestPromise = waitForAdminRequest(page, app, '/sse', 'GET');
    await goToUiRoute(page, app);
    await expectAdminApiKey(healthRequestPromise, app);
    await expectAdminApiKey(sseRequestPromise, app);

    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Admin key saved' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open supporting context' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open Setup' }).first()).toBeVisible();

    const proxyResponse = await app.requestProxy('/echo?status=202', { method: 'GET' });
    expect(proxyResponse.status).toBe(202);

    await expect(page.getByRole('heading', { name: 'Traffic is flowing through Aetheros' })).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole('heading', { name: 'Latest event' })).toBeVisible();
    await expect(page.getByText('GET /echo', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open Setup' }).first()).toBeVisible();
  });

  test('runs the welcome-path setup onboarding and applies a real remote destination', async ({ page }) => {
    await preloadSavedAdminKey(page, app);
    await goToUiRoute(page, app);
    await page.getByRole('button', { name: 'Open supporting context' }).click();
    await expect(page.getByText('Partner presets')).toBeVisible();
    await page.getByRole('link', { name: /Send to Datadog/i }).click();

    await expect(page.getByRole('heading', { name: 'Setup' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Destination type' })).toContainText('HTTP');
    await expect(page.getByRole('textbox', { name: 'Destination URL' })).toHaveValue('https://http-intake.logs.datadoghq.com/api/v2/logs');

    await page.getByRole('textbox', { name: 'Destination URL' }).fill(app.intakeUrl);
    await page.getByRole('textbox', { name: 'Profile or sink type' }).fill('generic');
    await page.getByRole('button', { name: 'Configure authentication' }).click();
    await chooseComboboxOption(page, 'Auth type', 'none');

    for (let count = 0; count < 4; count += 1) {
      await page.getByRole('button', { name: 'Next' }).click();
    }

    await expect(page.getByText(/standard config-history workflow/i)).toBeVisible();
    await page.getByRole('button', { name: 'Apply setup' }).click();
    await expect(page.getByText('Guided setup applied successfully')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Send one request through Aetheros now' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open Live events' })).toBeVisible();

    const proxyResponse = await app.requestProxy('/echo?status=201', { method: 'GET' });
    expect(proxyResponse.status).toBe(201);

    const intakeRequests = await app.waitForIntakeRequests(1);
    expect(intakeRequests[0]?.path).toBe('/');
    expect(intakeRequests[0]?.body).toContain('/echo');

    await goToUiRoute(page, app);
    await expect(page.getByRole('heading', { name: 'Get started' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Traffic is flowing through Aetheros' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Latest event' })).toBeVisible();
  });

  test('rolls back configuration history through the browser workspace', async ({ page }) => {
    await app.seedRemoteHttpOutput();
    await preloadSavedAdminKey(page, app);
    await goToUiRoute(page, app, '/configuration');

    await expect(page.getByRole('heading', { name: 'Advanced config' })).toBeVisible();
    await page.getByRole('button', { name: 'History' }).click();
    await chooseComboboxOption(page, 'Selected revision', new RegExp(app.initialRevisionId));
    await page.getByRole('button', { name: 'Roll back' }).click();
    await confirmDialogAction(page, /roll back to this revision/i, 'Roll back config');

    await expect(page.getByText('Rollback applied.')).toBeVisible();
    await page.getByRole('button', { name: 'Editor' }).click();
    await expect
      .poll(async () => await page.getByRole('textbox', { name: 'Logging config JSON' }).inputValue())
      .not.toContain(app.intakeUrl);

    const history = await app.listConfigHistory();
    expect(history.currentRevisionId).not.toBe(app.initialRevisionId);
  });

  test('prompts for admin auth on missing credentials and recovers after saving a valid key', async ({ page }) => {
    await goToUiRoute(page, app, '/setup');

    await expect(page.getByRole('heading', { name: 'Setup' })).toBeVisible();
    await page.getByRole('button', { name: 'Step 7 of 7: Review' }).click();
    const unauthorizedApplyResponse = waitForAdminResponse(page, app, '/plugins/logging/config/history/apply', 'POST');
    await page.getByRole('button', { name: 'Apply setup' }).click();
    expect((await unauthorizedApplyResponse).status()).toBe(401);

    const dialog = page.getByRole('dialog', { name: 'Authentication required' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Admin API authentication required via API key')).toBeVisible();

    await page.getByLabel('Admin API key').fill(app.adminApiKey);
    await page.getByRole('button', { name: 'Save key' }).click();
    await expect(page.getByRole('dialog', { name: 'Authentication required' })).toHaveCount(0);

    const authorizedApplyResponse = waitForAdminResponse(page, app, '/plugins/logging/config/history/apply', 'POST');
    await page.getByRole('button', { name: 'Apply setup' }).click();
    expect((await authorizedApplyResponse).status()).toBe(200);
    await expect(page.getByText('Guided setup applied successfully')).toBeVisible();
  });
});
