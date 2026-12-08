# claude-mods

Mods for Claude Code: themes and tweaks for how Claude looks and works.

| Mod | What it does |
| --- | --- |
| [helmos-grid](./helmos-grid) | A HelmOS look: black glass panels, cyan glow and hairline borders, monospace type, over a slow animated perspective grid. Desktop and mobile apps. |

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install helmos-grid --marketplace ControllerArmy/claude-mods
```

Answer `y` to add the marketplace, then pick the **user** scope (the first one) so it loads in every session on that computer.

From a shell:

```bash
claude plugin install helmos-grid --marketplace ControllerArmy/claude-mods
```

In the Claude desktop app, where `/plugin` doesn't run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `ControllerArmy/claude-mods`, then **Add plugin**.

Install once on each computer. After that it loads in every new session there, including the desktop app's local Code sessions.

## Update

```bash
claude plugin update helmos-grid
```

Then run `/reload-plugins` in an open session, or start a new one.
