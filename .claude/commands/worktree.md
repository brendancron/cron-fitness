---
description: Enter, list or exit a git worktree for parallel work
argument-hint: <what you are working on> | list | exit | drop
allowed-tools: EnterWorktree, ExitWorktree, Bash(git worktree list:*), Bash(git status:*), Bash(git branch:*), Bash(git log:*), Bash(npm ci:*), Bash(npm install:*)
---

Put this session in or out of a git worktree. The user asked for:

$ARGUMENTS

Treat `/worktree` as the explicit instruction the worktree tools require — act
without asking first, except where a step below says otherwise.

## Work out what they meant

**Reserved words count only when they are the WHOLE argument.** `exit` means
exit; `exit survey redesign` is a topic called `exit-survey-redesign`.

- Empty → **report** (below).
- Exactly `list` → **report**.
- Exactly `exit`, `keep`, `done` or `back` → **leave, keeping it**.
- Exactly `drop`, `remove`, `discard` or `abandon` → **leave, deleting it**.
- Anything else → **go work on it** (below).

## Go work on it

Strip any leading verb the user threw in — `enter`, `start`, `new`, `create`,
`open`, `go`, `switch`, `work on`, `on`. What remains is the subject. Do not
treat `enter` as meaning a path; `/worktree enter site profiles` is a request
to work on site profiles.

Now resolve the subject against `git worktree list --porcelain`:

1. **It is a path** (contains `/` or `\`, or names a directory that exists) →
   `EnterWorktree` with `path`.
2. **It matches an existing worktree** — compare the kebab-cased subject against
   each worktree's directory name and branch name, ignoring a `worktree-`
   prefix; accept a clear partial match → `EnterWorktree` with that `path`.
   Say you are resuming it, not starting it.
3. **Otherwise it is new work** → `EnterWorktree` with `name` set to the subject
   in kebab-case, trimmed to something short (`site profiles` →
   `site-profiles`, `fix the note field CSS` → `note-field-css`).

So the same phrase starts the work the first time and resumes it afterwards.

**If the session is already in a worktree** and the subject resolves to new work,
`ExitWorktree` with `action: "keep"` first, then create the new one. Keeping is
non-destructive, so do it without asking — but say that you parked the old one
and name it, so they know it is still there.

## Leave, keeping it

`ExitWorktree` with `action: "keep"`. Report the directory the session landed
back in. Note that a worktree entered by path can only be left this way.

## Leave, deleting it

`ExitWorktree` with `action: "remove"`. **Never pass `discard_changes: true` on
the first attempt.** If the tool refuses and lists uncommitted or unmerged work,
show that list and ask whether to throw it away. Only after they say yes, call
again with `discard_changes: true`. Losing commits is not recoverable.

## Report

Run `git worktree list` and `git status -sb`. Say which worktree is current and
its branch, whether it has uncommitted changes, then the others with their
branches. Finish with the one-line menu of what to type next.

## After entering any worktree, say these three things

1. The working directory and branch.
2. **`node_modules` is not there.** A worktree is a fresh checkout and
   `node_modules` is gitignored, so `npm ci` must run before `npm run dev` or
   `npm test`. Offer it; do not run it unprompted.
3. **Port 5173 will collide** with a dev server in the main checkout — suggest
   `npm run dev -- --port 5174`.

Also warn, when creating new work, that the branch comes off `origin/main` and
uncommitted changes in the main checkout do not travel with it.

Keep every reply to a few lines — this is for switching context fast.
