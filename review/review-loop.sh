#!/usr/bin/env zsh
# review-loop.sh
#
# Runs the Aetheros review/bug-bounty/improvement agent in a continuous loop.
# Each iteration launches a fresh `codex exec` context that picks one review
# slice from review/REVIEW_TRACKER.md, audits it, fixes bugs, and updates
# the tracker. Completely independent from agent-loop.sh.
#
# Usage:
#   ./review/review-loop.sh [max_iterations] [delay_seconds]
#
#   max_iterations  — safety cap on iterations (default: 0 = no cap)
#   delay_seconds   — pause between iterations  (default: 10)
#
# Environment variables:
#   AUTO_PUSH=1     — git push to remote after each commit (default: off)
#
# Examples:
#   ./review/review-loop.sh              # run until all slices done, 10s gap
#   ./review/review-loop.sh 5 15         # run max 5 iterations, 15s gap
#   AUTO_PUSH=1 ./review/review-loop.sh  # run + push every commit automatically

set -uo pipefail

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REVIEW_DIR="$REPO_DIR/review"
TRACKER="$REVIEW_DIR/REVIEW_TRACKER.md"

MAX_ITERATIONS="${1:-0}"
DELAY_BETWEEN_RUNS="${2:-10}"
AUTO_PUSH="${AUTO_PUSH:-0}"

LOG_FILE="$REVIEW_DIR/review-loop.log"
RAW_LOG="$REVIEW_DIR/review-loop-raw.log"

ITERATION=0
SLICES_COMPLETED_TOTAL=0
LOOP_START_EPOCH=$(date +%s)

# Stuck detection
LAST_COMMIT_COUNT=-1
STUCK_COUNTER=0
MAX_STUCK_ITERATIONS=3

# Lint baseline
PREV_LINT_ERRORS=0

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_log() { echo " $*"; echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" >> "$LOG_FILE"; }

_notify() {
  local title="$1" msg="$2"
  osascript -e "display notification \"$msg\" with title \"$title\"" 2>/dev/null || true
}

_elapsed() {
  local secs=$1
  printf '%dh %02dm %02ds' $((secs/3600)) $(( (secs%3600)/60 )) $((secs%60))
}

# Determine which prompt to use based on the next slice ID
_select_prompt() {
  local next_slice
  next_slice=$(grep -o 'R[0-9]\+' <<< "$(grep 'Next recommended slice' "$TRACKER" | head -1)" || echo "R01")
  local slice_num=${next_slice#R}
  slice_num=$((10#$slice_num))  # force decimal interpretation

  if [[ $slice_num -ge 9 && $slice_num -le 14 ]] || [[ $slice_num -eq 37 || $slice_num -eq 38 ]]; then
    echo "modularization"
  elif [[ $slice_num -ge 22 && $slice_num -le 28 ]] || [[ $slice_num -eq 39 ]]; then
    echo "ui-review"
  elif [[ $slice_num -ge 32 && $slice_num -le 34 ]] || [[ $slice_num -eq 44 ]]; then
    echo "security-review"
  elif [[ $slice_num -eq 42 || $slice_num -eq 43 ]]; then
    echo "ui-dark-redesign"
  else
    echo "review"
  fi
}

# Build the agent prompt by reading the appropriate prompt file
_build_prompt() {
  local prompt_type="$1"
  local prompt_file="$REVIEW_DIR/prompts/${prompt_type}-agent.md"

  if [[ ! -f "$prompt_file" ]]; then
    _log "ERROR: Prompt file not found: $prompt_file"
    exit 1
  fi

  cat "$prompt_file"
}

# Auto-commit all pending changes with a review-specific message
_auto_commit() {
  local iteration=$1

  cd "$REPO_DIR"

  # Nothing to commit?
  if git diff --quiet && git diff --cached --quiet && [[ -z "$(git ls-files --others --exclude-standard)" ]]; then
    _log "No changes to commit after iteration $iteration."
    return 0
  fi

  # Try to extract which slice was completed from the tracker diff
  local completed_line slice_id commit_msg
  completed_line=$(git diff -- review/REVIEW_TRACKER.md 2>/dev/null \
    | grep "^+| R[0-9]\+.*| done |" | head -1 || true)

  if [[ -n "$completed_line" ]]; then
    slice_id=$(echo "$completed_line" | awk -F'|' '{print $2}' | xargs)
    local slice_area
    slice_area=$(echo "$completed_line" | awk -F'|' '{print $3}' | xargs)
    commit_msg="review[iter ${iteration}]: ${slice_id} -- ${slice_area}"
  else
    commit_msg="review[iter ${iteration}]: progress update"
  fi

  git add -A
  git commit -m "$commit_msg"
  _log "Committed: \"$commit_msg\""

  if [[ "$AUTO_PUSH" == "1" ]]; then
    git push
    _log "Pushed to remote."
  fi
}

# Post-iteration lint check
_lint_check() {
  local lint_output lint_errors
  lint_output=$(cd "$REPO_DIR" && npx eslint src/ tests/ 2>&1 || true)
  lint_errors=$(echo "$lint_output" | grep -c " error " || true)
  lint_errors=${lint_errors:-0}

  _log "Lint check: $lint_errors errors"

  if [[ $lint_errors -gt $PREV_LINT_ERRORS ]]; then
    _log "LINT REGRESSION: errors increased from $PREV_LINT_ERRORS to $lint_errors"
  fi
  PREV_LINT_ERRORS=$lint_errors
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
    echo "  codex auth        : OK"
  else
    echo "  codex auth        : WARN -- may not be logged in"
  fi

  # 3. git repo
  if ! git -C "$REPO_DIR" rev-parse --git-dir &>/dev/null; then
    echo "  FAIL: $REPO_DIR is not a git repo."
    errors=$((errors + 1))
  else
    echo "  git repo          : OK"
  fi

  # 4. REVIEW_TRACKER exists
  if [[ ! -f "$TRACKER" ]]; then
    echo "  FAIL: review/REVIEW_TRACKER.md not found."
    errors=$((errors + 1))
  else
    echo "  REVIEW_TRACKER    : OK"
  fi

  # 5. REVIEW_PLAN exists
  if [[ ! -f "$REVIEW_DIR/REVIEW_PLAN.md" ]]; then
    echo "  FAIL: review/REVIEW_PLAN.md not found."
    errors=$((errors + 1))
  else
    echo "  REVIEW_PLAN       : OK"
  fi

  # 6. Prompts exist
  local prompt_count
  prompt_count=$(ls "$REVIEW_DIR/prompts/"*.md 2>/dev/null | wc -l | xargs)
  if [[ "$prompt_count" -lt 3 ]]; then
    echo "  FAIL: Expected 3 prompt files in review/prompts/, found $prompt_count."
    errors=$((errors + 1))
  else
    echo "  prompts           : OK ($prompt_count files)"
  fi

  # 7. Warn about uncommitted changes
  local dirty
  dirty=$(git -C "$REPO_DIR" status --porcelain 2>/dev/null | wc -l | xargs)
  if [[ "$dirty" -gt 0 ]]; then
    echo "  git status        : WARN -- $dirty uncommitted file(s)"
  else
    echo "  git status        : Clean"
  fi

  # 8. Baseline lint count
  PREV_LINT_ERRORS=$(cd "$REPO_DIR" && npx eslint src/ tests/ 2>&1 | grep -c " error " || true)
  PREV_LINT_ERRORS=${PREV_LINT_ERRORS:-0}
  echo "  lint baseline     : $PREV_LINT_ERRORS errors"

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
  echo "----------------------------------------------------"
  echo " Interrupted after $ITERATION iteration(s)."
  echo " Slices completed  : $SLICES_COMPLETED_TOTAL"
  echo " Total elapsed     : $(_elapsed $elapsed)"
  echo "----------------------------------------------------"
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] Interrupted. Iterations=$ITERATION Slices=$SLICES_COMPLETED_TOTAL Elapsed=$(_elapsed $elapsed)" >> "$LOG_FILE"
  _notify "Aetheros Review Loop" "Stopped after $ITERATION iterations, $SLICES_COMPLETED_TOTAL slices done."
  trap '' INT TERM
  kill 0 2>/dev/null
  exit 0
}
trap _on_exit INT TERM

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

echo ""
echo "========================================================"
echo "           Aetheros Review Loop"
echo "========================================================"
printf  "  Repo      : %s\n" "$REPO_DIR"
printf  "  Max runs  : %s (0 = no cap)\n" "$MAX_ITERATIONS"
printf  "  Delay     : %ss\n" "$DELAY_BETWEEN_RUNS"
printf  "  Auto-push : %s\n" "$( [[ "$AUTO_PUSH" == "1" ]] && echo "YES" || echo "no")"
echo "========================================================"
echo ""

_preflight
echo ""
echo "[$(date '+%Y-%m-%d %H:%M:%S')] review-loop started (max=$MAX_ITERATIONS delay=${DELAY_BETWEEN_RUNS}s auto_push=$AUTO_PUSH)" >> "$LOG_FILE"
_notify "Aetheros Review Loop" "Loop started. Running until all slices reviewed."

# -- Main loop --

while true; do
  ITERATION=$((ITERATION + 1))

  # --- Snapshot state before running Codex ---
  PENDING_BEFORE=0
  if [[ -f "$TRACKER" ]]; then
    PENDING_BEFORE=$(grep -c "| R[0-9]\+.*| pending |" "$TRACKER" || true)
    PENDING_BEFORE=${PENDING_BEFORE:-0}
  fi
  COMMITS_BEFORE=$(git -C "$REPO_DIR" rev-list --count HEAD 2>/dev/null || echo 0)

  ITER_START_EPOCH=$(date +%s)
  START_TS=$(date '+%Y-%m-%d %H:%M:%S')
  echo ""
  echo "----------------------------------------------------"
  echo " Iteration $ITERATION -- $START_TS  ($PENDING_BEFORE slices pending)"
  echo "----------------------------------------------------"
  echo "[$START_TS] Iteration $ITERATION started (pending=$PENDING_BEFORE)" >> "$LOG_FILE"

  # --- Determine prompt type based on next slice ---
  PROMPT_TYPE=$(_select_prompt)
  _log "Selected prompt type: $PROMPT_TYPE"

  # --- Clear raw log ---
  : > "$RAW_LOG"

  # --- Write prompt to temp file ---
  PROMPT_FILE="$(mktemp /tmp/aetheros-review-prompt-XXXXXX)"
  _build_prompt "$PROMPT_TYPE" > "$PROMPT_FILE"

  # --- Run Codex ---
  echo " Codex is working on review slice... (tail -f review/review-loop-raw.log to watch)"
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
    - < "$PROMPT_FILE" >> "$RAW_LOG" 2>&1

  CODEX_EXIT=$?
  kill $_TIMER_PID 2>/dev/null
  wait $_TIMER_PID 2>/dev/null
  printf "\r\033[K"
  echo " Codex finished in $(_elapsed $(( $(date +%s) - _TIMER_START ))) (exit=$CODEX_EXIT)"

  rm -f "$PROMPT_FILE"

  ITER_ELAPSED=$(( $(date +%s) - ITER_START_EPOCH ))

  if [[ $CODEX_EXIT -eq 0 ]]; then
    _log "Iteration $ITERATION done in $(_elapsed $ITER_ELAPSED) (exit=0)"
  else
    _log "WARNING: Iteration $ITERATION exited with code $CODEX_EXIT in $(_elapsed $ITER_ELAPSED)"
  fi

  # --- Auto-commit ---
  _auto_commit "$ITERATION"

  # --- Post-iteration lint check ---
  _lint_check

  # --- Count pending slices after the run ---
  PENDING_AFTER=0
  if [[ -f "$TRACKER" ]]; then
    PENDING_AFTER=$(grep -c "| R[0-9]\+.*| pending |" "$TRACKER" || true)
    PENDING_AFTER=${PENDING_AFTER:-0}
  fi
  SLICES_THIS_RUN=$(( PENDING_BEFORE - PENDING_AFTER ))
  if [[ $SLICES_THIS_RUN -gt 0 ]]; then
    SLICES_COMPLETED_TOTAL=$(( SLICES_COMPLETED_TOTAL + SLICES_THIS_RUN ))
    _log "Slices completed this run: $SLICES_THIS_RUN  (total: $SLICES_COMPLETED_TOTAL)"
  fi

  # --- Auto-stop: all slices done ---
  if [[ "$PENDING_AFTER" -eq 0 ]]; then
    TOTAL_ELAPSED=$(( $(date +%s) - LOOP_START_EPOCH ))
    echo ""
    echo "========================================================"
    echo "   All review slices complete!"
    printf "   Iterations  : %s\n" "$ITERATION"
    printf "   Slices done : %s\n" "$SLICES_COMPLETED_TOTAL"
    printf "   Total time  : %s\n" "$(_elapsed $TOTAL_ELAPSED)"
    echo "========================================================"
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] All done. Iterations=$ITERATION Slices=$SLICES_COMPLETED_TOTAL Elapsed=$(_elapsed $TOTAL_ELAPSED)" >> "$LOG_FILE"
    _notify "Aetheros Review Loop" "All slices complete! $SLICES_COMPLETED_TOTAL slices in $(_elapsed $TOTAL_ELAPSED)."
    break
  fi
  _log "Slices still pending: $PENDING_AFTER"

  # --- Stuck detection ---
  COMMITS_AFTER=$(git -C "$REPO_DIR" rev-list --count HEAD 2>/dev/null || echo 0)
  NEW_COMMITS=$(( COMMITS_AFTER - COMMITS_BEFORE ))
  if [[ $NEW_COMMITS -eq 0 ]]; then
    STUCK_COUNTER=$((STUCK_COUNTER + 1))
    _log "WARNING: No new commits this run. Stuck counter: $STUCK_COUNTER / $MAX_STUCK_ITERATIONS"
    if [[ $STUCK_COUNTER -ge $MAX_STUCK_ITERATIONS ]]; then
      echo ""
      _log "ABORT: No progress for $MAX_STUCK_ITERATIONS consecutive iterations. Stopping to prevent token burn."
      _notify "Aetheros Review Loop -- STUCK" "No progress for $MAX_STUCK_ITERATIONS runs. Stopped."
      break
    fi
  else
    STUCK_COUNTER=0
  fi

  # --- Safety cap ---
  if [[ $MAX_ITERATIONS -gt 0 && $ITERATION -ge $MAX_ITERATIONS ]]; then
    _log "Reached max iterations ($MAX_ITERATIONS). Stopping."
    _notify "Aetheros Review Loop" "Max iterations reached. $PENDING_AFTER slices pending."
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
echo " Loop finished. Iterations: $ITERATION | Slices completed: $SLICES_COMPLETED_TOTAL | Elapsed: $(_elapsed $TOTAL_ELAPSED)"
