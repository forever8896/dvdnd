# Mobile layout audit - issue #17

## Scope and method

The four real route components (company dashboard, raise setup, compliance, and portfolio), Nav and Footer are rendered with deterministic populated read fixtures from `app/src/test/mobile-layout.test.tsx`. The fixtures supply wallet addresses and chain read results; they never sign, submit transactions, or require secrets. This is a Chromium 160 desktop browser with 375x900 and 414x900 viewports, **not physical-device or live-wallet testing**. A 1280px desktop control is also checked. Screenshots include the app's Archivo and JetBrains Mono fonts. Demo persona loading is excluded; page data is mocked, not a claim about current testnet balances.

Before images use the exact upstream source/CSS at `f15cdd14cc11d75bc99eb521b6f69368727497f4`; after images use the same fixture values and current source. Full-page before screenshots can be wider than the viewport because they deliberately capture the original overflow.

Fixtures include a long company name, large header balance, raise inputs, populated holder/audit tables with a long reason and transaction link, portfolio holdings and escrow. Signed-out gates and the onboarding responsive scope have additional render tests. Hydrated transaction dialogs, real wallet approval, physical touch behavior, and screen-reader speech are not tested by these fixtures.

## Results

| Page | Before document width at 375 / 414 | After document width | Mobile targets under 44px before to after |
| --- | --- | --- | --- |
| Dashboard | 375 / 414 | 375 / 414 | 9 to 0 |
| Raise | 375 / 414 | 375 / 414 | 20 to 0 |
| Compliance | 689 / 689 | 375 / 414 | 19 to 0 |
| Portfolio | 504 / 504 | 375 / 414 | 11 to 0 |

Counts include visible navigation/footer targets and disabled controls. All four table regions retain native column headers in Chromium's accessibility tree (10 compliance, 11 portfolio). Each overflowing region can receive keyboard focus and scroll using ArrowRight. Tables keep a readable 640px minimum inside their own scroll container; the document is not clipped with `overflow: hidden`. Relative positioning contains the absolutely positioned screen-reader labels that previously escaped the scroller. All four desktop controls remain within 1280px; the 44px rule is mobile-only.

[Before measurements](mobile-layout/before-measurements.json) to [After measurements](mobile-layout/after-measurements.json)

## Screenshots

| Page | Viewport | Before | After |
| --- | --- | --- | --- |
| Company dashboard | 375px | ![Before Company dashboard 375px](mobile-layout/before-dashboard-375.png) | ![After Company dashboard 375px](mobile-layout/after-dashboard-375.png) |
| Company dashboard | 414px | ![Before Company dashboard 414px](mobile-layout/before-dashboard-414.png) | ![After Company dashboard 414px](mobile-layout/after-dashboard-414.png) |
| Raise setup | 375px | ![Before Raise setup 375px](mobile-layout/before-raise-375.png) | ![After Raise setup 375px](mobile-layout/after-raise-375.png) |
| Raise setup | 414px | ![Before Raise setup 414px](mobile-layout/before-raise-414.png) | ![After Raise setup 414px](mobile-layout/after-raise-414.png) |
| Compliance | 375px | ![Before Compliance 375px](mobile-layout/before-compliance-375.png) | ![After Compliance 375px](mobile-layout/after-compliance-375.png) |
| Compliance | 414px | ![Before Compliance 414px](mobile-layout/before-compliance-414.png) | ![After Compliance 414px](mobile-layout/after-compliance-414.png) |
| Portfolio | 375px | ![Before Portfolio 375px](mobile-layout/before-portfolio-375.png) | ![After Portfolio 375px](mobile-layout/after-portfolio-375.png) |
| Portfolio | 414px | ![Before Portfolio 414px](mobile-layout/before-portfolio-414.png) | ![After Portfolio 414px](mobile-layout/after-portfolio-414.png) |

## Reproduce

From `app/`, install the locked dependencies and run:

```sh
MOBILE_AUDIT_OUTPUT=/tmp/dvdnd-mobile pnpm vitest run src/test/mobile-layout.test.tsx
# Install the optional browser checker outside the application dependencies:
npm install --prefix /tmp/dvdnd-browser --ignore-scripts playwright-core@1.66.0
PLAYWRIGHT_MODULE=/tmp/dvdnd-browser/node_modules/playwright-core \
CHROMIUM_EXECUTABLE=/path/to/chrome \
node scripts/check-mobile-layout.cjs after /tmp/dvdnd-mobile
```

Use an installed Chromium executable. The checker allows only Google font requests; all application requests are blocked. `MOBILE_FONT_CSS=/path/to/fonts.css` can supply an offline stylesheet with embedded Archivo/JetBrains Mono fonts and their `--font-archivo`/`--font-jetbrains` variables. It exports the screenshots and measurements into the fixture directory, checks root/body scroll widths, mobile target sizes, accessibility headers and keyboard scrolling. `before` mode records baseline failures without asserting the fix.

## Verification limits

- Focused render checks: 9 passed; TypeScript check passed. Full unit suite: 137 passed across 19 files with a 20-second test allowance.
- Unit suite: initial run 131 passed, one unrelated issuer test timed out at 5 seconds; isolated issuer rerun passed all 12 tests with a 20-second allowance. Complete rerun passed all 137 tests.
- Standard ESLint resolution could not find the existing `eslint-plugin-react-hooks` dependency in the locked pnpm layout; changed-file lint passed when NODE_PATH pointed to the existing eslint-config-next dependency directory. No dependency upgrades were made.
- Production build attempted; blocked in unchanged `next/font` Google loader (`Cannot read properties of null (reading '1')`). No full production-build pass claimed.
- `cargo test --offline` attempted; installed local Rust toolchain is missing `rustc.exe`. Contract behavior is unchanged and contract tests require CI/a working Rust installation.
