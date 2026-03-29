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
# Examples:
#   ./agent-loop.sh            # run until tracker is complete (5s gap)
#   ./agent-loop.sh 3          # run at most 3 iterations
#   ./agent-loop.sh 0 0        # run until complete, no delay

set -uo pipefail

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
MAX_ITERATIONS="${1:-0}"
DELAY_BETWEEN_RUNS="${2:-5}"
LOG_FILE="$REPO_DIR/agent-loop.log"
ITERATION=0

# Safety checks
LAST_PENDING_COUNT=-1
STUCK_COUNTER=0
MAX_STUCK_ITERATIONS=3

# ---------------------------------------------------------------------------
# Signal handling
# ---------------------------------------------------------------------------

_on_exit() {
  echo ""
  echo "[agent-loop] Interrupted after $ITERATION iteration(s). Exiting."
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] Loop interrupted after $ITERATION iteration(s)" >> "$LOG_FILE"
  exit 0
}
trap _on_exit INT TERM

# ---------------------------------------------------------------------------
# The prompt (heredoc — safe from shell quoting issues)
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
# Main loop
# ---------------------------------------------------------------------------

echo ""
echo "=================================================="
echo " PlugCore Agent Loop"
echo " Repo    : $REPO_DIR"
echo " Max runs: ${MAX_ITERATIONS:-infinite} (0 = infinite)"
echo " Delay   : ${DELAY_BETWEEN_RUNS}s between runs"
echo " Log     : $LOG_FILE"
echo " Stop    : Ctrl+C"
echo "=================================================="
echo ""
echo "[$(date '+%Y-%m-%d %H:%M:%S')] agent-loop started (max=$MAX_ITERATIONS, delay=${DELAY_BETWEEN_RUNS}s)" >> "$LOG_FILE"

while true; do
  ITERATION=$((ITERATION + 1))

  START_TS=$(date '+%Y-%m-%d %H:%M:%S')
  echo ""
  echo "────────────────────────────────────────────────"
  echo " Iteration $ITERATION — $START_TS"
  echo "────────────────────────────────────────────────"
  echo "[$START_TS] Iteration $ITERATION started" >> "$LOG_FILE"

  # Run codex in a fresh non-interactive session.
  # Prompt is piped via stdin ("-") to avoid shell quoting issues.
  #
  # Note: The -a (approval) flag must go BEFORE the 'exec' subcommand.
  #
  # -a never              → NEVER pause for human approval (fully unattended)
  # --sandbox workspace-write → can write anywhere inside the repo, no network
  #
  # We pipe stdout and stderr to a log file so it doesn't flood your terminal,
  # but we still show a clean progress spinner.
  agent_prompt | codex -a never exec \
    --sandbox workspace-write \
    -C "$REPO_DIR" \
    - >> "$REPO_DIR/agent-loop-raw.log" 2>&1 &
  
  CODEX_PID=$!
  
  # Simple spinner while codex runs in the background
  spin='-\|/'
  i=0
  while kill -0 $CODEX_PID 2>/dev/null; do
    i=$(( (i+1) %4 ))
    printf "\r [%c] Codex is working... (tail -f agent-loop-raw.log to watch)" "${spin:$i:1}"
    sleep 0.1
  done
  
  # Get the exit code
  wait $CODEX_PID
  CODEX_EXIT=$?
  
  # Clear the spinner line
  printf "\r\033[K"

  END_TS=$(date '+%Y-%m-%d %H:%M:%S')

  if [[ $CODEX_EXIT -eq 0 ]]; then
    echo " Iteration $ITERATION finished successfully at $END_TS"
  else
    echo " WARNING: Iteration $ITERATION exited with code $CODEX_EXIT at $END_TS"
  fi
  echo "[$END_TS] Iteration $ITERATION finished (exit=$CODEX_EXIT)" >> "$LOG_FILE"

  # Auto-stop: check if all tasks in the progress tracker are done.
  # Looks for any table row that still says "| pending |" (case-insensitive).
  if [[ -f "$REPO_DIR/docs/PROGRESS_TRACKER.md" ]]; then
    PENDING_COUNT=$(grep -ic "| *pending *|" "$REPO_DIR/docs/PROGRESS_TRACKER.md" || true)
    PENDING_COUNT=${PENDING_COUNT:-0}
  else
    PENDING_COUNT=0
  fi

  if [[ "$PENDING_COUNT" -eq 0 ]]; then
    echo ""
    echo "╔══════════════════════════════════════════════╗"
    echo "║  All tasks complete — PROGRESS_TRACKER done  ║"
    echo "╚══════════════════════════════════════════════╝"
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] All tasks complete. Loop exiting." >> "$LOG_FILE"
    break
  fi
  echo " Tasks still pending: $PENDING_COUNT — continuing..."

  # Stuck detection: prevent infinite token burn if agent fails to make progress
  if [[ "$PENDING_COUNT" -eq "$LAST_PENDING_COUNT" ]]; then
    STUCK_COUNTER=$((STUCK_COUNTER + 1))
    echo " WARNING: No progress made. Stuck counter: $STUCK_COUNTER / $MAX_STUCK_ITERATIONS"
    if [[ $STUCK_COUNTER -ge $MAX_STUCK_ITERATIONS ]]; then
      echo ""
      echo "[agent-loop] Agent has made no progress for $MAX_STUCK_ITERATIONS iterations. Exiting to prevent infinite loop."
      echo "[$(date '+%Y-%m-%d %H:%M:%S')] Aborted: Stuck on $PENDING_COUNT pending tasks." >> "$LOG_FILE"
      break
    fi
  else
    STUCK_COUNTER=0
    LAST_PENDING_COUNT=$PENDING_COUNT
  fi

  # Safety cap: stop if max_iterations reached (0 = no cap)
  if [[ $MAX_ITERATIONS -gt 0 && $ITERATION -ge $MAX_ITERATIONS ]]; then
    echo ""
    echo "[agent-loop] Reached max iterations ($MAX_ITERATIONS). Exiting."
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] Max iterations reached ($ITERATION). Stopping." >> "$LOG_FILE"
    break
  fi

  if [[ $DELAY_BETWEEN_RUNS -gt 0 ]]; then
    echo ""
    echo "[agent-loop] Waiting ${DELAY_BETWEEN_RUNS}s before next iteration... (Ctrl+C to stop)"
    sleep "$DELAY_BETWEEN_RUNS"
  fi
done

echo ""
echo "[agent-loop] Done. Total iterations: $ITERATION"
