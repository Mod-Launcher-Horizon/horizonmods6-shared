// `.hzpack` manifest (`pack.json`): the HorizonMods package format.
// Rust twin: hz-pack in horizonmods6-app. Both are tested against fixtures/packs.
import semver from "semver";
import { z } from "zod";
import { parseSpdx, spdxIds, type SpdxExpr } from "./spdx.js";

export const IDENT_RE = /^[a-z0-9][a-z0-9-]{1,38}\/[a-z0-9][a-z0-9-]{1,48}$/;
export const BUILD_RE = /^\d+(\.\d+){1,3}$/;
export const DEST_ROOT = "game:/horizon/";

/** A relative path with no traversal, drive letters or backslashes, made only of names Windows can store. */
export function isSafeRelPath(raw: string): boolean {
  const p = raw.endsWith("/") ? raw.slice(0, -1) : raw; // one trailing slash marks a directory
  if (!p || p.startsWith("/") || p.includes("\\") || /^[a-zA-Z]:/.test(p) || p.includes("\0")) return false;
  return p.split("/").every((seg) => seg !== ".." && seg !== "" && isWindowsName(seg));
}

/**
 * A name Windows can store: no trailing dot or space, none of <>:"|?* or control characters, and not a
 * device name (con, prn, aux, nul, com1-9, lpt1-9, with or without an extension). The launcher's SafePath
 * (hz-apply) refuses anything else, so a pack breaking this could be published but never installed.
 * "." alone stays allowed as before; ".." is refused by the caller.
 */
export function isWindowsName(seg: string): boolean {
  if (seg === ".") return true;
  return !/[. ]$|[\p{Cc}<>:"|?*]/u.test(seg) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(seg);
}

const relPath = z.string().refine(isSafeRelPath, "must be a safe relative path");

const range = z.string().refine((r) => semver.validRange(r) !== null, "must be a semver range");

export const PackClass = z.enum(["plugin", "asset", "hook", "bundle"]);
export type PackClass = z.infer<typeof PackClass>;

const Credit = z.object({
  who: z.string().min(1).max(80),
  role: z.string().min(1).max(80),
  link: z.url().optional(),
}).strict();

const Place = z.object({
  src: relPath,
  // null = ships inside the pack but is never copied into the game
  dest: z
    .string()
    .nullable()
    .refine((d) => d === null || (d.startsWith(DEST_ROOT) && isSafeRelPath(d.slice(DEST_ROOT.length))), `must be null or start with ${DEST_ROOT}`),
}).strict();

const Tunable = z.discriminatedUnion("kind", [
  z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{0,31}$/), label: z.string().min(1).max(60), kind: z.literal("toggle"), default: z.boolean() }).strict(),
  z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{0,31}$/), label: z.string().min(1).max(60), kind: z.literal("number"), default: z.number(), min: z.number(), max: z.number() }).strict(),
  z.object({
    key: z.string().regex(/^[a-z][a-z0-9_]{0,31}$/), label: z.string().min(1).max(60), kind: z.literal("choice"),
    choices: z.array(z.string().min(1)).min(2), default: z.string(),
  }).strict(),
]);

/**
 * How a `hook` pack (a mod loader or launcher) starts the game. The app knows no concrete loader: it runs `exe`
 * (a file of the pack that a place rule installs) with `args`, then the game executable as the last argument.
 */
const Launch = z.object({ exe: relPath, args: z.array(z.string().min(1).max(200)).max(16).default([]) }).strict();

/**
 * What a pack is made for, e.g. a shader cache built for one graphics vendor. Absent or an empty list = any. The app warns
 * (it does not refuse) when this computer does not match. `ports` names the game ports the pack works with, by their short
 * lower-case name (larp, pengvin, ...); a person running another port gets the warning. The names are not a fixed list, so a
 * new port needs no change here.
 */
const Requires = z
  .object({
    gpu: z.array(z.enum(["nvidia", "amd"])).max(2).default([]),
    os: z.array(z.enum(["windows", "linux", "macos"])).max(3).default([]),
    ports: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]{1,29}$/)).max(8).default([]),
  })
  .strict();

// ---- schema 2 (pack-manifest-v2): source, licensing and behaviour. Every field is optional and allowed only with schema: 2. ----

export const COMMIT_RE = /^[0-9a-f]{40}$/;
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const SOURCE_HOSTS = new Set(["github.com", "gitlab.com", "codeberg.org"]);

/** Where something a mod needs from outside HorizonMods may be fetched. Few on purpose: a link here is what a player will download. */
export const EXTERNAL_HOSTS = ["github.com", "gitlab.com", "codeberg.org", "app.radicle.xyz", "radicle.network", "git.gtahub.st"] as const;
/** https on one of EXTERNAL_HOSTS, written out: no other scheme, sign-in name, port or look-alike host. */
export const EXTERNAL_URL_RE = /^https:\/\/(github\.com|gitlab\.com|codeberg\.org|app\.radicle\.xyz|radicle\.network|git\.gtahub\.st)\/[A-Za-z0-9._~%!$&'()*+,;=:@\/?#-]+$/;
/** A "." or ".." path segment, also written as %2e: the browser folds it away, so the link would open another place than it reads. */
export const DOT_SEGMENT_RE = /\/(\.|%2e){1,2}(?=[\/?#]|$)/i;
/** One line of plain text: no control characters and nothing that turns, hides or takes no room. */
const PLAIN_RE = /^[^\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u200b-\u200f\u2028-\u202e\u2060-\u2069\u3164\ufeff\uffa0\u{e0000}-\u{e007f}]+$/u;
const plain = (max: number) => z.string().min(1).max(max).regex(PLAIN_RE, "must be one line of plain text").refine((s) => /[\p{L}\p{N}]/u.test(s), "needs a letter or a digit");

/** Something the mod needs that HorizonMods does not offer, e.g. a script extender. The player fetches it; nobody here checked it. */
const ExternalNeed = z
  .object({ name: plain(60), url: z.string().max(200).regex(EXTERNAL_URL_RE, "must be an https link to GitHub, GitLab, Codeberg, Radicle or git.gtahub.st").refine((u) => !DOT_SEGMENT_RE.test(u), "must not have . or .. in its path"), version: plain(30).optional(), note: plain(200).optional() })
  .strict();
export type ExternalNeed = z.infer<typeof ExternalNeed>;

/** How the shipped binaries were built from `source.commit`, so reviewers and players can check them against the source. */
const Build = z
  .object({
    toolchain: z.string().min(1).max(120),
    command: z.string().min(1).max(500),
    reproducible: z.boolean(),
    attestation: z.enum(["github", "slsa"]).optional(),
    workflow: relPath.optional(),
    outputs: z.array(z.object({ file: relPath, sha256 }).strict()).min(1).max(200),
  })
  .strict();

/** Where the source of a code-bearing pack lives: a public repository on a supported host, at a full commit. */
const Source = z
  .object({
    repo: z.union([
      z.string().refine((u) => {
        try {
          const url = new URL(u);
          return url.protocol === "https:" && SOURCE_HOSTS.has(url.hostname) && url.pathname.split("/").filter(Boolean).length >= 2 && !url.search && !url.hash;
        } catch {
          return false;
        }
      }, "must be an https address on github.com, gitlab.com or codeberg.org"),
      z.string().regex(/^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/),
    ]),
    commit: z.string().regex(COMMIT_RE, "must be a full 40-character commit sha, not a branch"),
    tag: z.string().min(1).max(100).optional(),
    path: relPath.optional(),
    build: Build.optional(),
  })
  .strict();

/** Work by someone else that the pack includes or is based on. */
const Reuse = z
  .object({
    name: z.string().min(1).max(80),
    ident: z.string().regex(IDENT_RE).optional(),
    url: z.url(),
    author: z.string().min(1).max(80),
    licence: z.string().min(1).max(120),
    files: z.array(relPath).max(500).optional(),
    modified: z.boolean().optional(),
    permission: z.url().optional(),
  })
  .strict();

export const Permission = z.enum(["hook", "memory.read", "memory.write", "frame", "menu"]);

/** What the pack does, shown to players (informational). `network` is always reviewed with care. */
const Features = z
  .object({
    menu: z.boolean().optional(),
    spawns: z.boolean().optional(),
    playerState: z.boolean().optional(),
    economy: z.boolean().optional(),
    network: z.boolean().optional(),
  })
  .strict();

/** A field nobody knows is refused at every depth, as the launcher does: a pack with one could be published but never installed. */
export const PackManifest = z
  .object({
    schema: z.literal(2).optional(),
    ident: z.string().regex(IDENT_RE),
    title: z.string().min(1).max(60),
    rev: z.string().refine((v) => semver.valid(v) !== null, "must be semver"),
    blurb: z.string().min(1).max(160),
    credits: z.array(Credit).min(1),
    licence: z.string().min(1).max(60),
    class: PackClass,
    topics: z.array(z.string().regex(/^[a-z0-9-]{2,24}$/)).max(12).default([]),
    target: z.object({ game: z.literal("horizon"), builds: z.array(z.string().regex(BUILD_RE)).min(1) }).strict(),
    needs: z.array(z.object({ ident: z.string().regex(IDENT_RE), range }).strict()).default([]),
    clashes: z.array(z.string().regex(IDENT_RE)).default([]),
    place: z.array(Place).default([]),
    entry: z.array(z.object({ file: relPath, kind: z.enum(["pulse", "script", "asi"]) }).strict()).default([]),
    tunables: z.array(Tunable).default([]),
    launch: Launch.optional(),
    requires: Requires.optional(),
    source: Source.optional(),
    licenceFile: relPath.optional(),
    reuses: z.array(Reuse).max(100).optional(),
    permissions: z.array(Permission).max(5).optional(),
    features: Features.optional(),
    provides: z.array(z.enum(["pulse-1", "asi-loader"])).max(2).optional(),
    externalNeeds: z.array(ExternalNeed).max(8).optional(),
  })
  .strict();
export type PackManifest = z.infer<typeof PackManifest>;

/** `severity`: "review" issues do not fail the check; they are kept and shown to moderators. Absent means "error". */
export type PackIssue = { code: string; path: string; message: string; severity?: "error" | "review" };
export type PackCheck = { ok: true; manifest: PackManifest; review: PackIssue[] } | { ok: false; issues: PackIssue[] };

const FIRST_PARTY = "by horizonmods";

/** Cross-field rules that a plain schema cannot express. */
function semanticIssues(m: PackManifest): PackIssue[] {
  const out: PackIssue[] = [];
  const blurb = m.blurb.toLowerCase();
  // Schema 2 matches whole words ("Ann" does not match "Annual"); schema 1 keeps its substring match so existing packs stay valid.
  const has = (name: string) => (m.schema === 2 ? mentions(m.blurb, name) : blurb.includes(name.toLowerCase()));
  const credited = m.credits.some((c) => has(c.who)) || has(FIRST_PARTY);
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
  if (m.requires && (new Set(m.requires.gpu).size !== m.requires.gpu.length || new Set(m.requires.os).size !== m.requires.os.length || new Set(m.requires.ports).size !== m.requires.ports.length)) {
    out.push({ code: "requires_dup", path: "requires", message: "gpu, os and ports values must not repeat" });
  }
  if (m.launch) {
    if (m.class !== "hook") out.push({ code: "launch_class", path: "launch", message: "only a hook pack can declare launch" });
    const placed = m.place.some((p) => p.dest !== null && p.src === m.launch!.exe);
    if (!placed) out.push({ code: "launch_unplaced", path: "launch.exe", message: `${m.launch.exe} must be a file listed in place with a game destination` });
  }
  if (m.class === "plugin" && m.entry.length === 0) out.push({ code: "plugin_entry", path: "entry", message: "a plugin pack needs at least one entry" });
  return out;
}

const V2_FIELDS = ["source", "licenceFile", "reuses", "permissions", "features", "provides", "externalNeeds"] as const;

/**
 * Which pack licences may include a copyleft work (the work's licence → allowed pack licences). Small and explicit on
 * purpose: a pair that is not here is flagged for review (copyleft_unknown), never guessed.
 */
const COPYLEFT_OK: Record<string, string[]> = {
  "GPL-2.0-only": ["GPL-2.0-only"],
  "GPL-2.0-or-later": ["GPL-2.0-only", "GPL-2.0-or-later", "GPL-3.0-only", "GPL-3.0-or-later", "AGPL-3.0-only", "AGPL-3.0-or-later"],
  "GPL-3.0-only": ["GPL-3.0-only", "AGPL-3.0-only"],
  "GPL-3.0-or-later": ["GPL-3.0-only", "GPL-3.0-or-later", "AGPL-3.0-only", "AGPL-3.0-or-later"],
  "AGPL-3.0-only": ["AGPL-3.0-only"],
  "AGPL-3.0-or-later": ["AGPL-3.0-only", "AGPL-3.0-or-later"],
  "CC-BY-SA-3.0": ["CC-BY-SA-3.0", "CC-BY-SA-4.0"],
  "CC-BY-SA-4.0": ["CC-BY-SA-4.0", "GPL-3.0-only", "GPL-3.0-or-later"],
};
const isCopyleft = (id: string) => /^(A?GPL|LGPL|CC-BY-SA|CC-BY-NC-SA)-/.test(id);

/** A whole word or phrase of the blurb, not part of a longer word ("Ann" does not match "Annual"). */
function mentions(text: string, name: string): boolean {
  const esc = name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}($|[^\\p{L}\\p{N}])`, "u").test(text.toLowerCase());
}

/** The schema 2 rules (pack-manifest-v2 §2 and §2.4). */
function v2Issues(m: PackManifest): PackIssue[] {
  const out: PackIssue[] = [];
  const err = (code: string, path: string, message: string) => out.push({ code, path, message });
  const review = (code: string, path: string, message: string) => out.push({ code, path, message, severity: "review" });

  // Licence: a valid SPDX expression, which may be the creator's own (LicenseRef-) for code too: publishing the source is a choice.
  const lic = parseSpdx(m.licence);
  let licExpr: SpdxExpr | null = null;
  if (!lic.ok) err("licence_spdx", "licence", `not a valid SPDX licence expression: ${lic.error}`);
  else licExpr = lic.expr;
  const code = m.entry.length > 0 || m.class === "plugin" || m.class === "hook" || m.launch !== undefined;
  if (licExpr && spdxIds(licExpr).some((id) => id.startsWith("LicenseRef-")) && !m.licenceFile) err("licence_file", "licenceFile", "a LicenseRef licence needs licenceFile, the file in the pack with its text");

  // Source and build: a pack that names its source says how the binaries were built. Without a source it is closed source.
  const build = m.source?.build;
  if (code && !m.source) review("closed_source", "source", "the code has no public source: nobody can read what it does, so test it with extra care");
  if (m.entry.length > 0 && m.source && !build) err("pulse_build", "source.build", "a pack with entries needs source.build: how the binaries were built");
  if (build && !build.reproducible && !build.attestation) err("pulse_provenance", "source.build", "a build that is not reproducible needs an attestation");
  if (build?.attestation && !build.workflow) err("attest_workflow", "source.build.workflow", "an attested build names the workflow that built it");
  const outputs = new Set((build?.outputs ?? []).map((o) => o.file));
  const entryFiles = new Set(m.entry.map((e) => e.file));
  if (build) {
    for (const [i, e] of m.entry.entries()) if (!outputs.has(e.file)) err("pulse_unlisted", `entry.${i}.file`, `${e.file} must be listed in source.build.outputs`);
    for (const [i, o] of build.outputs.entries()) {
      if (!entryFiles.has(o.file) && o.file !== m.launch?.exe) err("output_unknown", `source.build.outputs.${i}.file`, `${o.file} is not an entry or the launch program`);
    }
  }
  if (m.launch && m.source && !outputs.has(m.launch.exe)) err("launch_unlisted", "launch.exe", `${m.launch.exe} must be listed in source.build.outputs`);

  // Entries: native code only, and the kind matches the file.
  for (const [i, e] of m.entry.entries()) {
    const ext = e.file.toLowerCase().slice(e.file.lastIndexOf(".") + 1);
    if (e.kind === "script") err("entry_script", `entry.${i}.kind`, "scripts are not supported; entries are native DLLs (pulse) or ASI plugins (asi)");
    else if ((e.kind === "pulse" && ext !== "dll" && ext !== "so") || (e.kind === "asi" && ext !== "asi")) err("entry_ext", `entry.${i}.file`, e.kind === "pulse" ? "a pulse entry must be a .dll file (.so for a Linux port such as PengVIn)" : "an asi entry must be a .asi file");
  }

  // Hooks.
  if (m.provides && m.provides.length > 0 && m.class !== "hook") err("provides_hook_only", "provides", "only a hook pack can provide a loader contract");
  if (m.class === "hook" && !m.launch && !(m.provides && m.provides.length > 0)) err("provides_hook_only", "launch", "a hook pack must declare launch, provides, or both");

  if (m.externalNeeds?.length) review("external_needs", "externalNeeds", "open every link: players are sent there, so it must be what its name says");

  // Behaviour: what the code does is declared, and the menu switch matches the permission.
  const perms = m.permissions ?? [];
  if (m.entry.some((e) => e.kind === "pulse") && perms.length === 0) err("perm_missing", "permissions", "a pulse plugin must declare the permissions it uses");
  if ((m.features?.menu ?? false) !== perms.includes("menu")) err("menu_perm", "features.menu", "features.menu and the menu permission must agree");
  if (m.features?.network) review("network_declared", "features.network", "the pack opens its own network connections: the release notes must say what it connects to and why");

  // Reused work: credited, licensed, and compatible.
  const credited = new Set(m.credits.map((c) => c.who));
  const packIds = licExpr?.kind === "licence" ? [licExpr.id] : null; // only a single pack licence is compared
  for (const [i, r] of (m.reuses ?? []).entries()) {
    const at = `reuses.${i}`;
    if (!credited.has(r.author)) err("reuse_uncredited", `${at}.author`, `${r.author} must also be named in credits`);
    const rl = parseSpdx(r.licence);
    if (!rl.ok) { err("licence_spdx", `${at}.licence`, `not a valid SPDX licence expression: ${rl.error}`); continue; }
    const ids = spdxIds(rl.expr);
    if (ids.some((id) => id.startsWith("LicenseRef-")) && !r.permission) err("reuse_no_grant", `${at}.permission`, "a reuse under a custom licence needs permission, a link to the author's permission");
    if (ids.some((id) => id.includes("-ND-") || id.endsWith("-ND")) && (r.modified ?? true) && !r.permission) err("reuse_nd", `${at}.modified`, "a no-derivatives work cannot be modified without the author's permission");
    if (ids.some((id) => id.includes("-NC-") || id.endsWith("-NC"))) review("reuse_nc", `${at}.licence`, "a non-commercial licence: check the pack is not sold or monetised");
    for (const id of ids.filter(isCopyleft)) {
      const allowed = COPYLEFT_OK[id];
      if (!allowed || !packIds) review("copyleft_unknown", `${at}.licence`, `check that ${id} allows the pack's licence ${m.licence}`);
      else if (!packIds.every((p) => allowed.includes(p))) err("copyleft_conflict", `${at}.licence`, `${id} work can only be included in a pack under ${allowed.join(", ")}`);
    }
  }
  return out;
}

export function checkPack(input: unknown): PackCheck {
  const parsed = PackManifest.safeParse(input);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.map((i) => ({ code: "schema", path: i.path.join("."), message: i.message })) };
  }
  const m = parsed.data;
  const issues = semanticIssues(m);
  if (m.schema === 2) {
    issues.push(...v2Issues(m));
  } else {
    for (const f of V2_FIELDS) if (m[f] !== undefined) issues.push({ code: "needs_schema_2", path: f, message: `${f} needs "schema": 2` });
    for (const [i, e] of m.entry.entries()) if (e.kind === "asi") issues.push({ code: "needs_schema_2", path: `entry.${i}.kind`, message: `asi entries need "schema": 2` });
  }
  const errors = issues.filter((i) => i.severity !== "review");
  return errors.length ? { ok: false, issues } : { ok: true, manifest: m, review: issues.filter((i) => i.severity === "review") };
}
