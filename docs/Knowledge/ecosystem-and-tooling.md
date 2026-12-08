# Ecosystem and tooling (v0.5)

> What we learned building WaveKit's ecosystem: theme presets and the theme editor, design-token exchange (W3C DTCG, Figma Variables), the CLI, the MCP server for AI assistants, `llms.txt`, generated component metadata and the Nuxt module. Each section says what the standard requires, what WaveKit does, and the traps we hit.

_Last updated: 2026-12-06_

## 1. Why an ecosystem matters

Components alone don't win adoption. The competitors we studied set the bar:

- **Vuetify** ships a CLI, an MCP server, a theme "Studio" and a Nuxt module.
- **Ant Design** markets "AI-friendly" docs and algorithmic themes.
- **MUI** wins on docs breadth.

A developer's first hour is spent outside components: picking a theme, wiring it into a framework, handing tokens to designers and, more and more, asking an AI assistant how to use the kit. v0.5 covers that whole first hour.

**Design principle:** there is **one source of truth**, `ThemeOptions` (seeds, roundness, motion scheme, fonts), turned into everything else by pure functions in `@wavekit/core/theming`. The editor, CLI, MCP server and Nuxt module are thin shells over those functions, so they can never drift apart.

```
ThemeOptions ─┬─ themeToCss / shapeCssVars / fontCssVars → CSS custom properties
              ├─ themeToDtcg            → W3C design tokens (one document per mode)
              ├─ themeToFigmaVariables  → Figma Variables REST request body
              ├─ auditTheme             → WCAG 2.2 contrast report
              └─ encodeShareCode        → compact, URL-safe string
```

## 2. Presets, roundness and fonts

| Preset | Seeds (primary / secondary / tertiary) | Roundness | Motion | Notes |
|---|---|---|---|---|
| wave | 4f46e5 / 64748b / 0ea5e9 | 1 | expressive | default |
| ocean | 0e7490 / 475569 / 2563eb | 1.15 | expressive | |
| forest | 15803d / 57534e / b45309 | 0.85 | standard | |
| sunset | e11d48 / 78716c / 7c3aed | 1.5 | expressive | |
| grape | 7e22ce / 6b7280 / db2777 | 1 | expressive | |
| graphite | 334155 / 52525b / 0369a1 | 0.4 | standard | neutral 64748b |
| mono | 18181b / 3f3f46 / a16207 | 0 | standard | neutral 71717a, display font JetBrains Mono |

- **A preset is a personality, not just a colour.** Corner roundness and the motion scheme change how a product *feels* as much as its hue does. That is why presets bundle all three (the M3 Expressive lesson).
- **Roundness** is a single 0–2 multiplier applied to every radius token except `full` (pills stay pills). Values are rounded to whole pixels: `md` is 12px at 1, 5px for graphite (0.4), 18px for sunset (1.5), 24px at 2 and 0px at 0.
- **Fonts** map to `--wk-font-sans`, `--wk-font-display` and `--wk-font-mono`. The values are user input that ends up in CSS, so they are sanitised to the character class `[\w\s'",.-]` and at most 300 characters. A font stack can never break out of the declaration (no `;`, `{`, `}` or `url(`).
- **`WThemeProvider`** accepts `preset`, `roundness` and `fonts` directly. Explicit props override preset values. Teleported overlays inherit the scope through `useThemeScope`.

## 3. Contrast audit

`auditTheme(options)` checks every role pair that matters in light and dark mode:

- `on-X` on `X`, and `on-X-container` on `X-container`, for every accent role;
- `on-surface` across all surface containers, plus the inverse pair;
- `primary` on surface and surface-container (text, 4.5:1);
- `outline` on surface and surface-container-highest (non-text UI, 3:1, WCAG 1.4.11).

The tonal generator already guarantees AA. The audit exists because users can pass any seed, and CI should prove it: `wavekit audit` exits with code 1 on failure. A bright yellow primary (`#facc15`) is a good test case.

## 4. Share codes

A theme fits in a URL: `{ v: 1, s: seeds, r?: roundness, m?: motion, f?: fonts }` as base64url JSON. Default values (`r = 1`, `m = expressive`) are omitted to keep codes short.

Decoding treats the input as hostile:

- at most 4096 characters;
- the version is checked;
- every seed must be `#rrggbb`;
- roundness is clamped to 0–2;
- fonts are sanitised as above.

A bad code throws, and the editor ignores it rather than half-applying it.

## 5. W3C Design Tokens (DTCG Format Module 2025.10)

The format became a stable W3C Community Group report in October 2025. The rules that bit us:

- **Every token needs a `$type`**, either on the token or inherited from a parent group. A token without a type is *invalid*, not "string".
- **`dimension` and `duration` are objects**, not strings: `{ "value": 12, "unit": "px" }` and `{ "value": 200, "unit": "ms" }`. Only `px` and `rem` (and `ms` and `s`) are allowed.
- **`cubicBezier`** is `[x1, y1, x2, y2]` with both x values in [0, 1].
- **Colour** (colour module) is `{ colorSpace, components, alpha?, hex? }`. We emit `srgb` components plus the `hex` fallback, which most tools read.
- **`fontFamily`** is a string or an array; **`fontWeight`** is 1–1000.
- **References** use `{group.token}` (curly) or a JSON Pointer `#/a/b`.
- **Composites**: we emit `typography` and `shadow`.
- **Springs have no DTCG type.** We export them as their settling `duration` and keep the real physics in `$extensions["dev.wavekit"]` (`{ damping, stiffness, linear }`). Tools that don't know springs still get a usable duration, and WaveKit-aware tools get the exact curve. This is what `$extensions` (reverse-domain keys) is for.
- **One document per mode.** DTCG 2025.10 has no modes, so light and dark are two files (`wavekit.light.tokens.json` and `wavekit.dark.tokens.json`).

Groups: `color`, `radius`, `space`, `font`, `typography`, `shadow`, `motion`.

## 6. Figma Variables REST API

**Endpoints:**
- `GET /v1/files/:key/variables/local` (scope `file_variables:read`)
- `POST /v1/files/:key/variables` (scope `file_variables:write`)

**Plan requirement:** both endpoints are available only to members of **Enterprise** organisations. Everyone else uses the exported JSON with a plugin, which is why the editor and CLI offer `figma export` as well as `figma push`.

**Request shape:** the POST body contains four arrays: `variableCollections`, `variableModes`, `variables` and `variableModeValues`. Each item has an action, `CREATE`, `UPDATE` or `DELETE`.

**Temporary ids:**
- Inside one request, new objects use temporary ids that other items can reference.
- A new collection starts with exactly one mode, which you address through its `initialModeId`. You rename that mode instead of creating it; extra modes, such as Dark, are `CREATE`d.
- The response's `meta.tempIdToRealId` maps the temporary ids to real ones.

**Values:**
- Colours are `{ r, g, b, a? }` in **0–1**, not 0–255.
- Aliases are `{ type: "VARIABLE_ALIAS", id }`.
- `codeSyntax: { WEB: "var(--wk-color-primary)" }` makes Dev Mode show our CSS variable.

**Limits:**
- 40 modes per collection, mode names ≤ 40 characters, 5000 variables per collection.
- Names must be unique and may not contain `.`, `{` or `}`, so we use `/` for grouping (`color/primary`). Figma shows these as folders.
- The request body may be at most 4 MB.

**Atomicity:** the request is all-or-nothing, and any error returns 400. This makes it safe to retry.

**Idempotency is our job.** A naive exporter `CREATE`s duplicates on every run. `reconcileFigmaVariables(plan, existing)` reads the file first, matches collections, modes and variables **by name**, and rewrites matched items as `UPDATE` with real ids. Running `wavekit figma push` twice yields the same file. `resolvedType` is ignored on UPDATE, so changing a variable's type needs a delete and re-create; we never do that.

**WaveKit collections:**
- `WaveKit Color`: modes Light and Dark.
- `WaveKit Shape`: radius and space.
- `WaveKit Type`: font families.

## 7. The CLI (`@wavekit/cli`)

**Commands:** `init`, `theme --format css|dtcg|figma|json`, `audit`, `presets`, `share`, `figma export|push` and `mcp`. Run `wavekit --help` for details.

**Option precedence:** flags > `--share` code > `--preset` > `wavekit.config.json`. `init` writes the config file, so later commands need no flags.

**Engineering rules that made it testable:**
- **No `process.exit` inside `main()`.** It returns an exit code, and only `bin/wavekit.js` exits. Tests call `main(argv, memIo())` with an in-memory IO object (files, stdout, stderr, stdin, fetch) and assert on the output. 43 tests run in about a second.
- **Zero runtime dependencies** beyond `@wavekit/core`. The argument parser is about 80 lines. `npx` start-up time is dominated by install size, so every dependency costs real seconds.
- **Exit codes:** 0 OK; 1 for a failed check (audit) or a usage error (`CliError`, whose code is configurable). Errors go to stderr, and colour is used only on a TTY without `NO_COLOR`.
- **EPIPE:** `wavekit presets | head -1` closes stdout early. The bin swallows `EPIPE` instead of printing a stack trace.
- **`figma push` takes the token from `FIGMA_TOKEN`** or `--token`. The token is never written to config files, and `--dry-run` prints the reconciled request without sending it.

## 8. MCP server (`wavekit mcp`)

MCP (Model Context Protocol) lets AI assistants call tools. WaveKit's server runs over **stdio, newline-delimited JSON-RPC** and exposes:

| Tool | Purpose |
|---|---|
| `list_components` | Search the 58 components (name, summary) |
| `get_component` | Full API in Markdown: props with types and defaults, events, slots, examples (accepts `theme-editor` or `WThemeEditor`) |
| `list_composables` | The 17 composables |
| `list_theme_presets` | The presets |
| `generate_theme` | CSS, DTCG, Figma or JSON from theme options |
| `audit_theme_contrast` | The WCAG report |
| `get_setup_guide` | Vue or Nuxt installation steps |

**Protocol eras (important).** The **2026-07-28** revision removed the `initialize` handshake:

- **Version on every request.** Each request carries `params._meta["io.modelcontextprotocol/protocolVersion"]`, `clientInfo` and `clientCapabilities`. Over HTTP the version is also sent as the `MCP-Protocol-Version` header.
- **Discovery.** Servers must implement **`server/discover`**. It returns `supportedVersions`, `capabilities`, `_meta["io.modelcontextprotocol/serverInfo"]`, `instructions`, `ttlMs` and `cacheScope`.
- **Result type.** Every result carries `resultType: "complete"` (or `"input_required"`).
- **Error codes.** An unsupported version returns error **-32022** with `data: { supported, requested }`. Codes −32020…−32099 are reserved for the protocol (−32020 header mismatch, −32021 missing client capability). Avoid −32000…−32019, which older SDKs used ad hoc.
- **Legacy clients.** Clients on ≤ 2025-11-25 still send `initialize`. A server may support both eras, and on stdio, modern clients probe with `server/discover` first.

WaveKit is **dual-era**:
- It answers `server/discover` and `initialize`; the latter negotiates down to the newest legacy version it knows: 2025-11-25, 2025-06-18 or 2025-03-26.
- It always includes `resultType`.
- It accepts requests without `_meta`.

`tools/list` returns `{ tools: [{ name, title, description, inputSchema }] }`, and `tools/call` returns `{ content: [{ type: "text", text }], isError }`. Tool failures are **results with `isError: true`**, not JSON-RPC errors, so the model can read and recover from them.

**Client configuration:**

```json
{ "mcpServers": { "wavekit": { "command": "npx", "args": ["-y", "@wavekit/cli", "mcp"] } } }
```

## 9. Component metadata and `llms.txt`

**Metadata is generated, never hand-written.** `packages/vue/scripts/generate-meta.ts` runs `vue-component-meta`, the Vue language tools' type checker, over every exported SFC and writes `component-meta.json`. That file holds props (type, default, required, description), events, slots and exposed members, plus the leading JSDoc of each SFC and composable.

**Traps:**
- `vue-component-meta` needs `schema: { ignore: [...] }` to expand string-literal unions without descending into DOM types.
- It must run with `packages/vue` as the working directory, so it finds the right tsconfig.
- Booleans come out as `false | true`; we normalise them to `boolean`.
- A lazy `/\*\*[\s\S]*?\*/` regex can swallow code between comments. Use the tempered `(?:(?!\*/)[\s\S])*`.
- Export lines like `export { default as WThemeEditor, type ThemeExportFormat }` need a regex that tolerates `, type X`.

**Guard test:** `test/component-meta.test.ts` fails when the JSON is out of date, or when the component list differs from the `default as W…` exports. The MCP server and the docs therefore can't silently go stale.

**Summaries:** `summary(doc)` takes the first *sentence* of the first paragraph. It joins wrapped lines, strips the `WName — ` prefix and caps the result at 180 characters with `…`. Taking the first *line* cut sentences in half ("Renders only visible rows,"), which is useless to both people and models.

**`llms.txt`** ([llmstxt.org](https://llmstxt.org)) is a Markdown index at the site root for language models:

- exactly one H1 (the name);
- a blockquote summary;
- optional prose;
- **H2** sections of `- [name](url): notes`;
- a section titled **`## Optional`** marks links that can be skipped when context is short;
- pages should have `.md` twins.

`npm run llms` (vue) generates:

- `llms.txt`: Docs, Components and Optional (composables) sections;
- `llms-full.txt`: all 58 component and 17 composable APIs in one file, about 95 kB;
- `components/W*.md`: one page per component.

The files are written to `.storybook/public/` (gitignored), and Storybook serves them through `staticDirs`, so `/llms.txt` exists on every deployed Storybook. The same `componentMarkdown()` renders MCP `get_component` output, so both channels say exactly the same thing. `test/llms.test.ts` checks the format.

## 10. Nuxt module (`@wavekit/nuxt`)

```ts
export default defineNuxtConfig({
  modules: ['@wavekit/nuxt'],
  wavekit: { preset: 'ocean', roundness: 1.2, motion: 'expressive', theme: 'auto' },
})
```

**What it does:**
- **Registration:** auto-imports the components (`addComponent`; `components: string[]` restricts it to an allow-list), the composables (`addImports`) and the directives (via a plugin).
- **CSS:** adds the base CSS. Theme options produce a **build-time `wavekit/theme.css`** that goes after the base CSS, so a custom theme costs zero runtime JavaScript.
- **Colour mode across SSR:** the plugin reads the `wk-theme` cookie (`colorModeCookie`) and sets `data-wk-theme` and `data-wk-motion` on `<html>` through `useHead({ htmlAttrs })`. The first server-rendered paint already has the right colours, with no flash of the wrong theme. A tampered cookie value is ignored.
- **Auto mode:** with `theme: 'auto'` the server omits the attribute, and CSS `prefers-color-scheme` decides. The server can't know the OS setting, so guessing would be wrong half the time.

**Lessons:**
- **Keep the module logic in a pure `plan(options)` function.** It returns the components, imports, CSS list and plugin source. Unit-test that function, and keep `defineNuxtModule` as a ten-line shell. The real Nuxt lifecycle can't run without a Nuxt instance, so tests mock `@nuxt/kit`.
- **Generate the runtime plugin with `addPluginTemplate`** rather than shipping a `.ts` runtime file. A shipped file would need Nuxt's `#app` types at build time, and the template is plain JavaScript that Nuxt compiles in the app.
- **Peer dependencies:** a required `nuxt` peer makes npm install all of Nuxt for anyone who installs the package. Mark it **optional** (`peerDependenciesMeta`) and declare compatibility with `meta.compatibility: { nuxt: '>=3.15.0' }`.
- **Verification:** the module was verified end-to-end in a real Nuxt 4 app. We packed it with `npm pack`, ran `nuxt build`, started the production server and used curl to check the SSR `<html>` attributes with and without the cookie.

## 11. Theme editor (`WThemeEditor`)

`WThemeEditor` is the "Studio" equivalent, shipped as a component, so teams can embed it in their own docs or admin panels.

```vue
<WThemeEditor v-model="theme" sync-url @copy="(format) => track(format)" />
```

**Controls:**
- presets as chips;
- a colour picker plus hex field for each seed, with commit on Enter or blur and invalid input rejected;
- a roundness slider and the motion scheme;
- font stacks;
- the preview colour mode.

**Live contrast audit:** failing pairs are listed with their ratio.

**Live preview:** real WaveKit components rendered inside a scoped `WThemeProvider`.

**Export tabs:** CSS, Tokens (DTCG), Figma, CLI / Nuxt (the exact command or config) and Share. Each tab has copy and download actions, except Share, which has no download. Results are announced in a `role="status"` live region, because a silent clipboard write tells a screen-reader user nothing.

**`sync-url`:** keeps `?theme=<share code>` in the address bar, so a theme is a link.

**Responsive layout:** one column on phones. A container query (`@container (min-width: 840px)`) switches to two columns with a sticky preview. It is a **container** query, not a media query, because the editor may sit in a narrow sidebar on a wide screen.

**Typed-component lesson:** `v-model` on `WButtonGroup`, `WChipGroup` and `WTabs` emits their general value type (`ButtonGroupValue | ButtonGroupValue[] | null`). Binding it straight to a narrow ref, such as `'light' | 'dark'`, passes Vitest but fails `vue-tsc`. Use `:model-value` with an `@update:model-value` handler that narrows the value. **Vitest passing is not typecheck passing: run both.**

## 12. Checklist for future ecosystem work

- [ ] New output format → a pure core function + a test against the spec's rules (types, units, ranges).
- [ ] User-supplied strings that reach CSS, URLs or a network request → validate, clamp and cap the length.
- [ ] Anything that writes to a remote system → idempotent (reconcile by name), plus `--dry-run`.
- [ ] Anything AI-facing → generated from types, with a sync guard test, and the same renderer for every channel.
- [ ] Framework integrations → pure planning function, thin adapter shell, optional peer dependencies, and a real end-to-end run.
