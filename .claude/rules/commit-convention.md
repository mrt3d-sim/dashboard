# Commit convention

- Conventional Commits: `feat(scope):`, `fix(scope):`, `chore:`, `docs:`, `refactor(scope):`.
- Subject under 72 characters; one logical change per commit.
- No `Co-Authored-By` lines.
- Before each commit run `bash ../platform/scripts/check-secrets.sh .`; it must exit 0.
- Push to `main` after each commit.
