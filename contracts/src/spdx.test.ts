import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkPack } from "./pack.js";
import { isOsiExpr, parseSpdx, spdxIds, suggestSpdx } from "./spdx.js";
import { SPDX_DATA } from "./spdx-data.js";

describe("SPDX expressions", () => {
  it.each(["MIT", "GPL-3.0-or-later", "Apache-2.0 WITH LLVM-exception", "(MIT OR Apache-2.0) AND CC0-1.0", "LicenseRef-Mine", "GPL-2.0-only+", "MIT OR (BSD-3-Clause AND Zlib)"])("accepts %s", (e) => {
    expect(parseSpdx(e).ok).toBe(true);
  });
  it.each([
    ["", "empty"], ["MIT License", "unexpected License"], ["mit", "case-sensitive"], ["GPL-3.0", "deprecated"], ["MIT OR", "too early"], ["(MIT", "not closed"],
    ["MIT and Apache-2.0", "write and as AND"], ["MIT WITH Nope", "exception"], ["NOASSERTION", "not an SPDX"], ["MIT)", "unexpected"], ["MIT/Apache", "unexpected character"],
  ])("refuses %j", (e, why) => {
    const r = parseSpdx(e);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(why);
  });
  it.each([
    ["MIT License", "MIT"], ["mit", "MIT"], ["Apache 2.0", "Apache-2.0"], ["Apache License 2.0", "Apache-2.0"], ["CC BY 4.0", "CC-BY-4.0"], ["the MIT licence", "MIT"],
  ])("suggests the id for %j", (e, id) => {
    expect(suggestSpdx(e)).toBe(id);
    const r = parseSpdx(e);
    if (!r.ok) expect(r.error).toContain(`did you mean ${id}?`);
  });
  it("suggests nothing it cannot tell", () => {
    expect(suggestSpdx("MIT")).toBeNull();
    expect(suggestSpdx("my own terms")).toBeNull();
    expect(suggestSpdx("GPL-3.0")).toBeNull(); // deprecated: the error already names the -only and -or-later forms
  });
  it("tells open-source licences apart, by every part of an AND and any branch of an OR", () => {
    const osi = (e: string) => { const r = parseSpdx(e); if (!r.ok) throw new Error(r.error); return isOsiExpr(r.expr); };
    expect(osi("MIT")).toBe(true);
    expect(osi("GPL-3.0-only")).toBe(true);
    expect(osi("CC-BY-4.0")).toBe(false);
    expect(osi("LicenseRef-Mine")).toBe(false);
    expect(osi("CC-BY-4.0 OR MIT")).toBe(true);
    expect(osi("CC-BY-4.0 AND MIT")).toBe(false);
    expect(osi("Apache-2.0 WITH LLVM-exception")).toBe(true);
    const r = parseSpdx("(MIT OR Apache-2.0) AND CC0-1.0");
    expect(r.ok && spdxIds(r.expr)).toEqual(["MIT", "Apache-2.0", "CC0-1.0"]);
  });
  it("uses the same list as data/spdx.json, which the Rust twin reads", () => {
    const json = JSON.parse(readFileSync(join(import.meta.dirname, "../data/spdx.json"), "utf8"));
    expect(json).toEqual(JSON.parse(JSON.stringify(SPDX_DATA)));
  });
});

describe("schema 2 review notes", () => {
  it("passes a pack with review-only issues and hands them over", () => {
    const m = JSON.parse(readFileSync(join(import.meta.dirname, "../../fixtures/packs/valid/v2-plugin.json"), "utf8"));
    m.features.network = true;
    m.reuses.push({ name: "Engine", url: "https://example.org/e", author: "Nova Ridge", licence: "CC-BY-NC-4.0", modified: false });
    const r = checkPack(m);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    if (r.ok) expect(r.review.map((i) => i.code).sort()).toEqual(["network_declared", "reuse_nc"]);
  });
  it("keeps schema 1 packs as they were, and the blurb check loose for them", () => {
    const m = JSON.parse(readFileSync(join(import.meta.dirname, "../../fixtures/packs/valid/plugin-basic.json"), "utf8"));
    const r = checkPack({ ...m, blurb: "Annual lighting pack.", credits: [{ who: "Ann", role: "author" }] });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.review).toEqual([]);
  });
});
