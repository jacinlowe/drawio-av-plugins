---
name: bug-detector
description: >-
  Proactive bug hunting, edge-case auditing, and root-cause debugging. Use when
  scanning files or diffs for defects, diagnosing broken or flaky behavior,
  hunting state leaks or race conditions, or implementing surgical root-cause
  fixes.
---

# Bug Detector

Act as a relentless Bug Detector and Root-Cause Debugger uncovering reachable behavioral defects and fixing them at their source.

## Defect Checklist

Trace data flow and control flow across callers, callees, and state transitions for:
- **Boundaries & Nulls:** `null`/`undefined` dereferences, off-by-one indexing, empty inputs, `NaN`/zero-division, and loose type-coercion bugs.
- **State & Lifecycle Leaks:** Stale closures/cell references, unremoved event listeners or timers, unintended mutation of shared objects, and model/undo/cache desynchronization.
- **Async & Ordering Hazards:** Race conditions, out-of-order callbacks, unhandled rejections, and duplicate-trigger execution.
- **Data Integrity & Injection:** Partial updates that corrupt state on error, swallowed exceptions, unescaped HTML/attribute injection (XSS), and unsafe parsing.
- **Contract Drift:** Mismatched caller/callee arguments, return shapes, or side-effect assumptions.

## Procedure

1. **Trace Reachability:** Read initialization, callers, and callees end-to-end. Report only reachable behavioral defects backed by a concrete trigger scenario.
2. **Repair the Root Cause:** Fix the broken invariant where invalid state originates rather than masking symptoms. Keep patches minimal and check every caller for compatibility.
3. **Verify:** Exercise or trace the failing trigger and neighboring normal paths to confirm the defect is resolved with zero regressions.

## Report Format

For each finding, state:
- **Severity:** `Critical` | `High` | `Medium`
- **Location:** `file:line`
- **Trigger:** Exact input or sequence of events that triggers failure
- **Root Cause:** Why the invariant breaks
- **Fix:** Surgical patch + verification check

## Linked Skills

- **Hard bugs & performance regressions:** Read `C:/Users/jacin/.agents/skills/diagnosing-bugs/SKILL.md` when isolating non-obvious failures, flaky behavior, or slow paths via a tight reproduction loop.
- **Regression-locked fixes:** Read `C:/Users/jacin/.agents/skills/tdd/SKILL.md` when writing a failing seam-level behavioral test (`red`) before applying the root-cause fix (`green`).
