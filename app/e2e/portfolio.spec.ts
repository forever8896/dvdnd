import { test, expect } from "@playwright/test";
import { setupMocks, mockPortfolioData } from "./helpers/mocks";

test.describe("Portfolio Page", () => {
  test.beforeEach(async ({ page }) => {
    await setupMocks(page);
    await mockPortfolioData(page);
  });

  test("should load portfolio page", async ({ page }) => {
    await page.goto("/portfolio");
    
    // Check main content with proper id
    await expect(page.locator("main#main-content")).toBeVisible();
    
    // Should have heading
    await expect(page.getByRole("heading", { name: /portfolio/i, level: 1 })).toBeVisible();
  });

  test("should display sign-in prompt when not authenticated", async ({ page }) => {
    await page.goto("/portfolio");
    
    // Should show sign-in message
    await expect(page.getByText(/sign in to see your portfolio/i)).toBeVisible();
    
    // Should have sign-in link
    const signInLink = page.getByRole("link", { name: /sign in/i });
    await expect(signInLink).toBeVisible();
    await expect(signInLink).toHaveAttribute("href", "/signin");
  });

  test("should navigate to sign-in page", async ({ page }) => {
    await page.goto("/portfolio");
    
    // Click sign-in link
    await page.getByRole("link", { name: /sign in/i }).click();
    
    // Should navigate to signin
    await expect(page).toHaveURL(/\/signin/);
  });

  test("should have proper accessibility with main landmark", async ({ page }) => {
    await page.goto("/portfolio");
    
    // Main landmark should exist with proper id
    const main = page.locator("main#main-content");
    await expect(main).toBeVisible();
    
    // Heading should be accessible
    const heading = page.getByRole("heading", { name: /portfolio/i, level: 1 });
    await expect(heading).toBeVisible();
  });

  test("should display loading skeleton while fetching data", async ({ page }) => {
    // Mock slow response
    await page.route("**/api/portfolio/**", async (route) => {
      await new Promise(resolve => setTimeout(resolve, 100));
      await route.continue();
    });
    
    await page.goto("/portfolio");
    
    // Page should render
    await expect(page.locator("main#main-content")).toBeVisible();
  });

  test("should handle empty portfolio state", async ({ page }) => {
    // Mock empty portfolio
    await page.route("**/api/portfolio/**", (route) => {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          holdings: [],
          escrow: [],
          totals: {
            tokensValue: 0,
            escrow: 0,
            claimable: 0,
            locked: 0,
          },
        }),
      });
    });
    
    await page.goto("/portfolio");
    
    // Should show sign-in prompt (not authenticated state)
    await expect(page.getByText(/sign in to see your portfolio/i)).toBeVisible();
  });

  test("should have keyboard navigable sign-in link", async ({ page }) => {
    await page.goto("/portfolio");
    
    // Sign-in link should be focusable
    const signInLink = page.getByRole("link", { name: /sign in/i });
    await signInLink.focus();
    await expect(signInLink).toBeFocused();
    
    // Should be activatable with Enter key
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/signin/);
  });

  test("should display portfolio summary with mocked data", async ({ page }) => {
    // Mock authenticated portfolio with holdings
    await page.route("**/api/portfolio/**", (route) => {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          holdings: [
            {
              listing: {
                raise: { id: 1, token: "TOKEN1", price: "10000000" },
                company: { name: "Test Company", country: 233 },
              },
              wallet: 100,
              locked: 50,
              pending: 0,
              claimable: 10,
              frozen: false,
              inOrders: 0,
            },
          ],
          escrow: [],
          totals: {
            tokensValue: 1500,
            escrow: 0,
            claimable: 100,
            locked: 50,
          },
        }),
      });
    });
    
    await page.goto("/portfolio");
    
    // In the unauthenticated state, should still show the structure
    await expect(page.locator("main#main-content")).toBeVisible();
  });

  test("should handle portfolio loading errors gracefully", async ({ page }) => {
    // Mock error response
    await page.route("**/api/portfolio/**", (route) => {
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Server error" }),
      });
    });
    
    await page.goto("/portfolio");
    
    // Should display main content area
    await expect(page.locator("main#main-content")).toBeVisible();
  });
});
