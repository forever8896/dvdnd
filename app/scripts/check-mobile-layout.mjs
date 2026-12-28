import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

// Resolve the optional browser package from either this script or its external install.
const loadModule = createRequire(import.meta.url);
const { chromium } = loadModule(process.env.PLAYWRIGHT_MODULE || "playwright-core");
(async () => {
  const phase = process.argv[2] || "after";
  const fixtures = path.resolve(process.argv[3] || "mobile-fixtures");
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE,
  });
  const results = [];
  try {
    for (const name of ["dashboard", "raise", "compliance", "portfolio"])
      for (const width of [375, 414, 1280]) {
        const page = await browser.newPage({
          viewport: { width, height: 900 },
        });
        await page.route("**/*", (r) => r.abort());
        await page.setContent(
          fs.readFileSync(path.join(fixtures, name + ".html"), "utf8"),
        );
        if (process.env.MOBILE_FONT_CSS)
          await page.addStyleTag({
            content: fs.readFileSync(process.env.MOBILE_FONT_CSS, "utf8"),
          });
        else {
          await page.route("https://fonts.googleapis.com/**", (r) =>
            r.continue(),
          );
          await page.route("https://fonts.gstatic.com/**", (r) => r.continue());
          await page.addStyleTag({
            url: "https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;800&family=JetBrains+Mono:wght@400;500&display=swap",
          });
          await page.addStyleTag({
            content:
              ':root{--font-archivo:Archivo;--font-jetbrains:"JetBrains Mono";}',
          });
        }
        await page.evaluate(() => document.fonts.ready);
        const geometry = await page.evaluate(() => ({
          width: innerWidth,
          scroll: Math.max(
            document.documentElement.scrollWidth,
            document.body.scrollWidth,
            document.scrollingElement.scrollWidth,
          ),
          small: [...document.querySelectorAll("a,button,input,select")]
            .filter(
              (e) =>
                e.getClientRects().length &&
                getComputedStyle(e).visibility !== "hidden",
            )
            .map((e) => {
              const r = e.getBoundingClientRect();
              const label = e.type === "checkbox" ? e.closest("label") : null;
              const target = label ? label.getBoundingClientRect() : r;
              return {
                text:
                  e.textContent.trim().slice(0, 65) ||
                  e.getAttribute("aria-label") ||
                  e.id,
                width: target.width,
                height: target.height,
              };
            })
            .filter((r) => r.width < 43.9 || r.height < 43.9),
          tables: [...document.querySelectorAll(".table-wrap")].map((e) => ({
            label: e.getAttribute("aria-label"),
            width: e.clientWidth,
            scroll: e.scrollWidth,
            headers: e.querySelectorAll("th").length,
            tabIndex: e.tabIndex,
          })),
        }));
        const cdp = await page.context().newCDPSession(page);
        const ax = await cdp.send("Accessibility.getFullAXTree");
        geometry.axHeaders = ax.nodes.filter(
          (n) => !n.ignored && n.role?.value === "columnheader",
        ).length;
        if (width < 720)
          await page.screenshot({
            path: path.join(fixtures, `${name}-${width}.png`),
            fullPage: true,
          });
        geometry.keyboardScroll = [];
        if (phase === "after" && width < 720)
          for (const region of await page.locator(".table-wrap").all()) {
            if (await region.evaluate((e) => e.scrollWidth > e.clientWidth)) {
              await region.focus();
              await page.keyboard.press("ArrowRight");
              await page.waitForFunction(
                (e) => e.scrollLeft > 0,
                await region.elementHandle(),
              );
              geometry.keyboardScroll.push(
                await region.evaluate((e) => ({
                  label: e.getAttribute("aria-label"),
                  scrolled: e.scrollLeft > 0,
                })),
              );
              await region.evaluate((e) => (e.scrollLeft = 0));
            }
          }
        results.push({ name, ...geometry });
        await page.close();
      }
    fs.writeFileSync(
      path.join(fixtures, "measurements.json"),
      JSON.stringify(results, null, 2),
    );
    console.log(
      JSON.stringify(
        results.map((r) => ({
          page: r.name,
          width: r.width,
          scroll: r.scroll,
          small: r.small.length,
          headers: r.axHeaders,
        })),
        null,
        2,
      ),
    );
    if (phase === "after")
      for (const r of results) {
        assert.ok(r.scroll <= r.width, `${r.name} page overflow at ${r.width}`);
        if (r.width < 720)
          assert.deepEqual(
            r.small,
            [],
            `${r.name} small targets at ${r.width}`,
          );
        assert.equal(
          r.axHeaders,
          r.tables.reduce((s, t) => s + t.headers, 0),
          `${r.name} semantic headers`,
        );
      }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
