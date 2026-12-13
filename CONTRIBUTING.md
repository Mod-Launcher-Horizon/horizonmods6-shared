# Contributing

- Open an issue first for anything bigger than a small fix.
- This is a clean-room project: no code, assets, names or logos from Rockstar Games, Take-Two Interactive or other mod managers, and nothing you cannot license under MIT. The docs under `docs/` are written from scratch; keep them that way.
- English only for everything users see.
- Branch from `main` and open a pull request, never push to `main`. Run `pnpm install && pnpm test && pnpm typecheck` first; CI runs the same.
- A change to the pack manifest needs a valid and an invalid sample in `fixtures/packs/`, because the TypeScript and Rust validators both read them.
- By contributing you agree your work is released under the [MIT licence](LICENSE).
