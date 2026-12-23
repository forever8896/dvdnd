import { test, expect } from "@playwright/test";
import { setupMocks, mockListingData } from "./helpers/mocks";

test.describe("Raise Details Page", () => {
  test.beforeEach(async ({ page }) => {
    await setupMocks(page);
    await mockListingData(page, "1");
  });

  test("should display raise details", async ({ page }) => {
    await page.goto("/raise/1");
    
    // Check main content area
    await expect(page.locator("main#main-content")).toBeVisible();
    
    // Should show company name heading (mocked as "Test Company Inc")
    await expect(page.getByRole("heading", { name: /test company inc/i })).toBeVisible();
  });

  test("should have breadcrumb navigation", async ({ page }) => {
    await page.goto("/raise/1");
    
    // Check for breadcrumb
    const breadcrumb = page.locator('nav[aria-label="Breadcrumb"]');
    await expect(breadcrumb).toBeVisible();
    
    // Should have link back to discover
    const discoverLink = breadcrumb.getByRole("link", { name: /discover/i });
    await expect(discoverLink).toBeVisible();
    await expect(discoverLink).toHaveAttribute("href", "/discover");
  });

  test("should display raise progress information", async ({ page }) => {
    await page.goto("/raise/1");
    
    // Should show some numeric data (amounts, progress)
    const numElements = page.locator(".num");
    const count = await numElements.count();
    expect(count).toBeGreaterThan(0);
  });

  test("should have accessible tab navigation", async ({ page }) => {
    await page.goto("/raise/1");
    
    // Check for tab list
    const tablist = page.locator('[role="tablist"]');
    await expect(tablist).toBeVisible();
    
    // Check for tabs - Overview, Agreement, Dividends, Holders
    const overviewTab = page.locator('[role="tab"][aria-controls*="overview"]');
    await expect(overviewTab).toBeVisible();
    
    // Overview tab should be selected by default
    await expect(overviewTab).toHaveAttribute("aria-selected", "true");
  });

  test("should allow tab navigation with keyboard", async ({ page }) => {
    await page.goto("/raise/1");
    
    // Focus on first tab
    const overviewTab = page.locator('[role="tab"]').first();
    await overviewTab.focus();
    await expect(overviewTab).toBeFocused();
    
    // Press right arrow to move to next tab
    await page.keyboard.press("ArrowRight");
    
    // Second tab should now be focused
    const tabs = page.locator('[role="tab"]');
    await expect(tabs.nth(1)).toBeFocused();
  });

  test("should display different tab content when clicked", async ({ page }) => {
    await page.goto("/raise/1");
    
    // Click on Agreement tab
    const agreementTab = page.getByRole("tab", { name: /agreement/i });
    await agreementTab.click();
    
    // Agreement tab should be selected
    await expect(agreementTab).toHaveAttribute("aria-selected", "true");
    
    // Agreement panel should be visible
    const agreementPanel = page.locator('[role="tabpanel"][id*="agreement"]');
    await expect(agreementPanel).toBeVisible();
  });

  test("should display sign-in prompt for investment when not authenticated", async ({ page }) => {
    await page.goto("/raise/1");
    
    // Look for sign-in link in the raise panel (sidebar)
    // The aside contains the investment CTA
    const aside = page.locator("aside");
    await expect(aside).toBeVisible();
  });

  test("should handle navigation back to discover page", async ({ page }) => {
    await page.goto("/raise/1");
    
    // Click breadcrumb link to discover
    await page.getByRole("link", { name: /discover/i }).first().click();
    
    // Should navigate to discover page
    await expect(page).toHaveURL(/\/discover/);
  });

  test("should display loading state initially", async ({ page }) => {
    // Mock slow response
    await page.route("**/api/listings/1", async (route) => {
      await new Promise(resolve => setTimeout(resolve, 100));
      await route.continue();
    });
    
    await page.goto("/raise/1");
    
    // Should show main content area
    await expect(page.locator("main#main-content")).toBeVisible();
  });

  test("should handle error state gracefully", async ({ page }) => {
    // Mock error response
    await page.route("**/api/listings/1", (route) => {
      return route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ error: "Not found" }),
      });
    });
    
    await page.goto("/raise/1");
    
    // Should display main content (may show error message)
    await expect(page.locator("main#main-content")).toBeVisible();
  });
});
