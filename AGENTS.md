# Digital Diary contributor guide

- Use English names for components, files, fields, database columns, and code comments. Keep user-facing text in Russian.
- Keep React Native and Expo Web behavior aligned. Check desktop, tablet, and narrow mobile layouts when changing shared UI.
- Reuse the shared task row, checkbox, date picker, modal, and dialog actions. Pass feature-specific metadata and callbacks into shared UI. Keep database writes, permissions, and task scheduling in the data or planning layers.
- Give repeated controls the same typography, spacing, alignment, colors, and interaction states. Keep touch targets at least 44 by 44 points. Use the existing journal surface and italic headings for Today widgets. Keep dialogs compact and align their actions in a row where they fit.
- Keep task-list types distinct in the data model. Preserve item identity, completion, and task history when moving items between compatible lists. Use the individual account for diary records and the household for shared work.
- Generate each account's daily plan once after all three Start Day fields are set. Keep the main task first and leave removed slots available for manual replacements. Attribute household completions to the account that marked them.
- Use relational Supabase tables and versioned SQL migrations for new persistent data. Preserve existing account data and row-level access rules. Keep credentials and local environment files out of Git.
- Run `npm run check` and `git diff --check` before handing off changes. Compare affected web screens in a browser using test data where feasible.
- Apply production migrations, commit, push, and deploy only when explicitly requested. A request to commit locally does not authorize a push or deployment.
- With every change, update the relevant documentation and docs/voice-commands.md. Keep voice and typed command behavior, prompts, validation, examples, and regression tests in sync with the feature. Document any UI-only limits explicitly.
