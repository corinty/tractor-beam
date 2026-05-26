# Tractor Beam

Beam AeroSpace windows and Google Chrome tabs to the current workspace.

Primary CLI command: `beam`
Long name: `tractor-beam`

## Installation

**Recommended** (symlink - changes to source apply immediately):
```bash
ln -sf /Users/corinty/src/github.com/corinty/tractor-beam/bin/beam ~/bin/beam
ln -sf /Users/corinty/src/github.com/corinty/tractor-beam/bin/tractor-beam ~/bin/tractor-beam
hash -r  # Clear shell command cache
```

Alternatives:
```bash
# Run directly
/Users/corinty/src/github.com/corinty/tractor-beam/bin/beam list

# Shell alias (add to ~/.zshrc)
alias beam='/Users/corinty/src/github.com/corinty/tractor-beam/bin/beam'
```

## Usage

### List all windows and tabs

```bash
beam list              # Plain text rows: app, title, id
beam list --json       # JSON output
```

Chrome windows render as parent rows, with their tabs indented underneath. Select the parent row to beam or close the whole Chrome window.

### Summon a window/tab here

Moves the window to the current focused workspace, focuses it, and selects the tab (for Chrome entries).

```bash
beam summon <entry-id>  # Explicit command
beam <entry-id>         # Shorthand for summon
```

### Raise a window/tab in place

Focuses the window in its current workspace without moving it, and selects the tab (for Chrome entries).

```bash
beam raise <entry-id>
```

### Close a window/tab

```bash
beam close <entry-id>
```

### Interactive selection with tv

```bash
beam tv        # Select and summon here; Ctrl-Enter raises in place
beam tv --fzf  # fzf picker: Enter=summon here, Alt-Enter=raise in place, Ctrl-D=close
```

### Raycast extension

A local Raycast extension is available in `raycast/`. It uses the CLI for all actions. Press Enter to summon and Cmd-Enter to raise in place.

```bash
cd raycast
pnpm install
pnpm run dev
```

The extension preference `Beam CLI Path` defaults to this repo's `bin/beam`. Change it in Raycast Preferences if you install the CLI somewhere else.

## Entry IDs

- **AeroSpace windows**: `aero:<window-id>`
- **Chrome windows**: `chrome-window:<aeroId>:<chromeWindowId>`
- **Chrome tabs**: `chrome:<aeroId>:<chromeWindowId>:<chromeTabId>`

## Requirements

- Node.js >= 18
- [AeroSpace](https://github.com/nikitabobko/AeroSpace) window manager
- Google Chrome
- `tv` CLI (for interactive selection)

## Known Limitations

- Chrome window → AeroSpace window mapping is best-effort based on active tab title matching
- If multiple Chrome windows have similar titles, mapping may be incorrect
- Chrome tabs show `unknown` in ID if AeroSpace window cannot be matched
- Chrome tab management uses Chrome's tab ids, which are more stable than tab indexes, but still depend on Chrome's JXA scripting support
- `tv` command requires `tv` to be installed and in PATH
- No support for other browsers (Safari, Firefox, etc.)
- No support for other window managers

## How it Works

1. Queries AeroSpace for all windows via `aerospace list-windows --all --json`
2. Queries Chrome tabs via JXA (JavaScript for Automation) using `osascript`
3. Maps Chrome windows to AeroSpace windows by matching active tab title to window title
4. Outputs unified list with stable IDs
5. `summon` and `raise` parse IDs directly, then use AeroSpace CLI and AppleScript to manipulate windows/tabs

## Development

The implementation is in `bin/beam`; `bin/tractor-beam` is a symlink.

Test workflow:
```bash
# Edit bin/beam
vim bin/beam

# Test immediately
beam list
beam <id>
beam close <id>
```

No build step or reinstall needed.

## Performance

- **AeroSpace window summon/raise**: skips list lookup
- **Chrome tab summon/raise**: skips list lookup
- **List all**: ~500ms (enumerates all windows + tabs)
- **Interactive mode (tv --fzf)**: single query shared between list and action

**Optimizations:**
- `beam <entry-id>` and `beam summon <entry-id>` parse IDs directly
- `tv --fzf` caches entries — no re-query between list → summon/raise
- Raycast shows cached entries immediately, then refreshes in the background
- All subcommands avoid stdin inheritance (no pipe hang)
