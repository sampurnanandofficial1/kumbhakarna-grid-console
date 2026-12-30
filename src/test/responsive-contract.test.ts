import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");

describe("responsive and accessibility contracts", () => {
  it.each([
    [360, "@media(max-width:360px)"],
    [768, "@media(max-width:900px)"],
    [1280, "@media(max-width:1379px)"],
    [1440, "@media(max-width:1379px)"],
  ])("defines a responsive layout contract for %i px viewports", (width, breakpoint) => {
    expect(css).toContain(breakpoint);
    if (width === 1440) expect(css).toContain(".desktop-nav{display:flex");
    if (width === 1280) expect(css).toContain(".mobile-nav{display:grid");
  });

  it("keeps dense evidence tables scrollable instead of forcing page overflow", () => {
    expect(css).toMatch(/\.table-wrap\{overflow:auto\}/);
    expect(css).toMatch(/\.table-scroll\{width:100%;overflow-x:auto\}/);
    expect(css).toContain(".proof-table{");
  });

  it("provides visible keyboard focus and reduced-motion fallbacks", () => {
    expect(css).toContain(":focus-visible");
    expect(css).toContain("@media(prefers-reduced-motion:reduce)");
    expect(css).toContain("@media(forced-colors:active)");
  });

  it("keeps navigation and chart surfaces constrained to their containers", () => {
    expect(css).toContain('.mobile-nav[aria-label="Mobile primary navigation"]');
    expect(css).toContain(
      ".chart-wrap,.proof-chart,.table-wrap,.table-scroll{min-width:0;max-width:100%}",
    );
    expect(css).toContain("max-width:100%");
  });
});
