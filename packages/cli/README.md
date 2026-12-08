# @wavekit/cli

The WaveKit command line and MCP server. Zero runtime dependencies beyond `@wavekit/core`.

```bash
npx @wavekit/cli init --preset ocean                     # wavekit.config.json + theme CSS + setup steps
npx @wavekit/cli theme --primary "#e11d48" -o src/theme.css
npx @wavekit/cli theme --format dtcg --mode dark -o tokens/wavekit.dark.tokens.json
npx @wavekit/cli audit                                   # WCAG 2.2 contrast audit, exit 1 on failure
npx @wavekit/cli share                                   # compact share code (theme editor links)
FIGMA_TOKEN=… npx @wavekit/cli figma push --file <key|url> --dry-run   # idempotent Figma Variables sync
```

Run `wavekit --help` for every option. Theme input precedence (low → high): `wavekit.config.json` < `--preset` < `--share` < individual flags.

## MCP server

```json
{ "mcpServers": { "wavekit": { "command": "npx", "args": ["-y", "@wavekit/cli", "mcp"] } } }
```

The server speaks MCP 2026-07-28 (`server/discover`, per-request versions) and the legacy `initialize` handshake (2025-03-26 to 2025-11-25). It has seven tools: `list_components`, `get_component`, `list_composables`, `list_theme_presets`, `generate_theme`, `audit_theme_contrast` and `get_setup_guide`.

Figma's variables REST API requires an Enterprise plan. On other plans, use `wavekit figma export` with a variables-import plugin.
