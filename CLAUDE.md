# LifeBase

The project rules for every coding agent live in `AGENTS.md` (see "Coding agents" there): change them there, not here. Claude Code loads them through the import below.

@AGENTS.md

## Claude Code specifics
- Skills are invoked with the Skill tool; `.claude/skills/` holds stubs that point to the shared `.agents/skills/`.
- The isolation review runs as the read-only subagent `isolation-reviewer` (`.claude/agents/isolation-reviewer.md`).
