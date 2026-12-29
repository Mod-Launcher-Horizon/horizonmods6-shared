// Wire types shared by the gateway (backend), the site and the desktop app.
import { z } from "zod";
import { PackClass } from "./pack.js";

export const Handle = z.string().regex(/^[a-z0-9_]{3,24}$/);
export const Channel = z.enum(["release", "beta", "alpha"]);
export const VersionStatus = z.enum(["processing", "in_review", "published", "changes_requested", "rejected", "yanked"]);

export const ModSummary = z.object({
  ident: z.string(),
  title: z.string(),
  blurb: z.string(),
  class: PackClass,
  topics: z.array(z.string()),
  owner: Handle,
  latestRev: z.string(),
  builds: z.array(z.string()),
  installs: z.number().int().nonnegative(),
  rating: z.number().min(0).max(5).nullable(),
  nsfw: z.boolean().default(false),
  /** Address of the first approved screenshot, or null when there is none or the mod is for adults. */
  cover: z.string().nullable().default(null),
});
export type ModSummary = z.infer<typeof ModSummary>;

export const ModVersion = z.object({
  rev: z.string(),
  channel: Channel,
  changelog: z.string(),
  builds: z.array(z.string()),
  size: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  publishedAt: z.string(),
  status: VersionStatus,
  /** What this version itself needs (the mod page says it for the newest only): asked about when an older or test version is got. */
  requires: z
    .object({
      needs: z.array(z.object({ ident: z.string(), range: z.string() })),
      externalNeeds: z.array(z.object({ name: z.string(), url: z.string(), version: z.string().optional(), note: z.string().optional() })).optional(),
      closedSource: z.boolean().optional(),
    })
    .optional(),
});
export type ModVersion = z.infer<typeof ModVersion>;

export const ModDetail = ModSummary.extend({
  description: z.string(),
  versions: z.array(ModVersion),
  needs: z.array(z.object({ ident: z.string(), range: z.string() })),
  // From the newest published version's pack.json (schema 2 fields are absent for older packs): shown before installing.
  licence: z.string().optional(),
  permissions: z.array(z.string()).optional(),
  features: z.record(z.string(), z.boolean()).optional(),
  source: z.object({ repo: z.string(), commit: z.string() }).optional(),
  /** What the mod needs from outside HorizonMods: links its creator gave and a moderator opened. */
  externalNeeds: z.array(z.object({ name: z.string(), url: z.string(), version: z.string().optional(), note: z.string().optional() })).optional(),
});
export type ModDetail = z.infer<typeof ModDetail>;

export const Facet = z.object({ value: z.string(), count: z.number().int() });
export const SearchResult = z.object({
  items: z.array(ModSummary),
  total: z.number().int(),
  facets: z.object({ class: z.array(Facet), topic: z.array(Facet) }),
});
export type SearchResult = z.infer<typeof SearchResult>;

export const Discover = z.object({
  sections: z.array(z.object({ id: z.string(), title: z.string(), items: z.array(ModSummary) })),
});
export type Discover = z.infer<typeof Discover>;

export const SearchQuery = z.object({
  q: z.string().max(80).optional(),
  class: PackClass.optional(),
  topic: z.string().optional(),
  build: z.string().optional(),
  sort: z.enum(["trending", "new", "updated", "rating"]).default("trending"),
  page: z.coerce.number().int().min(1).default(1),
});
export type SearchQuery = z.infer<typeof SearchQuery>;

export const DownloadTicket = z.object({ url: z.string(), sha256: z.string(), size: z.number().int(), expiresAt: z.string() });
export type DownloadTicket = z.infer<typeof DownloadTicket>;

export const ApiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
export type ApiError = z.infer<typeof ApiError>;

/** Atlas: signed table of known game builds, what each supports and how to start it. */
export const AtlasBuild = z.object({
  id: z.string(),
  exeVersion: z.string(),
  exeSha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  hooks: z.array(z.string()),
  deploy: z.enum(["hardlink", "copy", "symlink"]).default("hardlink"),
  notes: z.string().default(""),
});
export const Atlas = z.object({
  schema: z.literal(1),
  game: z.literal("horizon"),
  issuedAt: z.string(),
  builds: z.array(AtlasBuild),
});
export type Atlas = z.infer<typeof Atlas>;
export const SignedAtlas = z.object({ atlas: Atlas, keyId: z.string(), signature: z.string() });
export type SignedAtlas = z.infer<typeof SignedAtlas>;
