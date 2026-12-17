// `.hzpack` manifest (`pack.json`): the HorizonMods package format.
// Rust twin: hz-pack in horizonmods6-app. Both are tested against fixtures/packs.
import semver from "semver";
import licences from "../licences.json" with { type: "json" };
import { z } from "zod";

export const IDENT_RE = /^[a-z0-9][a-z0-9-]{1,38}\/[a-z0-9][a-z0-9-]{1,48}$/;
export const BUILD_RE = /^\d+(\.\d+){1,3}$/;
export const DEST_ROOT = "game:/horizon/";

/** A relative path with no traversal, drive letters or backslashes. */
export function isSafeRelPath(raw: string): boolean {
  const p = raw.endsWith("/") ? raw.slice(0, -1) : raw; // one trailing slash marks a directory
  if (!p || p.startsWith("/") || p.includes("\\") || /^[a-zA-Z]:/.test(p) || p.includes("\0")) return false;
  return p.split("/").every((seg) => seg !== ".." && seg !== "");
}

const relPath = z.string().refine(isSafeRelPath, "must be a safe relative path");

const range = z.string().refine((r) => semver.validRange(r) !== null, "must be a semver range");

export const PackClass = z.enum(["plugin", "asset", "hook", "bundle"]);
export type PackClass = z.infer<typeof PackClass>;

const Credit = z.object({
  who: z.string().min(1).max(80),
  role: z.string().min(1).max(80),
  link: z.url().optional(),
});

const Place = z.object({
  src: relPath,
  // null = ships inside the pack but is never copied into the game
  dest: z
    .string()
    .nullable()
    .refine((d) => d === null || (d.startsWith(DEST_ROOT) && isSafeRelPath(d.slice(DEST_ROOT.length))), `must be null or start with ${DEST_ROOT}`),
});

const Tunable = z.discriminatedUnion("kind", [
  z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{0,31}$/), label: z.string().min(1).max(60), kind: z.literal("toggle"), default: z.boolean() }),
  z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{0,31}$/), label: z.string().min(1).max(60), kind: z.literal("number"), default: z.number(), min: z.number(), max: z.number() }),
  z.object({
    key: z.string().regex(/^[a-z][a-z0-9_]{0,31}$/), label: z.string().min(1).max(60), kind: z.literal("choice"),
    choices: z.array(z.string().min(1)).min(2), default: z.string(),
  }),
]);

/**
 * How a `hook` pack (a mod loader or launcher) starts the game. The app knows no concrete loader: it runs `exe`
 * (a file of the pack that a place rule installs) with `args`, then the game executable as the last argument.
 */
const Launch = z.object({ exe: relPath, args: z.array(z.string().min(1).max(200)).max(16).default([]) }).strict();

/**
 * What a pack is made for, e.g. a shader cache built for one graphics vendor. Absent or an empty list = any. The app warns
 * (it does not refuse) when this computer does not match.
 */
const Requires = z
  .object({
    gpu: z.array(z.enum(["nvidia", "amd"])).max(2).default([]),
    os: z.array(z.enum(["windows", "linux", "macos"])).max(3).default([]),
  })
  .strict();

/** The licences a pack may declare, as SPDX identifiers. One list, read by this validator and by the app's Rust one. */
export const LICENCES: readonly string[] = licences;

export const PackManifest = z
  .object({
    ident: z.string().regex(IDENT_RE),
    title: z.string().min(1).max(60),
    rev: z.string().refine((v) => semver.valid(v) !== null, "must be semver"),
    blurb: z.string().min(1).max(160),
    credits: z.array(Credit).min(1),
    licence: z.string().refine((v) => LICENCES.includes(v), "must be one of the supported licences (SPDX identifiers)"),
    class: PackClass,
    topics: z.array(z.string().regex(/^[a-z0-9-]{2,24}$/)).max(12).default([]),
    target: z.object({ game: z.literal("gta6"), builds: z.array(z.string().regex(BUILD_RE)).min(1) }),
    needs: z.array(z.object({ ident: z.string().regex(IDENT_RE), range })).default([]),
    clashes: z.array(z.string().regex(IDENT_RE)).default([]),
    place: z.array(Place).default([]),
    entry: z.array(z.object({ file: relPath, kind: z.enum(["pulse", "script"]) })).default([]),
    tunables: z.array(Tunable).default([]),
    launch: Launch.optional(),
    requires: Requires.optional(),
  })
  .strict();
export type PackManifest = z.infer<typeof PackManifest>;

export type PackIssue = { code: string; path: string; message: string };
export type PackCheck = { ok: true; manifest: PackManifest } | { ok: false; issues: PackIssue[] };

const FIRST_PARTY = "by horizonmods";

/** Cross-field rules that a plain schema cannot express. */
function semanticIssues(m: PackManifest): PackIssue[] {
  const out: PackIssue[] = [];
  const blurb = m.blurb.toLowerCase();
  const credited = m.credits.some((c) => blurb.includes(c.who.toLowerCase())) || blurb.includes(FIRST_PARTY);
  if (!credited) out.push({ code: "blurb_credit", path: "blurb", message: "blurb must name an author from credits (or say 'By HorizonMods')" });

  if (m.needs.some((n) => n.ident === m.ident)) out.push({ code: "self_need", path: "needs", message: "a pack cannot need itself" });
  if (m.clashes.includes(m.ident)) out.push({ code: "self_clash", path: "clashes", message: "a pack cannot clash with itself" });
  const needed = new Set(m.needs.map((n) => n.ident));
  for (const c of m.clashes) if (needed.has(c)) out.push({ code: "need_clash", path: "clashes", message: `${c} is both needed and a clash` });

  const srcs = m.place.map((p) => p.src);
  if (new Set(srcs).size !== srcs.length) out.push({ code: "dup_src", path: "place", message: "duplicate place.src" });
  for (const [i, e] of m.entry.entries()) {
    const covered = m.place.some((p) => p.dest !== null && (e.file === p.src || e.file.startsWith(p.src.endsWith("/") ? p.src : `${p.src}/`)));
    if (!covered) out.push({ code: "entry_unplaced", path: `entry.${i}.file`, message: `${e.file} is not installed by any place rule` });
  }
  for (const [i, t] of m.tunables.entries()) {
    if (t.kind === "choice" && !t.choices.includes(t.default)) out.push({ code: "bad_default", path: `tunables.${i}.default`, message: "default must be one of choices" });
    if (t.kind === "number" && (t.min > t.max || t.default < t.min || t.default > t.max)) out.push({ code: "bad_default", path: `tunables.${i}.default`, message: "default must lie within min..max" });
  }
  if (new Set(m.tunables.map((t) => t.key)).size !== m.tunables.length) out.push({ code: "dup_tunable", path: "tunables", message: "duplicate tunable key" });
  if (m.requires && (new Set(m.requires.gpu).size !== m.requires.gpu.length || new Set(m.requires.os).size !== m.requires.os.length)) {
    out.push({ code: "requires_dup", path: "requires", message: "gpu and os values must not repeat" });
  }
  if (m.launch) {
    if (m.class !== "hook") out.push({ code: "launch_class", path: "launch", message: "only a hook pack can declare launch" });
    const placed = m.place.some((p) => p.dest !== null && p.src === m.launch!.exe);
    if (!placed) out.push({ code: "launch_unplaced", path: "launch.exe", message: `${m.launch.exe} must be a file listed in place with a game destination` });
  }
  if (m.class === "plugin" && m.entry.length === 0) out.push({ code: "plugin_entry", path: "entry", message: "a plugin pack needs at least one entry" });
  return out;
}

export function checkPack(input: unknown): PackCheck {
  const parsed = PackManifest.safeParse(input);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.map((i) => ({ code: "schema", path: i.path.join("."), message: i.message })) };
  }
  const issues = semanticIssues(parsed.data);
  return issues.length ? { ok: false, issues } : { ok: true, manifest: parsed.data };
}
