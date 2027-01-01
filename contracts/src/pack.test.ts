import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXTERNAL_URL_RE, checkPack } from "./pack.js";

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

describe("fields nobody knows", () => {
  it("are refused at every depth, as the launcher refuses them", () => {
    const read = (f: string) => JSON.parse(readFileSync(join(dir, "valid", f), "utf8"));
    const objects = (v: unknown, path: string[] = []): string[][] => (v !== null && typeof v === "object" ? [...(Array.isArray(v) ? [] : [path]), ...Object.entries(v).flatMap(([k, x]) => objects(x, [...path, k]))] : []);
    const seen = new Set<string>();
    const tunables = [{ key: "a", label: "A", kind: "toggle", default: true }, { key: "b", label: "B", kind: "number", default: 1, min: 0, max: 2 }, { key: "c", label: "C", kind: "choice", choices: ["x", "y"], default: "x" }];
    for (const f of readdirSync(join(dir, "valid"))) {
      const base = { ...read(f), tunables, credits: read(f).credits.map((c: object) => ({ ...c })) };
      expect(checkPack(base).ok).toBe(true);
      for (const path of objects(base)) {
        const pack = structuredClone(base);
        let at = pack;
        for (const k of path) at = at[k];
        at.extra = 1;
        seen.add(path.filter((k) => !/^\d+$/.test(k)).join("."));
        expect([f, path.join("."), checkPack(pack).ok]).toEqual([f, path.join("."), false]);
      }
    }
    for (const part of ["", "credits", "target", "needs", "place", "entry", "tunables", "launch", "requires", "source", "source.build", "source.build.outputs", "reuses", "features", "externalNeeds"]) expect([...seen]).toContain(part);
  });
});

describe("links to what a mod needs from elsewhere", () => {
  it("takes https links to the listed code hosts and nothing that only looks like them", () => {
    for (const ok of ["https://github.com/letilav0/VISE", "https://gitlab.com/a/b/-/releases", "https://codeberg.org/a/b", "https://git.gtahub.st/a/b", "https://radicle.network/nodes/x/rad%3Az2"]) expect([ok, EXTERNAL_URL_RE.test(ok)]).toEqual([ok, true]);
    for (const no of ["http://github.com/a/b", "https://github.com.evil.example/a", "https://evil.example/?u=https://github.com/a", "https://user@github.com/a", "https://github.com:8443/a", "https://GitHub.com/a", "javascript:alert(1)", "https://gtahub.st/a", "https://git.gtahub.st.evil.example/a", "https://github.com/a b", "https://github.com\\@evil.example/a"]) expect([no, EXTERNAL_URL_RE.test(no)]).toEqual([no, false]);
  });
});

describe("what an outside requirement may say", () => {
  const pack = (need: object) => checkPack({ ...JSON.parse(readFileSync(join(dir, "valid", "v2-external-needs.json"), "utf8")), externalNeeds: [{ name: "VISE", url: "https://github.com/a/b", ...need }] }).ok;
  it("has no path that folds away and no name nobody can see", () => {
    expect(pack({})).toBe(true);
    expect(pack({ url: "https://github.com/a/b/.github/x..y" })).toBe(true);
    for (const url of ["https://github.com/letilav0/VISE/../../evil/VISE", "https://github.com/a/%2e%2E/b", "https://github.com/a/./b", "https://github.com/a/.."]) expect([url, pack({ url })]).toEqual([url, false]);
    for (const name of ["   ", "\u3164", "VI\u061cSE", "VISE\u{e0041}", "---"]) expect([name, pack({ name })]).toEqual([name, false]);
  });
});
