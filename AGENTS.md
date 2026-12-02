# AGENTS.md — lmlite

A minimal, fast replacement for the Artificial Analysis (AA) website, for personal use. Deployed to Cloudflare Pages at `lmlite.pages.dev`. **Scope right now: language models only.** Media (image, video, speech, music) comes later.

## Principles

- **Minimal.** One page, one table. Preact is the only UI framework. AA's site is heavy; ours must load in well under 50 KB (gzip, including data).
- **The user decides the fields.** The "Field catalogue" records their decisions. Do not add a column or field they have not approved; update the catalogue in the same change when they decide something new.
- **Key stays server-side.** The API key lives in `.env` (local) and a Cloudflare Pages secret (prod). Never put it in client JS, HTML, commits, logs, or URLs. Never commit `.env`.
- **Attribution is required** by AA's terms for every tier. The page must show a visible byline or footer link to https://artificialanalysis.ai/. (Brand-kit logo is optional.)
- **Do not redistribute raw data beyond the site.** Terms of Use and Data Platform Terms apply. Check them before adding a public JSON/download endpoint.

## API facts (verified 2026-12-02)

- Base: `https://artificialanalysis.ai/api/v2`. Auth: `x-api-key` header. Spec: `docs/openapi.yaml` (it is YAML, served at `/api/v2/openapi`).
- **Our key is the Free tier** (`x-aa-tier: free`). Only this endpoint is useful to us:
  `GET /api/v2/language/models/free?page=N` — 200 models per page, 4 pages, **772 models** at last fetch.
  Everything else under `/language/*` (model detail, providers, performance over time, decision index) is Pro/Commercial and returns `403`. Do not call those.
- **Rate limit: 100 requests per fixed 24 h window**, shared by every key in the scope, and the window starts at the first request. A full refresh costs 4 requests (one per page). Headers: `X-RateLimit-Remaining`, `X-RateLimit-Reset` (unix seconds). `429` carries `Retry-After`.
  - Budget: the browser must never call AA. Serve all visitors from one cached copy in KV, refreshed at most every 90 min, and keep headroom for manual testing.
  - Local dev: read `docs/sample-free-all.json` instead of calling the API.
- Envelope: `{ tier, intelligence_index_version, pagination: {page, page_size, total_pages, has_more}, data: [...] }`. Loop until `has_more` is false.
- Conventions: `snake_case`; ISO 8601 dates; **`null` means "not measured", never zero**, so render it as `–`, not `0`. Prices are USD per 1M tokens.
- Use `id` (stable UUID) as the row key. `slug` and `name` can change. Since 2026-11 each reasoning effort of a release is its own row. Names look like `Claude Fable 5.2 (Max, Default Fallback)`, and slugs were unique in our sample.
- Index version: `intelligence_index_version` is currently `5` (v5.0.2). Show it near the table, because scores are only comparable within a major version.
- **Deprecation:** the `performance` object returns `null` for every field from **2026-12-10**. Use `performance_v3` instead. Do not build on `performance.*`.
- `artificial_analysis_coding_index` and `artificial_analysis_agentic_index` are always `null`. AA no longer publishes them, so never add them.
- Of 772 models, only 161 have an intelligence score. The table shows only those by default.

## Field catalogue (free language models)

**Decided 2026-12-02.** Counts are non-null values among the 161 *scored* models (those with an intelligence index), which is the set the table shows. Only these fields go into the `/api/models` payload; everything else is stripped by the Function.

### Always-visible columns (10)

| # | Column | API field | Null among scored | Notes |
|---|---|---|---|---|
| 1 | Creator | `model_creator.name` (+ `.color` for the bar) | 0% | Shown as the AA logo (`src/assets/logos`), text name when no logo |
| 2 | Model | `name` | 0% | |
| 3 | Intelligence | `evaluations.artificial_analysis_intelligence_index` | 0% | Default sort, descending |
| 4 | Input $/1M | `pricing.price_1m_input_tokens` | 9% | |
| 5 | Output $/1M | `pricing.price_1m_output_tokens` | 9% | |
| 6 | Cache $/1M | `pricing.price_1m_cache_hit_tokens` | 11% | |
| 7 | Cost / task | `artificial_analysis_intelligence_index_cost.cost_per_task.total_cost` | 10% | Real cost of using the model (reasoning models burn tokens) |
| 8 | Tokens/sec | `performance_v3.mean_output_tokens_per_second` | 9% | |
| 9 | TTFT (s) | `performance_v3.mean_time_to_first_token_seconds` | 9% | |
| 10 | Released | `release_date` | 0% | ISO date (last column) |

### Optional column groups (hidden by default, toggled in the UI)

| Group | API field | Null among scored |
|---|---|---|
| Capabilities | `evaluations.artificial_analysis_finance_and_accounting_index` | 0% |
| Capabilities | `evaluations.artificial_analysis_strategy_and_ops_index` | 0% |
| Capabilities | `evaluations.artificial_analysis_legal_index` | 0% |
| Capabilities | `evaluations.artificial_analysis_engineering_index` | 0% |
| Capabilities | `evaluations.artificial_analysis_economics_index` | 0% |
| Capabilities | `evaluations.artificial_analysis_healthcare_and_medical_index` | **27%** (expect `–`) |

### Hidden row key

`id`: the stable UUID, used as the row key. It is never displayed. `slug` and `name` can change, so do not key on them.

### Dropped

| Field | Why |
|---|---|
| `artificial_analysis_coding_index`, `artificial_analysis_agentic_index` | Always null; AA stopped publishing them |
| `performance.*` (all four legacy fields) | Null from 2026-12-10; replaced by `performance_v3` |
| `pricing.price_1m_cache_write_tokens` | **52% null** among scored models and rarely decision-relevant |
| `artificial_analysis_intelligence_index_cost.total_cost` | Same information as cost per task, scaled up |
| `performance_v3.mean_time_to_first_answer_token_seconds` | Duplicates TTFT for non-reasoning models; revisit if the user wants reasoning latency |
| `slug`, `model_creator.id` | Not needed for display |

### Largely-null fields (check before adding)

Among the 161 scored models: cache-write price 52% null, healthcare index 27% null. All other kept fields are 0–11% null. Among **all 772** models the picture is much worse (intelligence index is null on 79%), which is why unscored models are excluded.

Rows with no price (about 9% of scored): small or open-weights models such as K2 Horizon, Nemotron 3 Nano 4B, Gemma 4 E4B. Keep them and render `–`. Do not hide them, and never show a missing price as 0.

### Unscored models (611 of 772)

Mostly 2024–2025 releases (the scored set is almost all 2026). **Decided: dropped from the payload entirely** (about 80% smaller JSON, no toggle). Revisit only if asked.

### Not available on our tier (Pro+)

Context window, parameter count, modalities, license/open-weights flag, per-benchmark scores (MMLU-Pro, GPQA, etc.), token counts, blended price, performance percentiles, provider-level data, history over time. If the user asks for one, say it needs a Pro key. Do not scrape the AA website to get around it. Ask first. **One approved exception (2026-12-02):** `scripts/fetch-logos.mjs` reads AA's public leaderboard page once to map creator name to logo file, then downloads the logos. Run it by hand when a new creator appears; it never touches the API key or quota.

## Stack (decided 2026-12-02)

- **Vite+** (`vp`, VoidZero) as the toolchain: `vp dev`, `vp build`, `vp run <script>`. It manages the Node runtime itself.
- **Preact** for the UI.
- **Bun** is the package manager only (`bun.lock`, `packageManager` field). Vite+ detects it, so use `vp install` / `vp add`, not a bare `npm`.
- **Cloudflare Pages** for hosting, one **Pages Function** for data, one **KV** namespace for the cache.
- Dependencies stay few: `preact` and `vite-plus` plus whatever the Function needs. Justify any other.
- **Not verified yet:** that Pages' build image runs `vp build` with Bun. If it does not, build in CI or locally and deploy `dist/` with `wrangler pages deploy`. Check before the first deploy.

## Architecture (decided 2026-12-02: Pages Function + KV, no cron, no local refresh)

```
browser ──► GET /api/models ──► Pages Function ──► KV (one global copy)
                                     │ stale or missing, and not tried recently
                                     └──► AA /language/models/free (4 requests) ──► trim ──► KV
```

- The browser never calls AA. It calls `/api/models` (`functions/api/models.ts`), which returns the trimmed payload (the catalogue fields only, unscored models dropped).
- **KV is the one global copy; the edge Cache API (5 min, one canonical key) sits in front of it** so most visits never read KV. KV keys: `models` = `{ fetchedAt, indexVersion, models, quota }`, `attempt` = time of the last try.
- `quota` comes from AA's `X-RateLimit-Remaining` and `-Reset` headers. `shared/quota.ts` turns it into "refreshes left" (4 requests each; a passed reset means a full 100). The footer shows that count.
- `GET`:
  1. Under 90 min old: return it.
  2. Older: return it anyway and refresh behind it (`waitUntil`), so nobody waits. Only the very first visit ever waits for AA.
  3. Auto refresh needs at least 3 refreshes left (reserve of 2 for the button) and 15 min since the last attempt.
- `POST` (the footer button): same-origin only, a real AA refresh, 5 min cooldown, refuses below 2 refreshes left. The response header `x-lmlite-refreshed` says whether AA was called.
- A refresh never overwrites good data with an empty or truncated result. A failure keeps the old copy but records the quota the failed attempt spent. The attempt time is written before fetching, so a failure or 429 cannot loop.
- Known limit: KV is eventually consistent, so the attempt gap is best effort across data centres, and a script can still POST once per cooldown (same-origin is not auth). Add a Cloudflare rate-limit rule if abused.
- The key is the Pages secret `ARTIFICIAL_ANALYSIS_API_KEY`. KV is bound as `CACHE` (namespace `lmlite-cache`). Neither appears in client code, responses, or logs.
- **No cron, no scheduled job, no local refresh script.** Freshness comes from visitors, bounded by the 90 min TTL (at most 16 refreshes, 64 requests a day) plus a 2-refresh reserve for the footer button.
- Local dev reads `docs/sample-free-all.json` through the same trim function. It makes no AA calls and uses no quota.
- The UI (Preact): sticky header, click-to-sort (nulls last), text filter, creator filter, toggle for capabilities columns, full table with horizontal scroll on mobile, loading skeleton, error and empty states, `null` as `–`. Footer: attribution link to AA, index version, last-updated time.

## Design philosophy (decided 2026-12-02)

- Design skill: **impeccable** (load it through `find-skill`). Mode: **Operate**. This is a tool people scan, not a page to persuade. `design-taste-frontend` is for marketing sites and does not fit.
- **Direction chosen: E "Bars" (2026-12-02).** Warm paper ground (#f4efe3), ink (#111), Bricolage Grotesque for text and DM Mono for numbers. Each model row carries a bar whose length is its Intelligence score (scale 0 to 70), tinted with the creator colour and capped by a 4px solid creator edge. Mock: https://claude.ai/artifact/4Vwba96AMSGCC2fvwfYK7J (board "E · Bars, clean").
- **Clean interface, no filler text.** No tagline, no subtitle, no "15 of 161" line, no grey creator or date labels on rows, no explanatory footer notes. Header labels and cell text are full ink. The only secondary tone is the `–` for not measured (#6b6656 on paper, 4.5:1 or better). Units live in column headers (`In $/1M`). Footer is the AA attribution link and the update date, nothing else.
- Accent (#ff4d2e) is only the sorted-header underline and the focus ring; yellow (#ffe14d) is only the selected row. Contrast at least 4.5:1 for text, 3:1 for icons.
- **Creator logos** come from AA (see `scripts/fetch-logos.mjs`), shown in their own column with the creator name in `alt` and `title`, and as a horizontally scrolling logo strip under the top bar (hover or focus shows the name; click filters by creator). A creator with no logo shows its name as text. `index.json` maps creator name to file. Logos AA lacks (Databricks, OpenChat, Snowflake) were added by hand from thesvg.org; the fetch script keeps hand-added entries.
- **Look:** a website, not a sheet. Sticky top bar (wordmark, search, toggles), creator strip, then rows as rounded cards with a gap between them. Search focus is one 4px orange ring (border plus shadow), never a border and an outline together.
- **Grouping by reasoning effort (on by default, `Group by model` pill).** The API has no effort field, so `src/table/group.ts` reads it from the name's trailing parenthetical (Max, Xhigh, High, Medium, Low, Minimal, Reasoning, Non-reasoning). Other parentheticals, such as `(0902)`, stay standalone. Families group by creator plus base name. A collapsed family shows its best variant's numbers with an effort tag and a chevron; expanded, a title row is followed by one nested row per effort. Families order by their best variant under the active sort, and efforts sort the same way inside. Each toggle is a `<button aria-expanded>`.
- **Plots & Compare (mode-switched & lazy-loaded):** Top-bar view switch (`Table` | `Charts` | `Compare N/5`, synced to `#charts` / `#compare` hash) keeps the Table clean on initial load while lazily loading `PlotSlot` (`FrontierPlot`: Value Frontier, Speed vs Intel, Latency vs Speed, Creator Landscape) and `CompareSection` (default 2 models, up to 5 max, with SVG radar profile, normalized metric matrix, and takeaways).
- Semantics: the table is a real `<table>` with `<caption>`, `<th scope="col">`, sortable headers as `<button type="button">` inside the `<th>`, `aria-sort` on the sorted `<th>` only, a single `role="status"` live region announcing sorts, and the scroll wrapper is `role="region"` with `tabindex="0"`. Sort in place by moving existing rows, never by re-rendering the body. Sort icon is decorative (`aria-hidden`, `currentColor`, CSS mask).
- Theme: `color-scheme` on `:root` and all colours as tokens, so a dark set can be added with `light-dark()`. Light only for now.
- Motion conveys state only, 150 to 250 ms, and respects `prefers-reduced-motion`. Skeletons, not spinners. Every state exists: hover, focus-visible, selected, loading, error, empty, stale data, and `–`.
- Banned: eyebrow labels, hero-metric tiles, gradient text, same-size icon cards, emoji as icons, sparkline filler.
- Mock directions A, B, C, D (Tower) and F (Frontier) were rejected or not chosen.

## Code structure (the Function is built)

Rule: data and logic are plain functions that do not know about Preact; components only compose them. A new column, creator or plot is one new entry, not an edit across files.

```
functions/api/models.ts   thin handler: KV read/write, TTL and retry guard, AA fetch loop
shared/
  types.ts                Model, Payload (one source for Function and UI)
  trim.ts                 AA row -> Model, drops everything not in the catalogue
src/
  main.tsx                mount
  app.tsx                 layout: Toolbar, PlotSlot, Table, Footer
  data/use-models.ts      fetch /api/models; loading | error | stale | ready
  table/
    columns.ts            column definitions as data: key, label, type, group, get(), format()
    Table.tsx  Row.tsx          table, row, and family title row
    group.ts                    splitName and groupModels (effort families)
    sort.ts  filter.ts  format.ts   pure; null always sorts last, formats to "–"
  components/
    CreatorLogo.tsx       logo from index.json, text fallback
    CreatorStrip.tsx      scrolling logo rail, creator filter
    Toolbar.tsx  Footer.tsx
  plots/
    registry.ts           plot registry (FrontierPlot registered)
    PlotSlot.tsx          collapsible charts section above the table
    FrontierPlot.tsx      interactive SVG scatter/frontier & creator landscape views
    stats.ts              pure Pareto frontier, scaling, and insight helpers
  compare/
    compare.ts            pure compare selection, normalization, radar, and verdict helpers
    CompareSection.tsx    dedicated compare section (2 default, 5 max)
  assets/logos/           from scripts/fetch-logos.mjs, plus index.json
  styles/                 tokens.css, base.css, table.css, plots.css, compare.css
scripts/fetch-logos.mjs   one-off logo fetch
```

- State is one signal-style store in `app.tsx` (query, creator, sort key and direction, selected id, visible column groups). No router, no state library.
- Columns drive the header, the cells, the sort and the toggles, so the optional Capabilities group is just columns with `group` set.
- Dependencies stay `preact` and `vite-plus`.

## Repo layout

Top-level files:

```
.env                 local secret, gitignored, mode 600 (ARTIFICIAL_ANALYSIS_API_KEY)
.env.example         variable name only
docs/openapi.yaml    AA spec snapshot (2026-12-02)
docs/sample-free-all.json   all 772 free-tier language model rows (real data, for offline dev)
public/_headers      security headers for Pages
functions/api/models.ts     Pages Function: KV cache + AA fetch + trim
scripts/fetch-logos.mjs     creator logos from AA -> src/assets/logos (61 logos with the hand-added three)
src/assets/logos/           logos + index.json
src/                 Preact app (runs with `bun run dev`; /api/models is served from the sample by vite.config.ts)
wrangler.toml        KV binding CACHE
AGENTS.md            this file
```

The earlier static-bake drafts (`scripts/refresh.mjs`, `public/index.html`, `public/data.json`, mock HTML and the Gemini prompt) were deleted on the user's request. The trim logic lives in `shared/trim.ts`.

## Working rules

1. Read `.env` only through shell sourcing or the dev tooling. Do not print or echo the key. Do not send it anywhere except AA's own API host.
2. Before any API call, remember the budget (100/day). Prefer the sample. Check `X-RateLimit-Remaining`.
3. Do exactly what was asked. Do not scaffold, build, or deploy without being asked.
4. Deploying (`wrangler pages deploy`, creating the Pages project `lmlite`, creating the KV namespace, setting the secret) needs the user's Cloudflare login. Ask before running it.
5. When the user decides on fields or design, update this file in the same change.

## Decisions log

- 2026-12-02: Fields as in the catalogue. Unscored models (611) are **dropped** from the payload. Time to first answer token is **not** shown. Media models are out of scope until the language table ships.
- 2026-12-02: Stack is Vite+ with Preact, Bun as package manager. Data comes from a Pages Function with a KV cache. **No cron and no local refresh.** This replaces the earlier static-bake plan.
- 2026-12-02: Design is Operate mode through the impeccable skill. **Direction E (Bars) chosen**, with a clean, no-filler interface, creator logos from AA (text fallback), and a reserved plot slot for later.
- 2026-12-02: Logos: the API has none, so `scripts/fetch-logos.mjs` reads AA's leaderboard page once and downloads them. Approved by the user. 58 of 61 creators found; the 3 missing (Databricks, OpenChat, Snowflake) have no scored models.
- 2026-12-02: Superseded drafts and old mocks deleted. Effort grouping added (default on). Missing logos found on the web are stored as SVG in `src/assets/logos`.
- 2026-12-02: `Cache $/1M` moved into always-visible columns (no separate toggle); `Released` moved to last column; mobile shows all columns via horizontal scroll; creator strip tooltip positioned above icons (with edge clamping) so touch fingers do not cover it.
- 2026-12-02: Added interactive SVG Charts suite (`FrontierPlot`: Value Frontier, Speed vs Intel, Latency vs Speed, Creator Landscape) and dedicated Compare section (default 2, up to 5 max, with radar profile, metric matrix, and takeaways). Organized into a top-bar mode switch (`Table` | `Charts` | `Compare`) with lazy-loaded views so initial table bundle stays compact.

## Open questions

- Light only for now; add a dark set later?
- Does Pages' build image support `vp build` with Bun? If not, build outside Pages.
- KV free-tier limits are fine for this load, but confirm the TTL (90 min) and the 15-minute retry guard.
- Later: media model tables; plots in the reserved slot (intelligence against price first).
