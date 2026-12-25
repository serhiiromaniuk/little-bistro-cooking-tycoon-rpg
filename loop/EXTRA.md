
## Extra turn

You work in your own copy of the repo while another agent changes `main`. Your commit is rebased onto its work and merged afterwards. For this turn these rules win over the ones above:

- Do not edit `loop/PROGRESS.md`: no tick, no handoff, no narrowed slice. The loop ticks your slice. Put what the next agent must know into the commit message, in at most five lines.
- Finish the whole slice. If you cannot, end without the CONTINUE marker; a main turn will build it.
- Stay with the files your slice needs. Add to shared files in small places and do not reorder, rename or reformat anything else, so that the merge stays easy.
- Browser tests use other ports here through `E2E_PORT`, which is already set. Run only the specs you need.
