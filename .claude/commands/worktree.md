---
description: Enter, list or exit a git worktree for parallel work
argument-hint: <name> | list | enter <path> | exit | drop
allowed-tools: EnterWorktree, ExitWorktree, Bash(git worktree list:*), Bash(git status:*), Bash(git branch:*), Bash(git log:*), Bash(npm ci:*), Bash(npm install:*)
---

Manage this session's git worktree. The user asked for:

$ARGUMENTS

Treat `/worktree` as the explicit instruction the worktree tools require — act
without asking first, except where a step below says otherwise.

Read `$ARGUMENTS` and pick ONE branch:

**Empty** — report where the session stands, nothing more. Run
`git worktree list` and `git status -sb`. Say which worktree is current, what
branch it is on, and whether it has uncommitted changes. Then list the other
worktrees with their branches. End with the one-line menu of what to type next.

**`list`** — same report, but skip the branch detail for the current one.

**`exit`, `keep`, `done`, `back`** — `ExitWorktree` with `action: "keep"`. The
worktree and branch stay on disk, ready to return to. Report the directory the
session landed back in.

**`drop`, `remove`, `discard`, `abandon`** — `ExitWorktree` with
`action: "remove"`. **Never pass `discard_changes: true` on the first attempt.**
If the tool refuses and lists uncommitted or unmerged work, show that list to
the user and ask whether to throw it away. Only after they say yes, call again
with `discard_changes: true`. Losing someone's commits is not recoverable.

**`enter <path>`** — `EnterWorktree` with that `path`, to rejoin a worktree that
already exists. Note that `ExitWorktree` will not delete one entered this way;
leaving it uses `keep`.

**Anything else** — treat the words as a name for new parallel work.
`EnterWorktree` with `name:` set to that text in kebab-case, truncated to
something short and readable (`fix the note field CSS` → `note-field-css`).
This branches from `origin/main`, NOT from your current working tree, so
uncommitted changes in the main checkout do not come with you.

After entering a worktree, always tell the user these three things:

1. The new working directory and branch.
2. **`node_modules` is not there.** A worktree is a fresh checkout and
   `node_modules` is gitignored, so `npm ci` has to run before `npm run dev` or
   `npm test`. Offer to run it; do not run it unprompted.
3. **The dev server port will collide** if one is already running in the main
   checkout. Suggest `npm run dev -- --port 5174` for the worktree.

Keep every reply to a few lines. This command is for switching context quickly,
so the output should be scannable, not a report.
