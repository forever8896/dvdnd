# E2E Tests

End-to-end smoke tests for the dvdnd application using Playwright.

## Overview

These tests verify critical user journeys without requiring live blockchain networks or external services. All external dependencies are mocked using Playwright's `page.route()` to ensure deterministic, fast, and reliable tests.

## Test Coverage

- **Landing Page** (`landing.spec.ts`): Navigation, CTAs, accessibility
- **Company Onboarding** (`company-onboarding.spec.ts`): Company sign-in flow, onboarding state
- **Raise Details** (`raise-details.spec.ts`): Raise page navigation, tabs, breadcrumbs
- **Portfolio** (`portfolio.spec.ts`): Portfolio viewing, holdings display
- **Compliance** (`compliance.spec.ts`): Compliance page access, CSV export structure

## Mocked Services

The tests mock the following external services (see `helpers/mocks.ts`):

- **Stellar Horizon RPC**: Account queries, operations
- **Soroban RPC**: Smart contract calls
- **Registry API**: Company verification, listings
- **KYB/KYC APIs**: Didit identity verification
- **Accreditation API**: Investor accreditation status
- **Sponsor API**: Fee sponsorship

## Running Tests

### Locally

```bash
# Install dependencies (if not already done)
pnpm install

# Install Playwright browsers (Chromium only)
pnpm exec playwright install chromium

# Run all E2E tests
pnpm test:e2e

# Run tests in UI mode (interactive)
pnpm exec playwright test --ui

# Run specific test file
pnpm exec playwright test e2e/landing.spec.ts

# Debug mode
pnpm exec playwright test --debug
```

### In CI

E2E tests run automatically in the GitHub Actions workflow after the build step:

1. Build the production application
2. Install Playwright with Chromium
3. Run all E2E tests
4. Upload test reports as artifacts (available for 30 days)

## Configuration

See `playwright.config.ts` for:

- **Browser**: Chromium only (for speed and consistency)
- **Base URL**: http://localhost:3000
- **Retries**: 2 on CI, 0 locally
- **Workers**: 1 on CI (sequential), parallel locally
- **Web Server**: Automatically starts `pnpm build && pnpm start`

## Writing New Tests

1. Create a new `.spec.ts` file in the `e2e/` directory
2. Import mocks: `import { setupMocks } from "./helpers/mocks";`
3. Set up mocks in `beforeEach`: `await setupMocks(page);`
4. Write test cases using Playwright's API
5. Use semantic selectors (roles, labels) for accessibility
6. Mock any additional API endpoints as needed

### Example

```typescript
import { test, expect } from "@playwright/test";
import { setupMocks } from "./helpers/mocks";

test.describe("New Feature", () => {
  test.beforeEach(async ({ page }) => {
    await setupMocks(page);
  });

  test("should do something", async ({ page }) => {
    await page.goto("/new-feature");
    await expect(page.getByRole("heading")).toBeVisible();
  });
});
```

## Best Practices

- Use `getByRole`, `getByLabel`, `getByText` for accessible selectors
- Avoid brittle CSS selectors or XPath when possible
- Mock all external dependencies for speed and determinism
- Test user journeys, not implementation details
- Keep tests independent and idempotent
- Use descriptive test names that explain what is being tested

## Debugging

- **UI Mode**: `pnpm exec playwright test --ui` - Interactive test runner
- **Debug Mode**: `pnpm exec playwright test --debug` - Step through with debugger
- **Headed Mode**: `pnpm exec playwright test --headed` - See the browser
- **Trace Viewer**: After a failure, open `playwright-report/index.html`

## Troubleshotics

### Tests fail locally but pass in CI

- Ensure you've run `pnpm build` before testing
- Check that the dev server isn't running on port 3000
- Verify `.env` file is set up correctly

### Timeout errors

- Check that mocked responses are set up correctly
- Increase timeout in `playwright.config.ts` if needed
- Ensure the Next.js server starts successfully

### Flaky tests

- Add explicit waits for async operations
- Ensure mocks are properly set up in `beforeEach`
- Check for race conditions in the application code
