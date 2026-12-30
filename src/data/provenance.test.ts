import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

it("reserves the measured category for its type and provenance legend only", () => {
  const reserved = ["MEA", "SURED"].join("");
  const violations: string[] = [];
  function scan(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) scan(path);
      else if (/\.(tsx?|json|md)$/.test(entry.name) && !entry.name.includes(".test.")) {
        let text = readFileSync(path, "utf8");
        if (path === "src/data/reference.ts")
          text = text.replace(/export type Provenance[\s\S]*?;/, "");
        if (path === "src/components/kumbha/ui.tsx")
          text = text.replace(/export function ProvenanceLegend\(\)[\s\S]*$/, "");
        if (text.includes(reserved)) violations.push(path);
      }
    }
  }
  scan("src");
  scan("docs");
  scan("scripts");
  for (const path of ["AGENTS.md", "README.md"]) {
    const text = readFileSync(path, "utf8").replace(/## Provenance legend[\s\S]*?(?=\n## |$)/, "");
    if (text.includes(reserved)) violations.push(path);
  }
  expect(violations).toEqual([]);
});
