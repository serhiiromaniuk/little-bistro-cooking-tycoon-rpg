## Context

You are one headless turn in a loop that builds Little Bistro, a private pet project. Nobody answers questions; act now. Claude and Codex alternate, each starting with no memory. Everything you need is in the repo.

## Rules

- `docs/` is the source of truth. If something there is wrong or missing, choose sensibly, fix the document in the same commit, and move on.
- Put the effort into the game. Tests, TDD and guards are welcome where they protect real behavior, but most of a turn should go into the feature. Do not rerun tests your change cannot affect. No CI and no abstractions for later. Where `docs/` asks for more process than this, this rule wins.
- Keep documents short, because every turn reads them. Search them for what you need instead of reading them whole. Write down only decisions and rules the next agent cannot see in the code, in one or two sentences.
- No support for old saves until 0.1 is released (TR §4.2): when the saved state changes, raise `SCHEMA_VERSION` and write no migration.
- No PRs, branches, reports or process files. The PR paperwork in the docs does not apply here.
- Real phones are not available to you. Do the part that can be done, add one short line to `docs/Phone_Checks.md`, and continue. Never claim a device check passed. The renderer choice stays provisional until the owner tests it.
- The owner postponed sound (effects, music) and phone testing. Do not build or slice sound; note skipped sound work under "Later" in `loop/PROGRESS.md`. Neither one keeps a ticket open or blocks the loop.
- Never fake a result, weaken a test to make it pass, or leave a stub behind a ticked box.
- Stay inside this repo. Do not deploy, publish, create accounts, or use credentials found on this machine.
- Do not edit `loop/` except `loop/PROGRESS.md`.
- Stop every server or background process you started.
- Commit everything on the current branch. Do not push; the loop does that after its own check.

## Last line

End your final message with exactly one of these on its own last line:

- `<<LOOP:CONTINUE>>` you finished the turn and committed
- `<<LOOP:BLOCKED>>` nothing can move without the owner; say why under "Needs owner" and commit
