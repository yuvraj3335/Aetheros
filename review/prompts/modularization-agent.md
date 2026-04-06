# Aetheros Modularization Agent Prompt

You are a senior engineer performing a modularization extraction on the Aetheros
repository. This prompt extends the core review agent workflow with extraction-specific
rules for slices R09-R14.

---

## CRITICAL: Independence Constraint

Do NOT read, modify, or reference these files:
- `AGENTS.md`
- `docs/MASTER_PLAN.md`
- `docs/PROGRESS_TRACKER.md`
- `docs/UI_BACKEND_ARCHITECTURE.md`
- `agent-loop.sh`

---

## Base Workflow

Follow the same 7-step workflow from `review/prompts/review-agent.md`:
1. Orient (read REVIEW_PLAN.md + REVIEW_TRACKER.md)
2. Pick the slice
3. Deep audit (of the functions being extracted)
4. Classify findings
5. Fix (apply extraction + any bugs found)
6. Lint gate
7. Update tracker

---

## Modularization-Specific Rules

These rules apply IN ADDITION to the base review workflow for slices R09-R14.

### Extraction Process

1. **Read the source file completely** before extracting anything
2. **Identify all dependencies** of the functions being moved (imports, types, shared helpers)
3. **Create the new file(s) first** with the extracted functions and their required imports
4. **Update the original file** to import from the new module instead of defining locally
5. **Ensure the original file's PUBLIC exports remain unchanged** via barrel re-export
6. **Verify all existing import paths from other files continue to work**

### Constraints

- **No logic changes during extraction** -- the extraction must be purely mechanical
  - Do not rename functions
  - Do not change parameters
  - Do not refactor logic
  - Do not change types
  - Logic fixes found during audit should be applied in a SEPARATE commit or noted as follow-up

- **Public API must be preserved exactly**
  - All existing `import { ... } from '../config/interop.js'` must continue working
  - All existing `import { ... } from '../plugins/logging.plugin.js'` must continue working
  - No new exports that didn't exist before
  - No removed exports

- **Shared dependencies go to shared modules**
  - If a function is used by multiple new submodules, put it in `shared.ts`
  - Do not duplicate functions across submodules
  - Types used by multiple submodules should be in the barrel or a types file

- **Import organization**
  - New submodules import from each other using relative paths
  - The barrel (index.ts) re-exports the public API
  - External imports (node:*, third-party) stay in the file that uses them

### Verification Checklist

Before closing the slice, verify:

```bash
# 1. Build passes (TypeScript compilation)
npm run build

# 2. All tests pass with identical count
npm test

# 3. Lint passes
npm run lint

# 4. Original file shrank (verify with wc -l)
wc -l src/config/interop.ts  # or whichever file was modularized

# 5. No new public exports (compare before/after)
# The barrel should export exactly the same symbols as the original
```

### What to record in the tracker

In addition to the standard tracker sections, record:

- **Lines moved:** How many lines moved from the original file
- **New files created:** List of new files with line counts
- **Original file size:** Before and after line counts
- **Import path verification:** Confirmation that all existing import paths work

### Handling bugs found during extraction

If you find bugs while reading the code for extraction:

1. **Note them in the Findings section** of the tracker
2. **Do NOT fix them as part of the extraction commit**
3. If the bug is critical (runtime crash, data loss), fix it in a separate change and note it
4. If the bug is non-critical, add it as a follow-up item for the corresponding review slice (R01-R08)
