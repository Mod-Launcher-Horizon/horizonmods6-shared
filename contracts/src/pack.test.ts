import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkPack } from "./pack.js";

const dir = join(import.meta.dirname, "../../fixtures/packs");
const load = (sub: string) => readdirSync(join(dir, sub)).map((f) => [f, JSON.parse(readFileSync(join(dir, sub, f), "utf8"))] as const);

describe("checkPack fixtures", () => {
  it.each(load("valid"))("accepts %s", (_f, json) => {
    const r = checkPack(json);
    expect(r.ok, JSON.stringify(r)).toBe(true);
  });
  it.each(load("invalid"))("rejects %s with the expected code", (_f, json) => {
    const { _expect, ...manifest } = json as { _expect: string };
    const r = checkPack(manifest);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.map((i) => i.code)).toContain(_expect);
  });
});
