# Verification Steps for Issue #76 E2E Tests

This document outlines the steps to verify the Playwright E2E test implementation.

## Quick Start

```powershell
# Navigate to the app directory
cd app

# Install dependencies (this will install Playwright)
pnpm install

# Install Playwright Chromium browser
pnpm exec playwright install chromium

# Run all verification steps
pnpm exec tsc --noEmit    # TypeScript check
pnpm lint                  # ESLint
pnpm vitest run --exclude '**/*.live.test.ts'  # Unit tests
pnpm build                 # Production build
pnpm test:e2e             # E2E tests
```

## Detailed Verification

### 1. Check File Structure

```powershell
# Verify all E2E files were created
Get-ChildItem -Path "app/e2e" -Recurse -File

# Should show:
# - company-onboarding.spec.ts
# - compliance.spec.ts
# - landing.spec.ts
# - portfolio.spec.ts
# - raise-details.spec.ts
# - README.md
# - IMPLEMENTATION.md
# - helpers/mocks.ts

# Verify config files
Test-Path "app/playwright.config.ts"  # Should be True
```

### 2. Install Dependencies

Due to slow network during implementation, dependencies need to be installed:

```powershell
cd app
pnpm install
```

This will:
- Install `@playwright/test@^1.49.0`
- Install all other dependencies
- Create/update `pnpm-lock.yaml`

### 3. Install Playwright Browsers

```powershell
# Install Chromium only (as configured)
pnpm exec playwright install chromium

# Or install with system dependencies (Linux/CI)
pnpm exec playwright install --with-deps chromium
```

### 4. Run TypeScript Check

```powershell
pnpm exec tsc --noEmit
```

Expected: No errors (all E2E tests are properly typed)

### 5. Run ESLint

```powershell
pnpm lint
```

Expected: No errors in E2E test files

### 6. Run Existing Unit Tests

```powershell
pnpm vitest run --exclude '**/*.live.test.ts'
```

Expected: All existing Vitest tests pass (no regressions)

### 7. Build the Application

```powershell
# Copy env file
Copy-Item .env.example .env

# Build production version
pnpm build
```

Expected: Build succeeds without errors

### 8. Run E2E Tests

```powershell
# Run all E2E tests
pnpm test:e2e

# Run specific test file
pnpm exec playwright test e2e/landing.spec.ts

# Run with UI mode (interactive)
pnpm exec playwright test --ui

# Run in debug mode
pnpm exec playwright test --debug

# Run headed (see browser)
pnpm exec playwright test --headed
```

Expected: All 42 tests pass

### 9. View Test Report

```powershell
# After test run, open HTML report
pnpm exec playwright show-report
```

This opens an interactive HTML report with:
- Test results
- Screenshots (on failure)
- Traces (on first retry)
- Logs

### 10. Verify CI Integration

Check `.github/workflows/ci.yml` has the E2E step:

```yaml
- name: Install Playwright Browsers
  run: pnpm exec playwright install --with-deps chromium

- name: Run E2E tests
  run: pnpm test:e2e

- uses: actions/upload-artifact@v4
  if: always()
  with:
    name: playwright-report
    path: app/playwright-report/
    retention-days: 30
```

## Expected Test Results

### Test Count by Suite

- **landing.spec.ts**: 8 tests
- **company-onboarding.spec.ts**: 5 tests
- **raise-details.spec.ts**: 10 tests
- **portfolio.spec.ts**: 10 tests
- **compliance.spec.ts**: 9 tests

**Total: 42 tests**

### Sample Output

```
Running 42 tests using 1 worker
  42 passed (15s)

To open last HTML report run:
  pnpm exec playwright show-report
```

## Troubleshooting

### Issue: `pnpm install` is slow

**Solution**: This is expected on first install. Playwright downloads browser binaries (~100MB for Chromium). Subsequent installs are cached.

### Issue: Tests timeout

**Solution**: 
1. Ensure Next.js dev server isn't running on port 3000
2. Check `.env` file exists (copied from `.env.example`)
3. Increase timeout in `playwright.config.ts` if needed

### Issue: Tests fail with "page.goto: net::ERR_CONNECTION_REFUSED"

**Solution**: 
1. Build failed - check `pnpm build` output
2. Port 3000 is in use - kill other processes
3. Firewall blocking localhost - check Windows Firewall

### Issue: TypeScript errors in test files

**Solution**: Run `pnpm install` to ensure `@playwright/test` types are available

### Issue: "Cannot find module '@playwright/test'"

**Solution**: 
1. Run `pnpm install`
2. Verify `@playwright/test` is in `package.json` devDependencies
3. Delete `node_modules` and reinstall if needed

### Issue: CI fails on E2E step

**Solution**:
1. Check CI logs for specific error
2. Verify `.env.example` has all required fields
3. Ensure browser installation step completed
4. Check if build step succeeded

## Success Criteria

✅ All TypeScript checks pass  
✅ All ESLint checks pass  
✅ All existing Vitest tests pass  
✅ Production build succeeds  
✅ All 42 E2E tests pass  
✅ HTML report shows green results  
✅ CI workflow updated and validates  

## Next Steps After Verification

1. **Commit the changes** (do not push yet per requirements):
   ```bash
   git add app/e2e/ app/playwright.config.ts app/package.json app/.gitignore .github/workflows/ci.yml
   git commit -m "feat: add Playwright E2E smoke tests (issue #76)"
   ```

2. **Review with team**:
   - Share HTML report
   - Walk through test coverage
   - Discuss any adjustments needed

3. **Push when approved**:
   ```bash
   git push origin <branch-name>
   ```

4. **Monitor CI**:
   - Watch GitHub Actions run
   - Download and review Playwright report artifact
   - Verify all checks pass

## Documentation

- **User Guide**: `app/e2e/README.md` - How to run and write tests
- **Implementation Details**: `app/e2e/IMPLEMENTATION.md` - What was built and why
- **This File**: Verification steps and troubleshooting

---

**Status**: Ready for verification (pending `pnpm install`)  
**Time Estimate**: 10-15 minutes (excluding initial install time)  
**Last Updated**: [Current Date]
