#!/usr/bin/env zsh
# agent-loop.sh
#
# Runs the PlugCore owner-level agent prompt in a continuous loop.
# Each iteration launches a completely fresh `codex exec` context with
# ZERO human-approval prompts (-a never). The loop stops automatically
# when no "pending" tasks remain in docs/PROGRESS_TRACKER.md.
#
# Usage:
#   ./agent-loop.sh [max_iterations] [delay_seconds]
#
#   max_iterations  — safety cap on iterations (default: 0 = no cap)
#   delay_seconds   — pause between iterations  (default: 5)
#
# Environment variables:
#   AUTO_PUSH=1     — git push to remote after each commit (default: off)
#
# Examples:
#   ./agent-loop.sh              # run until tracker complete, 5s gap
#   ./agent-loop.sh 0 10         # run until complete, 10s gap
#   AUTO_PUSH=1 ./agent-loop.sh  # run + push every commit automatically

set -uo pipefail

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
MAX_ITERATIONS="${1:-0}"
DELAY_BETWEEN_RUNS="${2:-5}"
AUTO_PUSH="${AUTO_PUSH:-0}"

LOG_FILE="$REPO_DIR/agent-loop.log"
RAW_LOG="$REPO_DIR/agent-loop-raw.log"
RAW_LOG_MAX_BYTES=$((100 * 1024 * 1024))   # rotate at 100MB

ITERATION=0
TASKS_COMPLETED_TOTAL=0
LOOP_START_EPOCH=$(date +%s)

# Stuck detection
LAST_COMMIT_COUNT=-1
STUCK_COUNTER=0
MAX_STUCK_ITERATIONS=3

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

# Print a timestamped message to both terminal and the summary log
_log() { echo " $*"; echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" >> "$LOG_FILE"; }

# macOS notification (silent fail on non-mac or when osascript unavailable)
_notify() {
  local title="$1" msg="$2"
  osascript -e "display notification \"$msg\" with title \"$title\"" 2>/dev/null || true
}

# Human-readable elapsed time from seconds
_elapsed() {
  local secs=$1
  printf '%dh %02dm %02ds' $((secs/3600)) $(( (secs%3600)/60 )) $((secs%60))
}

# Rotate the raw log if it has grown past the size limit
_rotate_raw_log() {
  if [[ ! -f "$RAW_LOG" ]]; then return; fi
  local size
  size=$(stat -f%z "$RAW_LOG" 2>/dev/null || stat -c%s "$RAW_LOG" 2>/dev/null || echo 0)
  if [[ $size -gt $RAW_LOG_MAX_BYTES ]]; then
    local backup="${RAW_LOG}.$(date '+%Y%m%d-%H%M%S').bak"
    mv "$RAW_LOG" "$backup"
    _log "Raw log rotated → $(basename "$backup")"
  fi
}

# Auto-commit all pending changes with a meaningful message
_auto_commit() {
  local iteration=$1

  cd "$REPO_DIR"

  # Nothing to commit?
  if git diff --quiet && git diff --cached --quiet && [[ -z "$(git ls-files --others --exclude-standard)" ]]; then
    _log "No changes to commit after iteration $iteration."
    return 0
  fi

  # Try to extract which task was just marked done from the tracker diff
  local completed_line task_id task_name commit_msg
  completed_line=$(git diff -- docs/PROGRESS_TRACKER.md 2>/dev/null \
    | grep "^-|.*| *pending *|" | head -1 || true)

  if [[ -n "$completed_line" ]]; then
    task_id=$(echo "$completed_line"   | awk -F'|' '{print $2}' | xargs)
    task_name=$(echo "$completed_line" | awk -F'|' '{print $3}' | xargs)
    commit_msg="agent[iter ${iteration}]: ${task_id} — ${task_name}"
  else
    commit_msg="agent[iter ${iteration}]: progress update"
  fi

  git add -A
  git commit -m "$commit_msg"
  _log "Committed: \"$commit_msg\""

  if [[ "$AUTO_PUSH" == "1" ]]; then
    git push
    _log "Pushed to remote."
  fi
}

# ---------------------------------------------------------------------------
# Pre-flight checks
# ---------------------------------------------------------------------------

_preflight() {
  local errors=0

  echo " Pre-flight checks..."

  # 1. codex installed
  if ! command -v codex &>/dev/null; then
    echo " FAIL: 'codex' not found in PATH."
    errors=$((errors + 1))
  else
    echo "  codex binary      : OK ($(command -v codex))"
  fi

  # 2. codex logged in
  local login_status
  login_status=$(codex login status 2>&1 || true)
  if echo "$login_status" | grep -qi "logged in\|authenticated"; then
    echo "  codex auth        : OK ($login_status)"
  else
    echo "  codex auth        : WARN — may not be logged in ($login_status)"
  fi

  # 3. git repo
  if ! git -C "$REPO_DIR" rev-parse --git-dir &>/dev/null; then
    echo "  FAIL: $REPO_DIR is not a git repo."
    errors=$((errors + 1))
  else
    echo "  git repo          : OK"
  fi

  # 4. PROGRESS_TRACKER exists
  if [[ ! -f "$REPO_DIR/docs/PROGRESS_TRACKER.md" ]]; then
    echo "  FAIL: docs/PROGRESS_TRACKER.md not found."
    errors=$((errors + 1))
  else
    echo "  PROGRESS_TRACKER  : OK"
  fi

  # 5. Warn about uncommitted pre-existing changes (don't block, just warn)
  local dirty
  dirty=$(git -C "$REPO_DIR" status --porcelain 2>/dev/null | wc -l | xargs)
  if [[ "$dirty" -gt 0 ]]; then
    echo "  git status        : WARN — $dirty uncommitted file(s) already present (will be included in first commit)"
  else
    echo "  git status        : Clean"
  fi

  if [[ $errors -gt 0 ]]; then
    echo ""
    echo " Pre-flight FAILED with $errors error(s). Fix them before running."
    exit 1
  fi

  echo " Pre-flight passed."
}

# ---------------------------------------------------------------------------
# Signal handling
# ---------------------------------------------------------------------------

_on_exit() {
  local elapsed=$(( $(date +%s) - LOOP_START_EPOCH ))
  echo ""
  echo "────────────────────────────────────────────────"
  echo " Interrupted after $ITERATION iteration(s)."
  echo " Tasks completed   : $TASKS_COMPLETED_TOTAL"
  echo " Total elapsed     : $(_elapsed $elapsed)"
  echo "────────────────────────────────────────────────"
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] Interrupted. Iterations=$ITERATION Tasks=$TASKS_COMPLETED_TOTAL Elapsed=$(_elapsed $elapsed)" >> "$LOG_FILE"
  _notify "PlugCore Agent Loop" "Stopped after $ITERATION iterations, $TASKS_COMPLETED_TOTAL tasks done."
  exit 0
}
trap _on_exit INT TERM

# ---------------------------------------------------------------------------
# The prompt (heredoc — safe from all shell quoting issues)
# ---------------------------------------------------------------------------

agent_prompt() {
  cat <<'AGENT_PROMPT'
You are an owner-level implementation agent for the PlugCore repository.

---

## Step 1 — Orient

Read these files in order before touching any code:
1. `AGENTS.md`
2. `docs/MASTER_PLAN.md`
3. `docs/PROGRESS_TRACKER.md`
4. `docs/UI_BACKEND_ARCHITECTURE.md`

These files are the source of truth for everything: what to build, how to build it, architecture constraints, priority order, and what done looks like. Do not make assumptions — read first.

---

## Step 2 — Understand the codebase

Before writing a single line of code:

- Trace the full execution path of every system your task touches (request in → plugin → delivery → admin → UI)
- Read every file you will modify or that depends on what you modify
- Find all existing patterns, utilities, and abstractions you can reuse — do not reinvent what already exists
- Identify every place a change in one file will ripple to another (types, tests, schema, config, docs)
- Mentally dry-run the happy path, the error path, and the edge cases before coding
- If anything is unclear, read more source code — do not guess

---

## Step 3 — Pick the task

From `docs/PROGRESS_TRACKER.md`, pick the highest-priority unblocked pending task following the priority order in `AGENTS.md`.

If the user names a task ID, do that task instead.

Restate: task ID, title, all dependencies confirmed done, acceptance criteria verbatim, validation steps.

---

## Step 4 — Plan before coding

Write out your implementation plan:
- Every file you will create or modify and why
- How your changes integrate with existing code (no orphaned logic)
- What tests you will write and what they prove
- What could go wrong and how you handle it

Do not start coding until the plan is complete.

---

## Step 5 — Implement

- Follow every architecture rule, constraint, and pattern defined in the docs you read in Step 1
- Write code that matches the style, patterns, and conventions already in the codebase
- Every new behavior must have a test — unit where logic is isolated, integration where behavior crosses layers
- Handle errors explicitly — no silent failures, no swallowed exceptions
- Validate inputs at system boundaries — do not trust external data
- Keep functions focused — if a function is doing two things, it should be two functions
- No gold-plating — implement exactly what the acceptance criteria say, nothing more

---

## Step 6 — Validate

Run every validation step listed in `docs/MASTER_PLAN.md` for this task: lint, build, tests.

Do not mark the task done until everything passes. If something fails, fix it — do not skip or work around it.

---

## Step 7 — Update all docs

After validation passes, update all of the following:

**`docs/PROGRESS_TRACKER.md`:**
- Task row: status → `done`, fill in Started, Completed, Files Changed, Validation, Notes
- Status Dashboard: increment Done count, update Total row
- Header block: Current Phase, Current Task, Overall Status
- Completed Work Log: one new entry

**`docs/MASTER_PLAN.md`:**
- Add a `<!-- Changed [date]: description -->` comment if anything in the plan changed

**`docs/UI_BACKEND_ARCHITECTURE.md`:**
- Update if any architecture decision changed or a phase status changed

---

## Output format

1. What you read and what you learned (codebase map for this task)
2. Chosen task — ID, dependencies confirmed, acceptance criteria
3. Execution path dry-run — what happens end to end
4. Implementation plan — files, approach, test strategy
5. Code and tests
6. Validation output
7. Exact doc updates written
8. Next task — ID and title
AGENT_PROMPT
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

echo ""
echo "╔══════════════════════════════════════════════════╗"
echo "║            PlugCore Agent Loop                   ║"
echo "╠══════════════════════════════════════════════════╣"
printf  "║  Repo      : %-36s║\n" "$REPO_DIR"
printf  "║  Max runs  : %-36s║\n" "${MAX_ITERATIONS} (0 = no cap)"
printf  "║  Delay     : %-36s║\n" "${DELAY_BETWEEN_RUNS}s"
printf  "║  Auto-push : %-36s║\n" "$( [[ "$AUTO_PUSH" == "1" ]] && echo "YES" || echo "no")"
printf  "║  Raw log   : %-36s║\n" "agent-loop-raw.log"
echo "╚══════════════════════════════════════════════════╝"
echo ""

_preflight
echo ""
echo "[$(date '+%Y-%m-%d %H:%M:%S')] agent-loop started (max=$MAX_ITERATIONS delay=${DELAY_BETWEEN_RUNS}s auto_push=$AUTO_PUSH)" >> "$LOG_FILE"
_notify "PlugCore Agent Loop" "Loop started. Running until tracker is complete."

# ── Main loop ──────────────────────────────────────────────────────────────

while true; do
  ITERATION=$((ITERATION + 1))

  # --- Snapshot state before running Codex ---
  PENDING_BEFORE=0
  if [[ -f "$REPO_DIR/docs/PROGRESS_TRACKER.md" ]]; then
    PENDING_BEFORE=$(grep -ic "| *pending *|" "$REPO_DIR/docs/PROGRESS_TRACKER.md" || true)
    PENDING_BEFORE=${PENDING_BEFORE:-0}
  fi
  COMMITS_BEFORE=$(git -C "$REPO_DIR" rev-list --count HEAD 2>/dev/null || echo 0)

  ITER_START_EPOCH=$(date +%s)
  START_TS=$(date '+%Y-%m-%d %H:%M:%S')
  echo ""
  echo "────────────────────────────────────────────────"
  echo " Iteration $ITERATION — $START_TS  ($PENDING_BEFORE tasks pending)"
  echo "────────────────────────────────────────────────"
  echo "[$START_TS] Iteration $ITERATION started (pending=$PENDING_BEFORE)" >> "$LOG_FILE"

  # --- Rotate raw log if too large ---
  _rotate_raw_log

  # --- Clear the raw log for this iteration ---
  > "$RAW_LOG"

  # --- Run Codex ---
  # -a never              → never pause for human approval
  # --sandbox workspace-write → full repo write access, no external network
  # Note: -a must come BEFORE the 'exec' subcommand (global flag, not exec flag)
  agent_prompt | codex -a never exec \
    --sandbox workspace-write \
    -C "$REPO_DIR" \
    - >> "$RAW_LOG" 2>&1 &

  CODEX_PID=$!

  # Live status display while Codex works.
  # Every 0.1s: spin + elapsed time.
  # Every 1s: grab the last meaningful line from the raw log so you can
  # see what Codex is actually doing (thinking, writing a file, running tests…)
  spin='-\|/'
  i=0
  TICK=0
  LAST_STATUS="starting..."
  TERM_COLS=$(tput cols 2>/dev/null || echo 100)

  while kill -0 $CODEX_PID 2>/dev/null; do
    i=$(( (i+1) % 4 ))
    TICK=$(( TICK + 1 ))
    ITER_NOW=$(( $(date +%s) - ITER_START_EPOCH ))

    # Refresh the "what is Codex doing" line once per second
    if (( TICK % 10 == 0 )) && [[ -f "$RAW_LOG" ]]; then
      LAST_STATUS=$(
        tail -20 "$RAW_LOG" 2>/dev/null \
          | sed 's/\x1b\[[0-9;]*[mGKHFJA-Z]//g' \
          | tr -d '\r' \
          | grep -v '^[[:space:]]*$' \
          | tail -1 \
          | xargs \
          | cut -c1-$(( TERM_COLS - 40 ))
      )
      LAST_STATUS="${LAST_STATUS:-working...}"
    fi

    # Build the status line:
    #  [/] Iter 3 | 0h 02m 14s | Writing src/plugins/logging/masking.ts
    printf "\r  \033[1m[%c]\033[0m  Iter %-3d │ ⏱  %s │ %s" \
      "${spin:$i:1}" \
      "$ITERATION" \
      "$(_elapsed $ITER_NOW)" \
      "$LAST_STATUS"

    sleep 0.1
  done
  wait $CODEX_PID
  CODEX_EXIT=$?
  printf "\r\033[K"   # wipe the spinner line clean

  ITER_ELAPSED=$(( $(date +%s) - ITER_START_EPOCH ))
  END_TS=$(date '+%Y-%m-%d %H:%M:%S')

  if [[ $CODEX_EXIT -eq 0 ]]; then
    _log "Iteration $ITERATION done in $(_elapsed $ITER_ELAPSED) (exit=0)"
  else
    _log "WARNING: Iteration $ITERATION exited with code $CODEX_EXIT in $(_elapsed $ITER_ELAPSED)"
  fi

  # --- Auto-commit any changes Codex made ---
  _auto_commit "$ITERATION"

  # --- Count pending tasks after the run ---
  PENDING_AFTER=0
  if [[ -f "$REPO_DIR/docs/PROGRESS_TRACKER.md" ]]; then
    PENDING_AFTER=$(grep -ic "| *pending *|" "$REPO_DIR/docs/PROGRESS_TRACKER.md" || true)
    PENDING_AFTER=${PENDING_AFTER:-0}
  fi
  TASKS_THIS_RUN=$(( PENDING_BEFORE - PENDING_AFTER ))
  if [[ $TASKS_THIS_RUN -gt 0 ]]; then
    TASKS_COMPLETED_TOTAL=$(( TASKS_COMPLETED_TOTAL + TASKS_THIS_RUN ))
    _log "Tasks completed this run: $TASKS_THIS_RUN  (total: $TASKS_COMPLETED_TOTAL)"
  fi

  # --- Auto-stop: all tasks done ---
  if [[ "$PENDING_AFTER" -eq 0 ]]; then
    local total_elapsed=$(( $(date +%s) - LOOP_START_EPOCH ))
    echo ""
    echo "╔══════════════════════════════════════════════════╗"
    echo "║   All tasks complete — PROGRESS_TRACKER done!   ║"
    printf "║   Iterations  : %-33s║\n" "$ITERATION"
    printf "║   Tasks done  : %-33s║\n" "$TASKS_COMPLETED_TOTAL"
    printf "║   Total time  : %-33s║\n" "$(_elapsed $total_elapsed)"
    echo "╚══════════════════════════════════════════════════╝"
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] All done. Iterations=$ITERATION Tasks=$TASKS_COMPLETED_TOTAL Elapsed=$(_elapsed $total_elapsed)" >> "$LOG_FILE"
    _notify "PlugCore Agent Loop" "All tasks complete! $TASKS_COMPLETED_TOTAL tasks done in $(_elapsed $total_elapsed)."
    break
  fi
  _log "Tasks still pending: $PENDING_AFTER"

  # --- Stuck detection (based on new git commits, more reliable than pending count) ---
  COMMITS_AFTER=$(git -C "$REPO_DIR" rev-list --count HEAD 2>/dev/null || echo 0)
  NEW_COMMITS=$(( COMMITS_AFTER - COMMITS_BEFORE ))
  if [[ $NEW_COMMITS -eq 0 ]]; then
    STUCK_COUNTER=$((STUCK_COUNTER + 1))
    _log "WARNING: No new commits this run. Stuck counter: $STUCK_COUNTER / $MAX_STUCK_ITERATIONS"
    if [[ $STUCK_COUNTER -ge $MAX_STUCK_ITERATIONS ]]; then
      echo ""
      _log "ABORT: No progress for $MAX_STUCK_ITERATIONS consecutive iterations. Stopping to prevent token burn."
      _notify "PlugCore Agent Loop — STUCK" "No progress for $MAX_STUCK_ITERATIONS runs. Stopped on $PENDING_AFTER pending tasks."
      break
    fi
  else
    STUCK_COUNTER=0
  fi

  # --- Safety cap ---
  if [[ $MAX_ITERATIONS -gt 0 && $ITERATION -ge $MAX_ITERATIONS ]]; then
    _log "Reached max iterations ($MAX_ITERATIONS). Stopping."
    _notify "PlugCore Agent Loop" "Max iterations ($MAX_ITERATIONS) reached. $PENDING_AFTER tasks still pending."
    break
  fi

  # --- Delay before next run ---
  if [[ $DELAY_BETWEEN_RUNS -gt 0 ]]; then
    echo ""
    echo " Next run in ${DELAY_BETWEEN_RUNS}s... (Ctrl+C to stop)"
    sleep "$DELAY_BETWEEN_RUNS"
  fi
done

# --- Final summary ---
TOTAL_ELAPSED=$(( $(date +%s) - LOOP_START_EPOCH ))
echo ""
echo " Loop finished. Iterations: $ITERATION | Tasks completed: $TASKS_COMPLETED_TOTAL | Elapsed: $(_elapsed $TOTAL_ELAPSED)"
