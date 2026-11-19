# Testing rules (planned — Phase 1)

- Vitest + Testing Library for components and the state store; Playwright for the demo flow.
- Test the snapshot/delta reducer, reconnect resync, and control result states (ack, reject, timeout).
- A catalog test fails on any missing ID or EN key and on hard-coded UI text.
- Check the disclaimer is visible at 1280×800 and 1440×900 (NFR-10).
- axe scan must show no critical issues (NFR-22).
- CI runs lint, tests and check-secrets.
