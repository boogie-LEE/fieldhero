# Mobile assistant release parity, 2 January 2027

- Main merge: 935251ad2a14a59a111869c874fdfae2acb74497; main migration 20270102145227; main build 53312846604 and isolated quote rehearsal 53312846568 passed.
- Beta merge: a8559ebd0a853a61cf5cccfae96af5c3c96ddcc9; beta migration 20270102144655; Beta parity 53312335434 and isolated quote rehearsal 53312335433 passed. Hosted Beta deployment dpl_J6Jfa574ruYkrLpGmbDsphQpu35L was READY with the normal Beta alias.
- Shared app/assistant/page.tsx, app/globals.css, components/AssistantBusinessTools.tsx, lib/assistant-labels.ts, lib/assistant-tools.ts, and tests/assistant-responsive.cjs were verified identical by Git blob SHA on the tested heads.
- Keep Beta-specific SQL, quote assertions, and browser entrypoints. This merge only records the Main release ancestry and release evidence. No deployed runtime, environment, database, credentials, or billing changes.
- Main and Beta use the new v2 quote RPC; the old API remains for already-open clients. Hosted verification showed authenticated execution and anon denied, with no production test quote records.
- Physical iPhone testing and a successful authorized live payment remain outstanding. Do not widen fictional-only AI access or change the feature freeze.
