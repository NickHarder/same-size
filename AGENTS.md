# Same Size: instructions for coding agents

Read `README.md` first. Before a commit: `npm run typecheck && npm run lint && npm test`, and
`npm run e2e` when anything under `src/` changes.

- Strict TypeScript, Biome, `.ts` suffixes on relative imports. Names say what the thing is; a doc
  comment on every module, class, function and exported constant.
- Test first under `tests/` with vitest, and add a regression test for every bug fixed. Never
  weaken a test to make it pass.
- `src/size.ts`, `src/memory.ts`, `src/notice-view.ts` and `src/popup-view.ts` are pure: no
  `chrome`, no DOM, no network.
- A false alarm is worse than silence. When a size can't be read with confidence, say nothing.
- The shop's page is hostile and late: build DOM with `textContent`, draw only in the closed shadow
  root, and never trust that the page shows the product its address names.
- Nothing leaves the browser: no `fetch`, no remote code, no analytics. A new permission or shop
  needs the owner's say and a line in `docs/store/listing.md`.
- Wording follows the family's brand guide: "your browser", one-line popup instructions, no
  exclamation marks, no "powerful", "seamless" or "simply".
- `tools/promo-stage.ts`, `tools/store-frames.ts` and `tools/promo-music.ts` are the family's
  shared files. Copy them from the brand kit; never edit them here.
- Conventional Commits. Work on a branch and open a pull request; never push to `main`.
