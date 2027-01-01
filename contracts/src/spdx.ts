// SPDX licence expressions (MIT, GPL-3.0-or-later, Apache-2.0 WITH LLVM-exception, (MIT OR Apache-2.0) AND CC0-1.0, ...),
// checked against the pinned SPDX list in spdx-data.ts. Rust twin: hz-pack's spdx module, reading data/spdx.json.
// Ids and operators are matched exactly (AND, OR, WITH in capitals); deprecated ids, NONE and NOASSERTION are refused.
import { SPDX_DATA } from "./spdx-data.js";

export type SpdxExpr =
  | { kind: "licence"; id: string; plus: boolean; exception: string | null; ref: boolean }
  | { kind: "and" | "or"; items: SpdxExpr[] };

const LICENSES: Readonly<Record<string, boolean>> = SPDX_DATA.licenses;
const DEPRECATED = new Set<string>(SPDX_DATA.deprecated);
const EXCEPTIONS = new Set<string>(SPDX_DATA.exceptions);
const REF_RE = /^LicenseRef-[A-Za-z0-9.-]+$/;
const TOKEN_RE = /\s*(\(|\)|[A-Za-z0-9.+-]+)/y;

const BY_LOWER = new Map(Object.keys(LICENSES).filter((id) => !DEPRECATED.has(id)).map((id) => [id.toLowerCase(), id] as const));

/**
 * The one licence id a person most likely meant when they wrote a name instead ("MIT License" → MIT, "mit" → MIT,
 * "Apache 2.0" → Apache-2.0, "CC BY 4.0" → CC-BY-4.0), or null. Same rules as the Rust twin's `suggest`.
 */
export function suggestSpdx(raw: string): string | null {
  const text = raw.trim();
  const base = text.replace(/\b(the|license|licence)\b/gi, " ").trim().replace(/\s+/g, " ");
  for (const c of [text, base]) {
    if (!c) continue;
    for (const v of [c, c.replace(/ /g, "-")]) {
      const id = BY_LOWER.get(v.toLowerCase());
      if (id && id !== text) return id;
    }
  }
  return null;
}

/** Parses and checks an expression; returns it, or the reason it is not a valid SPDX expression (with a guess, if any). */
export function parseSpdx(raw: string): { ok: true; expr: SpdxExpr } | { ok: false; error: string } {
  const r = parseExact(raw);
  if (r.ok) return r;
  const guess = suggestSpdx(raw);
  return guess ? { ok: false, error: `${r.error}; did you mean ${guess}?` } : r;
}

function parseExact(raw: string): { ok: true; expr: SpdxExpr } | { ok: false; error: string } {
  const tokens: string[] = [];
  TOKEN_RE.lastIndex = 0;
  const text = raw.trim();
  while (TOKEN_RE.lastIndex < text.length) {
    const at = TOKEN_RE.lastIndex;
    const m = TOKEN_RE.exec(text);
    if (!m || m.index !== at) return { ok: false, error: `unexpected character at ${at + 1}` };
    tokens.push(m[1]!);
  }
  if (tokens.length === 0) return { ok: false, error: "empty licence" };
  let i = 0;
  const fail = (error: string) => { throw new Error(error); };
  const or = (): SpdxExpr => {
    const items = [and()];
    while (tokens[i] === "OR") { i++; items.push(and()); }
    return items.length === 1 ? items[0]! : { kind: "or", items };
  };
  const and = (): SpdxExpr => {
    const items = [atom()];
    while (tokens[i] === "AND") { i++; items.push(atom()); }
    return items.length === 1 ? items[0]! : { kind: "and", items };
  };
  const atom = (): SpdxExpr => {
    const t = tokens[i++];
    if (t === undefined) return fail("the expression ends too early");
    if (t === "(") {
      const e = or();
      if (tokens[i++] !== ")") fail("a bracket is not closed");
      return e;
    }
    if (t === ")" || t === "AND" || t === "OR" || t === "WITH") return fail(`unexpected ${t}`);
    const plus = t.endsWith("+");
    const id = plus ? t.slice(0, -1) : t;
    const ref = REF_RE.test(id);
    if (!ref) {
      if (DEPRECATED.has(id)) fail(`${id} is a deprecated SPDX id; use the -only or -or-later form`);
      if (!Object.hasOwn(LICENSES, id)) fail(`${id} is not an SPDX licence id (ids are case-sensitive)`);
    } else if (plus) fail("a LicenseRef cannot have +");
    let exception: string | null = null;
    if (tokens[i] === "WITH") {
      i++;
      const x = tokens[i++];
      if (x === undefined || !EXCEPTIONS.has(x)) fail(`${x ?? "nothing"} is not an SPDX exception id`);
      exception = x!;
    }
    return { kind: "licence", id, plus, exception, ref };
  };
  try {
    const expr = or();
    if (i !== tokens.length) {
      const t = tokens[i]!;
      return { ok: false, error: ["and", "or", "with"].includes(t.toLowerCase()) ? `write ${t} as ${t.toUpperCase()}` : `unexpected ${t}` };
    }
    return { ok: true, expr };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Whether the licence lets code be used as open source: OSI-approved, where any branch of an OR and every part of an AND must be. */
export function isOsiExpr(e: SpdxExpr): boolean {
  if (e.kind === "licence") return !e.ref && LICENSES[e.id] === true;
  return e.kind === "and" ? e.items.every(isOsiExpr) : e.items.some(isOsiExpr);
}

/** Every licence id in the expression (LicenseRef ids included). */
export function spdxIds(e: SpdxExpr): string[] {
  return e.kind === "licence" ? [e.id] : e.items.flatMap(spdxIds);
}
