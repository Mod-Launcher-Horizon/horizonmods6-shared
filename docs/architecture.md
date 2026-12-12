# Architecture

Three repositories (`hm6-mod` is reserved for first-party mods and is empty on purpose):

```
horizonmods6-shared   contracts (zod), pack validator, tokens, docs      (submodule `shared/`)
horizonmods6-backend  gateway + depot + intake (Cloudflare Workers), site (React)
horizonmods6-app      Rust core crates hz-*, Tauri 2 shell, React UI
```

## Package format
`.hzpack` = ZIP with `pack.json` at the root. The manifest schema and its semantic rules live in
`contracts/src/pack.ts` (TypeScript) and `hz-pack` (Rust); both must pass `fixtures/packs`.

## Trust boundaries (never skip)
- Every path from a pack is checked by `isSafeRelPath` / `SafePath` before touching disk (no `..`, drives, backslashes).
- Downloads are verified by size and SHA-256 before extraction.
- Atlas is verified by ed25519 signature before use.
- Deploy writes the Ledger BEFORE mutating the game folder, so an interrupted run can be rolled back.

## Data flow
Creator (Workshop) -> gateway upload -> intake validates (`checkPack`) -> R2 + D1 -> depot serves signed tickets
-> app downloads, verifies, stages, applies (Ledger) -> Launch.
