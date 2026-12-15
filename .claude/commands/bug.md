---
description: File a GitHub issue for a bug from a one-line description
argument-hint: <what is wrong, in plain words>
allowed-tools: Bash(gh issue create:*), Bash(gh issue list:*), Bash(gh label list:*), Grep, Glob, Read
---

File a bug report on this repo. The symptom, in the user's own words:

$ARGUMENTS

Typing `/bug` IS the instruction to file it — open the issue without asking
for confirmation first. If `$ARGUMENTS` is empty, ask what the bug is and stop.

Do this, and nothing more:

1. **Find the code.** Spend a few searches at most locating the file and line
   the symptom points at. Stop as soon as you have a plausible pointer — this
   is a filing shortcut, not a debugging session. If nothing turns up quickly,
   file without a pointer and say so in the body.

2. **Do not fix it.** No edits, no builds, no tests. Filing is the whole job.

3. **Check for a duplicate** with `gh issue list --state open --label bug`.
   If one clearly covers it, say so and link it instead of filing again.

4. **Write the title as the symptom, not the cause.** What is observed, not
   what you suspect is behind it — a wrong guess in the title sends the reader
   to the wrong file. Keep it under about 70 characters, no trailing period.

5. **File it:**

   ```
   gh issue create --title "<symptom>" --label bug --body "<body>"
   ```

   Body, kept short — omit any line you have nothing real for:

   ```markdown
   **Seen:** <what the user reported, tidied but not reinterpreted>
   **Where:** <screen or component, e.g. Weight tab, note field under each reading>
   **Likely:** `path/to/file.tsx:NN` — <one line on what looks responsible>

   Filed from Claude Code.
   ```

   Add an `area:*` label too, but only if that exact label already exists in
   `gh label list`. Never create labels.

6. **Reply with the issue URL and nothing else.** One line.

Keep the whole thing to a handful of tool calls. The point is that filing costs
the user one sentence.
