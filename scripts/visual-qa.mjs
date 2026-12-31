import { chromium } from "playwright";
import fs from "node:fs/promises";
const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173";
const widths = [360, 768, 1280, 1440];
const routes = [
  "/",
  "/restoration",
  "/scenarios",
  "/flex",
  "/household",
  "/console",
  "/economics",
  "/method",
  "/proof",
];
const states = [
  { route: "/restoration", label: "Run simulation", button: /run simulation/i },
  { route: "/scenarios", label: "Run scenarios", button: /run/i },
  { route: "/flex", label: "Run flex", button: /run/i },
  { route: "/console", label: "Send synthetic request", button: /send synthetic request/i },
  { route: "/proof", label: "Sign and run event", button: /sign.*run.*20|min/i },
  { route: "/proof", label: "Run all", button: /run all/i },
  { route: "/proof", label: "Run proof", button: /run proof/i },
];
const browser = await chromium.launch({ headless: true });
const report = { baseUrl, createdAt: new Date().toISOString(), checks: [], failures: [] };
async function inspect(page, route, width, label, navigate = true) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/open-meteo/i.test(m.text() + " " + (m.location()?.url ?? "")))
      errors.push(m.text());
  });
  await page.setViewportSize({ width, height: 900 });
  await page.route(/api\.open-meteo\.com/, (r) => r.abort());
  const response = navigate ? await page.goto(baseUrl + route, { waitUntil: "networkidle" }) : null;
  const result = {
    route,
    width,
    label,
    status: response?.status() ?? (navigate ? 0 : 200),
    overflow: false,
    smallText: [],
    smallTargets: [],
    chartIssues: [],
    errors,
  };
  await page.waitForTimeout(350);
  result.overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  result.smallText = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((e) => {
        const s = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        return (
          r.width &&
          r.height &&
          s.visibility !== "hidden" &&
          s.display !== "none" &&
          parseFloat(s.fontSize) < 11 &&
          !(parseFloat(s.fontSize) === 0 && e.closest("button[aria-label]")) &&
          e.children.length === 0 &&
          e.textContent.trim()
        );
      })
      .slice(0, 80)
      .map((e) => ({
        text: e.textContent.trim().slice(0, 80),
        font: getComputedStyle(e).fontSize,
      })),
  );
  result.smallTargets = await page.evaluate(() =>
    [...document.querySelectorAll("button,a,input,select,textarea,[role=button]")]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return (
          r.width &&
          r.height &&
          !(e.tagName === "A" && e.closest("p")) &&
          (r.width < 24 || r.height < 24)
        );
      })
      .map((e) => ({
        tag: e.tagName,
        text: e.textContent.trim().slice(0, 50),
        width: e.getBoundingClientRect().width,
        height: e.getBoundingClientRect().height,
      })),
  );
  result.chartIssues = await page.evaluate(() =>
    [...document.querySelectorAll(".chart-wrap,.proof-chart")]
      .filter((w) => {
        const c = w.getBoundingClientRect();
        return [...w.querySelectorAll("svg,canvas")].some((x) => {
          const r = x.getBoundingClientRect();
          return r.left < c.left - 1 || r.right > c.right + 1 || r.bottom > c.bottom + 1;
        });
      })
      .map((w) => String(w.className)),
  );
  result.errors = errors;
  const failed =
    result.status !== 200 ||
    result.overflow ||
    result.smallText.length > 0 ||
    result.smallTargets.length > 0 ||
    result.chartIssues.length > 0 ||
    errors.length > 0;
  report.checks.push(result);
  if (failed) report.failures.push(result);
  await page.screenshot({
    path: `visual-qa-${route.replaceAll("/", "_") || "home"}-${width}.jpg`,
    type: "jpeg",
    quality: 75,
    fullPage: true,
  });
}
try {
  for (const route of routes)
    for (const width of widths) {
      const page = await browser.newPage();
      await inspect(page, route, width, "default");
      await page.close();
    }
  for (const state of states)
    for (const width of [360, 1280]) {
      const page = await browser.newPage();
      await page.setViewportSize({ width, height: 900 });
      await page.route(/api\.open-meteo\.com/, (r) => r.abort());
      await page.goto(baseUrl + state.route, { waitUntil: "networkidle" });
      const button = page.getByRole("button", { name: state.button }).first();
      if (await button.count()) await button.click({ timeout: 3000 });
      else {
        report.failures.push({
          route: state.route,
          width,
          label: state.label,
          error: "Interactive control not found",
        });
        await page.close();
        continue;
      }
      if (state.label === "Run proof") {
        for (let i = 0; i < 7; i++) {
          const counter = page.getByText(/step \d+\/8/i).first();
          const before = await counter.textContent().catch(() => "");
          const next = page.getByRole("button", { name: /next/i }).first();
          if (await next.count()) await next.click().catch(() => {});
          await page
            .waitForFunction(
              (prev) => {
                const e = [...document.querySelectorAll("body *")].find(
                  (x) => x.children.length === 0 && /step \d+\/8/i.test(x.textContent || ""),
                );
                return !!e && e.textContent !== prev;
              },
              before,
              { timeout: 5000 },
            )
            .catch(() => {});
        }
      }
      const ready =
        state.label === "Run proof"
          ? page.locator(".proof-step h3")
          : state.route === "/scenarios"
            ? page.locator(".scenario-results, .chart-wrap, .result-panel").first()
            : page
                .locator(".chart-wrap, .proof-chart, .result-panel, [data-testid*=result]")
                .first();
      await ready
        .waitFor({ state: "visible", timeout: state.route === "/scenarios" ? 30000 : 10000 })
        .catch(() => {});
      await inspect(page, state.route, width, state.label, false);
      if (state.label === "Run proof" && width === 1280) {
        await page.emulateMedia({ media: "print" });
        const pdf = await page.pdf({ format: "A4", printBackground: true });
        await page.emulateMedia({ media: "screen" });
        const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
        const printCheck = {
          route: state.route,
          width,
          label: "Print settlement report",
          status: 200,
          overflow: false,
          smallText: [],
          smallTargets: [],
          chartIssues: [],
          errors: pages > 1 ? [`Settlement report prints ${pages} pages; expected 1`] : [],
        };
        report.checks.push(printCheck);
        if (pages > 1) report.failures.push(printCheck);
      }
      await page.close();
    }
} finally {
  await browser.close();
  await fs.writeFile("visual-qa-report.json", JSON.stringify(report, null, 2));
  await fs.writeFile(
    "visual-qa-report.md",
    `# Visual QA report\n\nBase URL: ${baseUrl}\n\nChecks: ${report.checks.length}\nFailures: ${report.failures.length}\n\n${report.failures.map((x) => `- ${x.route} @ ${x.width} (${x.label}): HTTP ${x.status}; overflow=${x.overflow}; text<11=${x.smallText.length}; targets<24=${x.smallTargets.length}; chart issues=${x.chartIssues.length}; errors=${x.errors.length}`).join("\n")}\n`,
  );
  console.log(`Visual QA: ${report.checks.length} checks, ${report.failures.length} failures`);
  if (report.failures.length) console.log(JSON.stringify(report.failures, null, 2));
  if (report.failures.length) process.exitCode = 1;
}
