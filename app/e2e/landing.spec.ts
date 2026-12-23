import { test, expect } from "@playwright/test";
import { setupMocks } from "./helpers/mocks";

test.describe("Landing Page", () => {
  test.beforeEach(async ({ page }) => {
    await setupMocks(page);
  });

  test("should load the landing page", async ({ page }) => {
    await page.goto("/");
    
    // Check that the page loads
    await expect(page).toHaveTitle(/dvdnd/i);
    
    // Verify main content is present
    await expect(page.locator("main")).toBeVisible();
  });

  test("should display navigation to company and investor paths", async ({ page }) => {
    await page.goto("/");
    
    // Check for business CTA
    const businessSection = page.getByText("For businesses");
    await expect(businessSection).toBeVisible();
    
    // Check for investor CTA
    const investorSection = page.getByText("For investors");
    await expect(investorSection).toBeVisible();
    
    // Verify CTA buttons exist
    const raiseButton = page.getByRole("link", { name: /raise for your business/i });
    await expect(raiseButton).toBeVisible();
    await expect(raiseButton).toHaveAttribute("href", "/company");
    
    const investButton = page.getByRole("link", { name: /start investing/i });
    await expect(investButton).toBeVisible();
    await expect(investButton).toHaveAttribute("href", "/signin");
  });

  test("should navigate to company onboarding", async ({ page }) => {
    await page.goto("/");
    
    // Click the raise for business button
    await page.getByRole("link", { name: /raise for your business/i }).click();
    
    // Should navigate to /company
    await expect(page).toHaveURL(/\/company/);
  });

  test("should navigate to investor sign-in", async ({ page }) => {
    await page.goto("/");
    
    // Click the start investing button
    await page.getByRole("link", { name: /start investing/i }).click();
    
    // Should navigate to /signin
    await expect(page).toHaveURL(/\/signin/);
  });

  test("should display How It Works section", async ({ page }) => {
    await page.goto("/");
    
    // The HowItWorks component should be present
    const main = page.locator("main");
    await expect(main).toBeVisible();
    
    // Check for key content
    await expect(page.locator("text=Get started")).toBeVisible();
  });

  test("should have accessible navigation", async ({ page }) => {
    await page.goto("/");
    
    // Check that the main CTA section has proper ARIA label
    const ctaSection = page.locator('section[aria-label="Get started"]');
    await expect(ctaSection).toBeVisible();
    
    // Links should be keyboard navigable
    const raiseLink = page.getByRole("link", { name: /raise for your business/i });
    await raiseLink.focus();
    await expect(raiseLink).toBeFocused();
  });
});
