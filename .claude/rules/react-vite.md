# React + Vite rules

- TypeScript strict. Named exports only, except lazy-loaded pages.
- Function components and hooks; no class components.
- State comes from one WebSocket store (snapshot then deltas); components read it, never open their
  own sockets.
- API types come from generated openapi-typescript output; do not hand-write duplicates.
- UI text through i18n catalogs (ID default, EN toggle); alert text resolves from message keys.
- Styling uses the design tokens in `../platform/docs/DESIGN.md` (light and dark, `tokens.css` synced from platform, imported
  by `main.tsx`).
- Splash: one dotLottie, skippable, static frame under `prefers-reduced-motion`.
- Mock mode is a data source swap, not a code fork: same components, fixture instead of socket.
- Config only through `import.meta.env.VITE_*`; names documented in `.env.example`.
