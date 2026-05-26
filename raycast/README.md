# Tractor Beam Raycast Extension

Raycast UI for the `beam` CLI.

## Features

- Search AeroSpace windows and Google Chrome tabs
- Load cached entries immediately, then refresh from the CLI in the background
- Press Enter to summon a selected entry here with `beam summon <entry-id>`
- Press Cmd-Enter to raise a selected entry in place with `beam raise <entry-id>`
- Close a selected entry with `beam close <entry-id>`
- Copy entry IDs for CLI use
- Open Chrome tab URLs in the browser

## Development

```bash
cd raycast
pnpm install
pnpm run dev
```

The extension preference `Beam CLI Path` defaults to:

```text
/Users/corinty/src/github.com/corinty/tractor-beam/bin/beam
```

Change it in Raycast Preferences if your CLI lives somewhere else.

## Troubleshooting

If Raycast reports `/usr/bin/env: node: No such file or directory`, rebuild/reload this extension. The extension injects common Homebrew and tec-managed Node paths when calling the CLI.

## Build

```bash
cd raycast
pnpm run build
```
