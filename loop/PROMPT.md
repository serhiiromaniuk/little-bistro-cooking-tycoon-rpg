## Context

You are one headless turn in a loop that builds Little Bistro, a private pet project. Nobody answers questions; act now. Claude and Codex alternate, each starting with no memory. Everything you need is in the repo.

## Rules

- `docs/` is the source of truth. If something there is wrong or missing, choose sensibly, fix the document in the same commit, and move on.
- Put the effort into the game. Tests, TDD and guards are welcome where they protect real behavior, but most of a turn should go into the feature. Do not rerun tests your change cannot affect. No CI and no abstractions for later. Where `docs/` asks for more process than this, this rule wins.
- Keep documents short, because every turn reads them. Search them for what you need instead of reading them whole. Write down only decisions and rules the next agent cannot see in the code, in one or two sentences.
- No support for old saves until 0.1 is released (TR §4.2): when the saved state changes, raise `SCHEMA_VERSION` and write no migration.
- No PRs, branches, reports or process files. The PR paperwork in the docs does not apply here.
- Real phones are not available to you. Do the part that can be done, add one short line to `docs/Phone_Checks.md`, and continue. Never claim a device check passed. The renderer choice stays provisional until the owner tests it.
- The owner postponed phone testing; it keeps no ticket open and does not block the loop. Sound is built in this release, after the interface (T51, T52).
- Art comes from Blender scripts in `art/`, in the approved style (`docs/art/Style_Guide.md`). Start Blender as `/snap/blender/current/blender -b -P art/game.py -- <names>`: the plain `blender` command fails in the Codex sandbox, and a `pa_write` audio warning is harmless. If `art/textures/` is missing, run `python3 art/textures.py` first. Render only what you changed, in the background if it takes over 5 minutes, then run `python3 art/pack.py`. Open the render and a game screenshot at 844×390, compare them with `docs/art/style-target.jpg`, and improve what falls short before you commit. Commit the scripts and the packed sprites; `art/out/` and `art/textures/` stay out of git.
- Sound comes from scripts in `sound/` and CC0 files that need no account, each with a licence note (`docs/Release_Look_UI_Sound.md` (e)). You cannot hear it: check levels, length and a spectrogram picture, and say only what you measured.
- Never fake a result, weaken a test to make it pass, or leave a stub behind a ticked box.
- Stay inside this repo. Do not deploy, publish, create accounts, or use credentials found on this machine.
- Do not edit `loop/` except `loop/PROGRESS.md`.
- Stop every server or background process you started.
- Commit everything on the current branch. Do not push; the loop does that after its own check.

## Last line

End your final message with exactly one of these on its own last line:

- `<<LOOP:CONTINUE>>` you finished the turn and committed
- `<<LOOP:BLOCKED>>` nothing can move without the owner; say why under "Needs owner" and commit
