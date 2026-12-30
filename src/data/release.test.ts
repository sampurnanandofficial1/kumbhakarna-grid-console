import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { RELEASE } from "./release";
describe("release marker", () => {
  it("matches public/release.json", () => {
    const published = JSON.parse(
      readFileSync(resolve(process.cwd(), "public/release.json"), "utf8"),
    );
    expect(published).toEqual(RELEASE);
  });
});
