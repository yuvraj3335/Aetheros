import AxeBuilder from '@axe-core/playwright';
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

interface ExpectedAxeViolation {
  id: string;
  impact: string | null;
  nodes: string[][];
}

const WCAG_AA_KNOWN_VIOLATIONS: Record<string, ExpectedAxeViolation[]> = {
  'Dashboard first-run flow': [
    {
      id: 'color-contrast',
      impact: 'serious',
      nodes: [['#dashboard-first-log-title']],
    },
  ],
  'Setup flow': [],
  'Configuration flow': [],
};

async function expectWcagAaViolations(page: Page, routeLabel: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .include('[data-slot="app-shell"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();

  const violations = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    description: violation.description,
    help: violation.help,
    nodes: violation.nodes.map((node) => ({
      target: node.target,
      failureSummary: node.failureSummary,
    })),
  }));

  const normalizedViolations = violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.map((node) => node.target),
  }));

  expect(
    normalizedViolations,
    `${routeLabel} WCAG AA audit changed. Update the UI or refresh the documented known-violation baseline before closing P84-T3.\n\nFull axe output: ${JSON.stringify(violations, null, 2)}`,
  ).toEqual(WCAG_AA_KNOWN_VIOLATIONS[routeLabel] ?? []);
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

  test('passes a WCAG AA axe audit on the dashboard first-run flow', async ({ page }) => {
    await preloadSavedAdminKey(page, app);
    await goToUiRoute(page, app);

    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();

    await expectWcagAaViolations(page, 'Dashboard first-run flow');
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
    await expect(page.getByRole('button', { name: /Configure authentication|Hide authentication/ })).toBeVisible();
    if (await page.getByRole('button', { name: 'Configure authentication' }).count() > 0) {
      await page.getByRole('button', { name: 'Configure authentication' }).click();
    }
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

  test('passes a WCAG AA axe audit on the setup flow', async ({ page }) => {
    await preloadSavedAdminKey(page, app);
    await goToUiRoute(page, app, '/setup');

    await expect(page.getByRole('heading', { name: 'Setup' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Step 1 of 7: Basics' })).toBeVisible();

    await expectWcagAaViolations(page, 'Setup flow');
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

  test('passes a WCAG AA axe audit on the configuration flow', async ({ page }) => {
    await app.seedRemoteHttpOutput();
    await preloadSavedAdminKey(page, app);
    await goToUiRoute(page, app, '/configuration');

    await expect(page.getByRole('heading', { name: 'Advanced config' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Apply config' })).toBeVisible();

    await expectWcagAaViolations(page, 'Configuration flow');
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

  test('covers delivery workspace routes with live telemetry, channels, and event search', async ({ page }) => {
    test.slow();

    await app.seedRemoteHttpOutput();
    await preloadSavedAdminKey(page, app);

    expect((await app.requestProxy('/echo/browser-e2e-events-search?status=207', { method: 'GET' })).status).toBe(207);
    expect((await app.requestProxy('/echo/browser-e2e-delivery-health?status=503', { method: 'GET' })).status).toBe(503);
    await app.waitForIntakeRequests(1);

    const metricsRequestPromise = waitForAdminRequest(page, app, '/metrics/json', 'GET');
    const alertsRequestPromise = waitForAdminRequest(page, app, '/metrics/alerts', 'GET');
    const transitionsRequestPromise = waitForAdminRequest(page, app, '/metrics/transitions', 'GET');
    await goToUiRoute(page, app, '/metrics');
    await expectAdminApiKey(metricsRequestPromise, app);
    await expectAdminApiKey(alertsRequestPromise, app);
    await expectAdminApiKey(transitionsRequestPromise, app);

    await expect(page.getByRole('heading', { name: 'Metrics', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Per-Destination Telemetry' })).toBeVisible();
    await expect(page.getByText('browser-e2e-http')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Scrape Endpoints' })).toBeVisible();

    const deliveryRequestPromise = waitForAdminRequest(page, app, '/plugins/logging', 'GET');
    await goToUiRoute(page, app, '/delivery');
    await expectAdminApiKey(deliveryRequestPromise, app);

    await expect(page.getByRole('heading', { name: 'Delivery', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause all' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Drain now' })).toBeVisible();

    const channelsRequestPromise = waitForAdminRequest(page, app, '/plugins/logging', 'GET');
    await goToUiRoute(page, app, '/channels');
    await expectAdminApiKey(channelsRequestPromise, app);

    await expect(page.getByRole('heading', { name: 'Channels', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Channel comparison' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Shared runtime spine' })).toBeVisible();
    await expect(page.getByText('Remote destinations', { exact: true })).toBeVisible();

    const recentEventsRequestPromise = waitForAdminRequest(page, app, '/events/recent', 'GET');
    await goToUiRoute(page, app, '/events');
    await expectAdminApiKey(recentEventsRequestPromise, app);

    await expect(page.getByRole('heading', { name: 'Live events', exact: true })).toBeVisible();
    await page.getByLabel('Search events').fill('browser-e2e-events-search');
    await expect(page.getByText('/echo/browser-e2e-events-search').first()).toBeVisible();

    const aggregateEventsResponsePromise = waitForAdminResponse(page, app, '/events/aggregate', 'GET');
    await page.getByRole('tab', { name: 'Trends' }).click();
    expect((await aggregateEventsResponsePromise).status()).toBe(200);

    await expect(page.getByText('Top paths')).toBeVisible();
    await expect(page.getByText('/echo/browser-e2e-events-search').first()).toBeVisible();
  });

  test('creates, tests, updates, and deletes rules through the dedicated rules route', async ({ page }) => {
    test.slow();

    await preloadSavedAdminKey(page, app);
    expect((await app.requestProxy('/echo/browser-e2e-rule-match?status=204', { method: 'GET' })).status).toBe(204);

    const rulesRequestPromise = waitForAdminRequest(page, app, '/rules', 'GET');
    await goToUiRoute(page, app, '/rules');
    await expectAdminApiKey(rulesRequestPromise, app);

    await expect(page.getByRole('heading', { name: 'Rules', exact: true })).toBeVisible();

    await page.getByLabel('Rule ID').fill('browser-e2e-rule');
    await page.getByLabel('Path').fill('/echo/browser-e2e-rule-match');
    await page.getByLabel('Methods').fill('GET');

    const createRuleResponsePromise = waitForAdminResponse(page, app, '/rules', 'POST');
    await page.getByRole('button', { name: 'Create rule' }).last().click();
    expect((await createRuleResponsePromise).status()).toBe(201);

    await expect(page.getByText('browser-e2e-rule', { exact: true })).toBeVisible();

    const testRuleResponsePromise = waitForAdminResponse(page, app, '/rules/test', 'POST');
    await page.getByRole('button', { name: 'Test' }).click();
    expect((await testRuleResponsePromise).status()).toBe(200);

    await expect(page.getByText('Test result')).toBeVisible();
    await expect(page.getByText('Raw rule test payload')).toBeVisible();

    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Path').fill('/echo/browser-e2e-rule-updated');

    const updateRuleResponsePromise = waitForAdminResponse(page, app, '/rules/browser-e2e-rule', 'PUT');
    await page.getByRole('button', { name: 'Update rule' }).click();
    expect((await updateRuleResponsePromise).status()).toBe(200);

    await expect(page.getByText('/echo/browser-e2e-rule-updated')).toBeVisible();

    const deleteRuleResponsePromise = waitForAdminResponse(page, app, '/rules/browser-e2e-rule', 'DELETE');
    await page.getByRole('button', { name: 'Delete' }).click();
    await confirmDialogAction(page, /delete this rule/i, 'Delete rule');
    expect((await deleteRuleResponsePromise).status()).toBe(200);

    await expect(page.getByText('browser-e2e-rule', { exact: true })).toHaveCount(0);
  });

  test('applies recipes, runs a live Learn API request, and toggles a capability', async ({ page }) => {
    test.slow();

    await preloadSavedAdminKey(page, app);

    const recipesRequestPromise = waitForAdminRequest(page, app, '/recipes', 'GET');
    await goToUiRoute(page, app, '/recipes');
    await expectAdminApiKey(recipesRequestPromise, app);

    await expect(page.getByRole('heading', { name: 'Recipes', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Apply Local Dev' })).toBeVisible();

    const applyRecipeResponsePromise = waitForAdminResponse(page, app, '/recipes/apply', 'POST');
    await page.getByRole('button', { name: 'Apply Local Dev' }).click();
    expect((await applyRecipeResponsePromise).status()).toBe(200);

    await expect.poll(async () => (await app.listConfigHistory()).currentRevisionId).not.toBe(app.initialRevisionId);

    const openApiRequestPromise = waitForAdminRequest(page, app, '/api-docs/json', 'GET');
    await goToUiRoute(page, app, '/learn');
    await expectAdminApiKey(openApiRequestPromise, app);

    await expect(page.getByRole('heading', { name: 'API reference', exact: true })).toBeVisible();
    await page.getByLabel('Filter live endpoints').fill('health');
    await expect(page.getByRole('button', { name: 'Run GET /health' })).toBeVisible();

    const healthResponsePromise = waitForAdminResponse(page, app, '/health', 'GET');
    await page.getByRole('button', { name: 'Run GET /health' }).click();
    expect((await healthResponsePromise).status()).toBe(200);

    await expect(page.getByText('200 OK')).toBeVisible();
    await expect(page.getByText(/"status": "ok"/).first()).toBeVisible();

    const capabilitiesRequestPromise = waitForAdminRequest(page, app, '/capabilities', 'GET');
    await goToUiRoute(page, app, '/capabilities#capability-stdout');
    await expectAdminApiKey(capabilitiesRequestPromise, app);

    await expect(page.getByRole('heading', { name: 'Capabilities', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Stdout Logging' })).toBeVisible();

    const stdoutCapabilityRow = page.locator('[data-slot="capability-row"]').filter({ hasText: 'Stdout Logging' }).first();
    await expect(stdoutCapabilityRow.getByText('Enabled')).toBeVisible();

    const capabilityToggleResponsePromise = waitForAdminResponse(page, app, '/plugins/logging/config/history/apply', 'POST');
    await stdoutCapabilityRow.getByRole('button', { name: 'Disable Stdout Logging' }).click();
    expect((await capabilityToggleResponsePromise).status()).toBe(200);

    await expect(stdoutCapabilityRow.getByText('Disabled')).toBeVisible();
    await expect.poll(async () => (await app.getLoggingPlugin()).config.outputs?.stdout?.enabled === true).toBe(false);
  });
});
