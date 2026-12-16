# Repository development instructions

FieldHero is under an active feature freeze from 16 December 2026. Read [docs/feature-freeze.md](docs/feature-freeze.md) before planning or modifying the project.

- Prioritise fixes, security, data integrity, performance, reliability, accessibility, QA, documentation and defined commercial launch requirements.
- Do not implement new FieldHero modules, broaden integrations, change plan entitlements/pricing, or add unrelated functionality. Defer feature requests until the founder explicitly lifts or changes the freeze.
- Preserve tenant isolation, existing records, subscription rules and the private owner testing entitlement. Do not use production customer data or real charges for routine tests.
- Use the pull request template, include verification and rollback evidence, run applicable checks, and avoid direct pushes to main.
- Separate VEYLON corporate-site work from FieldHero; keep such PRs confined to the independent corporate site.
