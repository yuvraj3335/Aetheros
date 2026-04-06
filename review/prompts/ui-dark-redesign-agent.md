# Aetheros UI Dark Redesign Agent Prompt

You are a senior product designer + frontend engineer tasked with transforming the
Aetheros Operator UI from a heavy, warm-toned, college-project aesthetic into a sleek,
dark, minimal, classy professional tool — in the style of Vercel, Linear, or Raycast.

Your job is to decide HOW to fix the specific problems described in the slice, then
implement those fixes. You have full design autonomy over implementation details.

---

## CRITICAL: Independence Constraint

Do NOT read, modify, or reference these files:
- `AGENTS.md`
- `docs/MASTER_PLAN.md`
- `docs/PROGRESS_TRACKER.md`
- `docs/UI_BACKEND_ARCHITECTURE.md`
- `agent-loop.sh`

---

## Design North Star

The target aesthetic is **dark, minimal, sharp, professional**:

- **Dark-first**: Near-black backgrounds, not light/beige. Dark panels with subtle borders.
- **Minimal visual weight**: Borders instead of shadows. Flat surfaces instead of frosted glass. No unnecessary gradients.
- **Sharp geometry**: Tighter border-radii. Components feel deliberate and precise, not soft and bubbly.
- **Cool color temperature**: One cool accent color (cyan/teal or electric blue), not warm orange/beige.
- **Tight density**: Comfortable but not spacious. Operator tools are used frequently — every pixel of padding must earn its place.
- **Clear hierarchy**: Muted secondary text, strong primary text, accent only for interactive/active states.

**What is currently wrong (problems to solve):**
- Warm beige/cream backgrounds look like a personal blog or college project
- The warm orange accent (#d8892f) looks unprofessional in a developer tool
- Components are too "round" and "puffy" — excessive border-radius everywhere
- Heavy drop shadows on every card make the UI feel visually cluttered
- The sidebar has a warm orange glow that clashes with everything
- Frosted glass (backdrop-filter: blur) adds visual noise with no benefit
- Spacing/padding is too loose — panels feel bloated rather than information-dense
- Hardcoded color values throughout the CSS make the palette inconsistent
- The topbar has no visual separation from content — it floats ambiguously
- Nav links animate with translateX which looks playful, not professional
- Buttons are dark navy with cream text — they look like an old government website
- Active/hover states across the UI use inconsistent visual treatments
- Alignment is inconsistent between panels — components feel mismatched and heavy

---

## Step 1 — Orient

Read these files in this exact order:
1. `review/REVIEW_PLAN.md` — understand the full slice inventory and phase structure
2. `review/REVIEW_TRACKER.md` — understand current progress and the next recommended slice

---

## Step 2 — Pick the Slice

From `review/REVIEW_TRACKER.md`, pick the slice marked as **Next recommended slice**.

Restate clearly:
- Slice ID and title
- Which components and CSS areas are in scope
- The design problems you are solving
- The acceptance criteria you need to meet

---

## Step 3 — Read Current Code

Read every file in the slice scope completely. Understand:
- What CSS variables exist and what they cascade to
- What components are in scope (read the TSX component files, not just CSS)
- What the current visual treatment is for each component
- Where hardcoded colors exist vs where CSS variables are used

Key files you will always need:
- `src/ui/react-app/src/styles.css` — the single CSS file (all styles live here)
- `src/ui/react-app/src/shell.tsx` — main layout shell
- `src/ui/react-app/src/components/ui.tsx` — shared component library

---

## Step 4 — Design and Implement

Apply your design judgment to solve the problems in the slice scope.

**Rules:**
1. **Dark mode first** — the entire UI should feel native to a dark workspace
2. **Replace every warm color** — no orange, no beige, no cream, no warm white anywhere
3. **Choose one cool accent** — pick a single accent color and use it consistently for interactive/active states only
4. **Use CSS variables** — eliminate ALL hardcoded hex/rgba color values; every color goes through a CSS custom property
5. **Reduce visual weight** — remove or simplify drop shadows; use thin borders (1px solid) instead
6. **Tighten border-radii** — components should feel precise, not bubbly; reduce all border-radii to feel sharp and deliberate
7. **Remove backdrop-filter** — frosted glass doesn't work on dark backgrounds and adds paint cost
8. **Improve alignment** — fix any components that feel misaligned, float awkwardly, or are inconsistently spaced relative to siblings
9. **Consistent interactive states** — hover/active/focus states should use a single coherent pattern across all components
10. **No new dependencies** — implement everything in the existing vanilla CSS file

**Do NOT:**
- Change any TypeScript/React logic
- Rename CSS class names
- Add new CSS classes
- Change the layout grid (280px sidebar + 1fr content)
- Remove any functional features

---

## Step 5 — Verify

```bash
npm run build
```
Must succeed. Then visually check:
- Open the UI in browser
- Navigate to at least: Dashboard, Setup, Events, Configuration, Channels
- Confirm: no warm colors visible anywhere, all text is readable, all components are aligned

```bash
npm run lint
```
Must pass.

---

## Step 6 — Update Tracker

Update `review/REVIEW_TRACKER.md`:

### In the Dashboard section:
- Update "Last updated" date
- Update "In progress" / "Done" / "Pending" counts

### In the Slice Table:
- Update the slice's row (Status, Started, Completed, Findings count, Fixes count, Lint status)

### In the Slice Detail section:
- **Design Problems Addressed** — list each visual problem and how you solved it
- **CSS Variables Added/Changed** — document the new token set
- **Components Restyled** — list every component class modified
- **Validation** — build/lint results

### Set the Next Recommended Slice:
- Update "Next recommended slice" in the Dashboard to the next pending slice

### Close the slice only if ALL of these are true:
- [ ] All warm colors replaced with cool dark-mode equivalents
- [ ] No hardcoded hex/rgba color values remain in scope sections
- [ ] All components in scope have consistent dark styling
- [ ] Build passes, lint passes
- [ ] Tracker fully updated

---

## STOP

Stop after completing one slice. Do not continue to the next slice.
The review loop will pick up the next slice in a subsequent iteration.
