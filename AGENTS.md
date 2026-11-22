# Subagents

Definitions live in `.claude/agents/*.md` (Claude Code loads them). This file says when to use each and how to brief them. Subagents get no conversation context: every brief names the files to read, the exact output path, and what "done" looks like.

| Agent | Model | Use for | Never |
|---|---|---|---|
| `model-artist` | haiku | Build ONE low-poly 3D model (unit or building) in `tools/assets/src/models/`; verify with `check-model` and the preview image | Edit the model kit or other models |
| `asset-artist` | haiku | (legacy flat 2D sprites, being replaced) Write ONE asset module in `tools/assets/src/assets/` from a spec + `docs/STYLE_GUIDE.md`; auto-discovered (no registration); verify with `pnpm --filter @hoj/assets check <file>` | Edit kit, palette or other assets |
| `sfx-designer` | haiku | ZzFX parameter sets for a list of sound events | Touch sim or client code |
| `lore-writer` | haiku | Commander bios, tooltips, loading tips (respect representation rules) | Invent quotes or depict prophets |
| `balance-runner` | haiku | Run `pnpm sim-run`, summarise win rates, match length, wood/gold curves; propose edits to `src/data/` only | Edit systems code |
| `sim-test-writer` | haiku | Vitest cases for one sim system from its GDD section | Change non-test code |
| `reviewer` | sonnet | Review diffs for sim purity, protocol consistency, missing tests | Make edits |

## Brief template
```
Goal: <one sentence>
Read: <files>
Write only: <paths>
Done when: <checkable criteria, e.g. `pnpm check` passes / contact sheet shows OK>
Constraints: <rules from CLAUDE.md that apply>
Report: <what to return, under N words>
```

## Parallelism
Asset batches: spawn one `asset-artist` per asset in a single message. Assets are auto-discovered from `tools/assets/src/assets/`, so parallel agents never conflict. Each agent creates only its own file.
