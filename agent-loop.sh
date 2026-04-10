#!/usr/bin/env zsh
# agent-loop.sh
#
# Runs the Aetheros owner-level agent prompt in a continuous loop.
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
  _notify "Aetheros Agent Loop" "Stopped after $ITERATION iterations, $TASKS_COMPLETED_TOTAL tasks done."
  # Kill all child processes in this process group (codex, any subshells)
  trap '' INT TERM
  kill 0 2>/dev/null
  exit 0
}
trap _on_exit INT TERM


# ---------------------------------------------------------------------------
# The prompt (heredoc — safe from all shell quoting issues)
# ---------------------------------------------------------------------------

agent_prompt() {
  cat <<'AGENT_PROMPT'
You are an owner-level implementation agent for the Aetheros repository.

---

## Step 1 — Orient

Read these files in order before touching any code:
1. `AGENTS.md`
2. `docs/MASTER_PLAN.md`
3. `docs/PROGRESS_TRACKER.md`
4. `docs/UI_BACKEND_ARCHITECTURE.md`
5. `docs/QUALITY_SLICE_PLAN.md`

These files are the source of truth for everything: what to build, how to build it, architecture constraints, priority order, and what done looks like. Do not make assumptions — read first.

For any quality slice in `P128` or `P129`, `docs/QUALITY_SLICE_PLAN.md` is mandatory: you must execute `Bug review` first, then `BUG FIX followup`, and use the required reporting structure.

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

If the selected task is in `P128` or `P129`, also restate the slice scope, required `Bug review` + `BUG FIX followup` flow, and the focused validation target from `docs/QUALITY_SLICE_PLAN.md`.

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
echo "║            Aetheros Agent Loop                   ║"
echo "╠══════════════════════════════════════════════════╣"
printf  "║  Repo      : %-36s║\n" "$REPO_DIR"
printf  "║  Max runs  : %-36s║\n" "${MAX_ITERATIONS} (0 = no cap)"
printf  "║  Delay     : %-36s║\n" "${DELAY_BETWEEN_RUNS}s"
printf  "║  Auto-push : %-36s║\n" "$( [[ "$AUTO_PUSH" == "1" ]] && echo "YES" || echo "no")"
echo "╚══════════════════════════════════════════════════╝"
echo ""

_preflight
echo ""
echo "[$(date '+%Y-%m-%d %H:%M:%S')] agent-loop started (max=$MAX_ITERATIONS delay=${DELAY_BETWEEN_RUNS}s auto_push=$AUTO_PUSH)" >> "$LOG_FILE"
_notify "Aetheros Agent Loop" "Loop started. Running until tracker is complete."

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

  # --- Clear raw log at the start of each iteration ---
  : > "$REPO_DIR/agent-loop-raw.log"

  # --- Write prompt to a temp file ---
  PROMPT_FILE="$(mktemp /tmp/aetheros-agent-prompt-XXXXXX)"
  agent_prompt > "$PROMPT_FILE"

  # --- Run Codex in the FOREGROUND ---
  # Kept foreground to avoid stdin detachment, output buffering, and silent hangs.
  # Output is redirected to the log file to keep the terminal clean.
  echo " Codex is working... (tail -f agent-loop-raw.log to watch)"
  _TIMER_START=$(date +%s)
  ( while true; do
      _elapsed_s=$(( $(date +%s) - _TIMER_START ))
      printf "\r   elapsed: %02dh %02dm %02ds" \
        $(( _elapsed_s/3600 )) $(( (_elapsed_s%3600)/60 )) $(( _elapsed_s%60 ))
      sleep 1
    done ) &
  _TIMER_PID=$!

  codex -a never exec \
    --sandbox danger-full-access \
    -C "$REPO_DIR" \
    - < "$PROMPT_FILE" >> "$REPO_DIR/agent-loop-raw.log" 2>&1

  CODEX_EXIT=$?
  kill $_TIMER_PID 2>/dev/null
  wait $_TIMER_PID 2>/dev/null
  printf "\r\033[K"
  echo " Codex finished in $(_elapsed $(( $(date +%s) - _TIMER_START ))) (exit=$CODEX_EXIT)"

  rm -f "$PROMPT_FILE"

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
    _notify "Aetheros Agent Loop" "All tasks complete! $TASKS_COMPLETED_TOTAL tasks done in $(_elapsed $total_elapsed)."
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
      _notify "Aetheros Agent Loop — STUCK" "No progress for $MAX_STUCK_ITERATIONS runs. Stopped on $PENDING_AFTER pending tasks."
      break
    fi
  else
    STUCK_COUNTER=0
  fi

  # --- Safety cap ---
  if [[ $MAX_ITERATIONS -gt 0 && $ITERATION -ge $MAX_ITERATIONS ]]; then
    _log "Reached max iterations ($MAX_ITERATIONS). Stopping."
    _notify "Aetheros Agent Loop" "Max iterations ($MAX_ITERATIONS) reached. $PENDING_AFTER tasks still pending."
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
