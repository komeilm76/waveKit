export const HELP = `wavekit — the WaveKit command line

Usage: wavekit <command> [options]

Commands
  init                  Create wavekit.config.json + a theme CSS file and print setup steps
                          --preset <id> --primary <hex> --framework vue|nuxt --css <path> --force
  theme                 Generate a theme
                          --format css|dtcg|figma|json   (default css)
                          --mode light|dark              (dtcg: one document per mode)
                          --out <file>  --selector <css>  --prefix <figma collection prefix>
  audit                 WCAG 2.2 AA contrast audit of every role pair, light + dark
                          exits 1 on failure (CI-friendly)   --json  --all
  presets               List built-in theme presets          --json
  share                 Print a compact share code for the theme
  figma export          Print the Figma Variables API request body
  figma push            Sync variables into a Figma file (idempotent)
                          --file <key|url>  --token <pat> (or FIGMA_TOKEN)  --dry-run
  mcp                   Run the WaveKit MCP server on stdio (component API, themes, audits for AI assistants)

Theme options (theme, audit, share, figma)
  --preset, -p <id>     wave | ocean | forest | sunset | grape | graphite | mono
  --primary <hex>       also --secondary --tertiary --error --success --warning --neutral
  --roundness <0..2>    corner scale: 0 sharp, 1 default, 2 extra round
  --motion <scheme>     expressive | standard
  --font-sans <stack>   also --font-display --font-mono
  --share <code>        start from a share code (theme editor / \`wavekit share\`)
  --config <file>       default: ./wavekit.config.json

Examples
  npx @wavekit/cli init --preset ocean
  npx @wavekit/cli theme --primary "#e11d48" --roundness 1.5 -o src/theme.css
  npx @wavekit/cli theme --format dtcg -o tokens/wavekit.json
  npx @wavekit/cli audit --primary "#facc15"
  FIGMA_TOKEN=… npx @wavekit/cli figma push --file https://www.figma.com/design/AbC123…
`
