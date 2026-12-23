import type { Page, Route } from "@playwright/test";

/**
 * Mock Stellar Horizon RPC and Soroban RPC endpoints
 */
export async function mockStellarRPC(page: Page) {
  // Mock Horizon API endpoints
  await page.route("**/api.stellar.org/**", (route: Route) => {
    const url = route.request().url();
    
    if (url.includes("/accounts/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "GDUMMY",
          account_id: "GDUMMY",
          sequence: "1",
          balances: [],
        }),
      });
    }
    
    if (url.includes("/operations")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          _embedded: { records: [] },
        }),
      });
    }

    return route.continue();
  });

  // Mock Soroban RPC
  await page.route("**/soroban/rpc", (route: Route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        result: {
          value: "",
        },
      }),
    });
  });
}

/**
 * Mock registry API endpoints
 */
export async function mockRegistryAPI(page: Page) {
  await page.route("**/api/registry/**", (route: Route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {},
      }),
    });
  });
}

/**
 * Mock KYB/KYC endpoints (Didit)
 */
export async function mockKYCAPI(page: Page) {
  await page.route("**/api/didit/**", (route: Route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
      }),
    });
  });

  await page.route("**/api/kyb/**", (route: Route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
      }),
    });
  });
}

/**
 * Mock accreditation endpoints
 */
export async function mockAccreditationAPI(page: Page) {
  await page.route("**/api/accredit/**", (route: Route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        attested: false,
        selfCertified: false,
      }),
    });
  });
}

/**
 * Mock sponsor endpoints
 */
export async function mockSponsorAPI(page: Page) {
  await page.route("**/api/sponsor/**", (route: Route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
      }),
    });
  });
}

/**
 * Setup all standard mocks for deterministic E2E tests
 */
export async function setupMocks(page: Page) {
  await mockStellarRPC(page);
  await mockRegistryAPI(page);
  await mockKYCAPI(page);
  await mockAccreditationAPI(page);
  await mockSponsorAPI(page);
}

/**
 * Mock successful company data for company flows
 */
export async function mockCompanyData(page: Page) {
  // Mock company discovery and profile
  await page.route("**/api/registry/companies/**", (route: Route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: 1,
        name: "Test Company Inc",
        country: 233, // United States
        reg_no: "12345678",
        status: 1, // Active
        payout_bps: 1500,
      }),
    });
  });
}

/**
 * Mock listing data for raise flows
 */
export async function mockListingData(page: Page, raiseId: string = "1") {
  await page.route(`**/api/listings/${raiseId}`, (route: Route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        raise: {
          id: parseInt(raiseId),
          state: 1, // Open
          raised: "250000000000",
          min_raise: "100000000000",
          max_raise: "500000000000",
          investors: 3,
          deadline: Math.floor(Date.now() / 1000) + 86400 * 30, // 30 days from now
          price: "10000000",
        },
        company: {
          id: 1,
          name: "Test Company Inc",
          country: 233,
          payout_bps: 1500,
        },
        profile: {
          sector: "Technology",
          netProfit: 100000,
          description: "A test company for E2E tests",
        },
      }),
    });
  });
}

/**
 * Mock portfolio data
 */
export async function mockPortfolioData(page: Page) {
  await page.route("**/api/portfolio/**", (route: Route) => {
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
}
