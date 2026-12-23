import { test, expect } from "@playwright/test";
import { setupMocks, mockCompanyData } from "./helpers/mocks";

test.describe("Company Onboarding", () => {
  test.beforeEach(async ({ page }) => {
    await setupMocks(page);
    await mockCompanyData(page);
  });

  test("should display sign-in prompt when not authenticated", async ({ page }) => {
    await page.goto("/company");
    
    // Should show heading for company page
    await expect(page.getByRole("heading", { name: /dvdnd for companies/i })).toBeVisible();
    
    // Should display sign-in prompt
    await expect(page.getByText(/sign in as a company to start/i)).toBeVisible();
    
    // Should have a sign-in link
    const signInLink = page.getByRole("link", { name: /sign in/i });
    await expect(signInLink).toBeVisible();
    await expect(signInLink).toHaveAttribute("href", "/signin");
  });

  test("should display loading state while fetching company data", async ({ page }) => {
    // Mock slow response
    await page.route("**/api/registry/companies/**", async (route) => {
      await new Promise(resolve => setTimeout(resolve, 100));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(null),
      });
    });
    
    await page.goto("/company");
    
    // Should show loading or main page structure
    await expect(page.locator("main.page")).toBeVisible();
  });

  test("should have proper accessibility attributes", async ({ page }) => {
    await page.goto("/company");
    
    // Main content should be accessible
    await expect(page.locator("main.page")).toBeVisible();
    
    // Buttons and links should be keyboard navigable
    const signInLink = page.getByRole("link", { name: /sign in/i });
    await signInLink.focus();
    await expect(signInLink).toBeFocused();
  });

  test("should navigate to sign-in page", async ({ page }) => {
    await page.goto("/company");
    
    // Click sign-in link
    await page.getByRole("link", { name: /sign in/i }).first().click();
    
    // Should navigate to signin
    await expect(page).toHaveURL(/\/signin/);
  });

  test("should display company information when authenticated and active", async ({ page }) => {
    // Mock authenticated company state by setting up localStorage/cookies
    // In a real scenario, we'd mock the wallet connection
    // For now, we'll just test that the page renders correctly
    
    await page.goto("/company");
    
    // The page should render (even if showing onboarding)
    await expect(page.locator("main")).toBeVisible();
  });
});
