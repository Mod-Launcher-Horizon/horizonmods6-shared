# horizonmods6-shared

MIT licensed, see [LICENSE](LICENSE).

Packages and documentation shared by the HorizonMods desktop app and platform. Mounted as the
`shared/` submodule of `horizonmods6-app` and `horizonmods6-backend`.

| Folder | Package | What it is |
| --- | --- | --- |
| `contracts/` | `@horizon/contracts` | zod schemas: `.hzpack` manifest + validator (`checkPack`), API wire types, Atlas |
| `ui/` | `@horizon/ui` | design tokens ("Tidewater") |
| `fixtures/packs/` | – | valid/invalid `pack.json` samples used by both the TS and Rust validators |
| `docs/` | – | feature spec (clean-room), architecture, design |

Unofficial community project, not affiliated with or endorsed by Rockstar Games or Take-Two Interactive.

```sh
pnpm install && pnpm test && pnpm typecheck
```
Package manager: pnpm 12.25.1.
