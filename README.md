# Claude Code mods

Six small mods for [Claude Code](https://claude.com/claude-code). Install any of them on its own.

## Install

Type a mod's install line at the prompt of a terminal session. Answer `y` to add the marketplace, then choose a scope.

### agents-pane

A side pane listing the session's running agents, with elapsed time and context use. It opens when agents run and closes when the last one stops.

```
/plugin install agents-pane --marketplace Peippo1/claude-code-mods
```

### bash-guard

Asks before risky Bash commands (recursive force deletes, force-pushes, pushes to `main` or `master`) and denies them unless you allow. It matches command text, so it can ask about a harmless command that only mentions one. Treat it as a safety net, not a security boundary.

```
/plugin install bash-guard --marketplace Peippo1/claude-code-mods
```

### context-band

A live context breakdown above the prompt: totals, a stacked bar and a legend. A toast warns when the window nears full; `warnAtPercent` sets the threshold (default 80).

```
/plugin install context-band --marketplace Peippo1/claude-code-mods
```

### email-mask

Recording mode: masks emails, `/Users/...` home paths and API-key-shaped strings in Claude's messages. Hover to reveal one. It is on by default; `/rec` toggles it. Your prompts and tool output are not masked.

```
/plugin install email-mask --marketplace Peippo1/claude-code-mods
```

### turn-timer

Shows the running turn's elapsed time in the status line and a toast when a turn runs long. `toastAfterSeconds` sets the threshold (default 120; 0 turns the toast off).

```
/plugin install turn-timer --marketplace Peippo1/claude-code-mods
```

### usage-band

A band above the prompt with rate-limit windows and session cost. A toast warns at 90%.

```
/plugin install usage-band --marketplace Peippo1/claude-code-mods
```

`context-band` and `usage-band` both draw above the prompt. With both installed, they show one above the other.

### Other ways to install

From a shell, replacing `<mod>` with a name above:

```
claude plugin install <mod> --marketplace Peippo1/claude-code-mods
```

In the desktop app, click + next to the prompt box, then Plugins, then Add marketplace with `Peippo1/claude-code-mods`, then Add plugin.

## Development

```
claude plugin validate mods/<mod>
claude plugin test mods/<mod>
```

Each `tsconfig.json` extends types that Claude Code generates in `.claude-plugin/types/` when it loads the mod. That folder is not committed.

## License

[MIT](LICENSE)
