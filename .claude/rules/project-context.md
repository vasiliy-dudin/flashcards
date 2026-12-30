---
description: Core project context — what this project is, tech stack, architecture rules, and what not to touch
---
```md
# Project Context

## Status & Living Document Notice

This document was drafted **before development began**, based on pre-development
research and design decisions. It represents the best thinking available at that
point in time — not a final specification.

During development, the AI agent is expected to:

- Critically evaluate whether the decisions in this document are still accurate,
  optimal, and current.
- Proactively flag any section that appears outdated, suboptimal, technically
  problematic, or in conflict with better available options as of the current date.
- Suggest concrete alternatives when a documented decision should be reconsidered.
- Never blindly follow this document if doing so would lead to a worse outcome.

When the agent identifies such a case, it should say so explicitly before
proceeding — e.g.: *"The document recommends X, but as of 2026 Y is a better
choice because… — do you want to proceed with Y instead?"*

The developer makes the final call. Once a decision is revised, update this file.

***

## What This Is

AI-assisted flashcard PWA for learning English vocabulary — functionally similar to
Mochi Cards. No multi-user accounts. Cards belong to one user on one instance.

On card creation the server automatically:
1. Calls an LLM → generates a dictionary entry (transcription + 2–4 popular meanings) and one AI example sentence.
2. Calls a TTS service → generates a British-English pronunciation audio file,
   stores it on the server, and attaches the URL to the card.

***

## Architecture Overview

    Browser (Vue 3 PWA)
      └─ fetch() API calls
            │
            ▼
      Server (Node.js / Hono)
      ├─ GET/POST/PUT/DELETE /api/cards   → CRUD on cards
      ├─ POST /api/cards/:id/review       → schedules one review (FSRS) and logs it
      ├─ POST /api/cards/bulk-review      → applies queued offline reviews in time order
      ├─ POST /api/cards/:id/reset-progress → makes the card New again and logs the reset
      ├─ GET  /api/cards/new-introduced   → new cards started since a moment (daily limit)
      ├─ POST /api/cards/classify         → AI categories + auto-tags for up to 50 cards
      ├─ GET/PUT /api/settings            → settings shared by all devices
      ├─ GET/POST            /api/decks   → CRUD on decks
      ├─ GET                 /api/tags    → tags derived from cards, with counts
      ├─ DELETE /api/tags?name=…          → removes a tag and its nested tags from every card
      ├─ POST /api/generate-card-content      → calls LLM, returns { dictionary, aiExample }
      ├─ POST /api/generate-audio         → calls TTS, saves .mp3, returns { audioUrl }
      └─ static serving of saved audio files
            │
            ├─ SQLite (via better-sqlite3 + Drizzle ORM)
            │   cards / decks / tags / review_logs / app_settings tables
            │
            ▼
      External services (API keys live on server only, never in browser)
      ├─ LLM  : Gemini / Claude / OpenAI (configurable via env)
      └─ TTS  : Google Cloud TTS Neural2 en-GB  (primary, free tier)
                Azure Neural en-GB-RyanNeural    (fallback)

The frontend has NO TTS, AI, or storage modules — it only calls its own backend endpoints.
All card data lives in SQLite on the server; accessible from any device on the same instance.
Audio files are stored on the server filesystem (or object storage).

***

## Tech Stack

| Concern          | Choice                                             |
|------------------|----------------------------------------------------|
| Frontend         | Vue 3 (Composition API, SFCs)                      |
| UI kit           | Web Awesome 3 (`@awesome.me/webawesome`), Default theme |
| Icons            | Font Awesome Free (solid) in `public/icons`; Lucide line icons in `public/icons/outline` (sidebar) |
| Build / Dev      | Vite                                               |
| Tests            | Vitest (integrated with Vite config)               |
| Package manager  | pnpm — mandatory                                   |
| Server storage   | SQLite via better-sqlite3 + Drizzle ORM            |
| PWA              | Service Worker + Web App Manifest                  |
| Backend          | Node.js + Hono + @hono/node-server                 |
| LLM              | REST → Gemini: `GEMINI_MODEL` for dictionary entries, `GEMINI_CLASSIFY_MODEL` for categories and tags |
| TTS              | Google Cloud TTS Neural2 en-GB (primary)           |
| Scheduling       | ts-fsrs (FSRS-6), shared by server and client      |
| Language         | TypeScript                                         |

***

## Quality & Cost Constraints

All AI and TTS solutions MUST be:

- Free — free tiers are acceptable; paid plans are not required.
  - Google Cloud TTS: 1M Neural2 chars/month free.
  - Gemini Flash: generous free tier for text generation.
- High quality and current as of 2026.
- British English pronunciation — use en-GB voices only.
  Default voice: Google Cloud TTS Neural2 en-GB-Neural2-B.
  Output must sound natural, not robotic.

When the free quota is exhausted, the app must degrade gracefully:
show a clear message, do not crash, do not silently skip audio.

***

## Project Structure

    src/                          # Frontend (Vue 3)
      components/                 # Reusable UI: App* wrappers over Web Awesome
      │                           #   (AppButton, AppInput, AppTextarea, AppSelect, AppDialog,
      │                           #   MultiSelectDropdown), CardGrid, CardTable, DeckItem…
      │                           # CardListPage: the card list shared by every list view
      │                           #   (filters, Select all, bulk actions, grouping, detail)
      │                           # Sidebar*: sections of AppSidebar (search, decks, categories, tags)
      │                           # CardFilterControls, CardViewControls: its toolbar, in AppDrawer on phones
      │                           # ReviewCard, ReviewActions: the card and the buttons of the Review screen
      │                           # Settings*: sections of the Settings page (shared styles in styles/settings.scss)
      views/                      # Route-level: Inbox (the Review screen), Deck, Tag, Category, Untagged, Settings
      stores/                     # Pinia stores (cards, decks, tags, ui) — client cache
      composables/                # useReviewSession, useCardActions (one card), useBulkCardActions, useBulkClassify, useCardFilters, useIsMobile, usePageTitle…
      utils/                      # card-filters (search/tag/category/keyword), card-groups (by verb), reviewShortcut…
      lib/                        # offline store, sync, save-review, card-classification (single card), toast
      api/                        # Thin fetch wrappers → backend endpoints
      styles/                     # tokens.scss (app-only tokens), layout.scss, sidebar.scss, settings.scss
      web-awesome.ts              # Theme CSS, registered wa-* components, local icon library
      main.ts
      App.vue

    server/                       # Backend (Node.js)
      db/
        schema.ts                 # Drizzle table definitions (cards, decks, tags)
        index.ts                  # DB connection (better-sqlite3 + Drizzle)
        seed.ts                   # Dev fixtures inserted into SQLite
      routes/
        cards.ts                  # GET/POST/PUT/DELETE /api/cards
        decks.ts                  # GET/POST /api/decks
        tags.ts                   # GET /api/tags
        generate-card-content.ts
        generate-audio.ts
      services/
        llm.ts                    # Gemini client: dictionary entries and classification
        llmCall.ts                # One LLM call within the rate limit, daily cap and 55 s, with retries
        modelPause.ts             # Skips the classify model for 10 min after it was unavailable
        classify-prompt.ts        # Classification prompt, response schema and its type guard
        classifyCards.ts          # Rules + AI → categories, suggested tags, classifiedAt
        suggestedTags.ts          # Merges AI tags into the card's tags (max 2, existing spelling)
        tts.ts                    # TTS client (Google Cloud TTS)
      storage/
        audioStore.ts             # Save/serve audio files
      index.ts

    public/
      manifest.webmanifest
      icons/

    shared/                       # Code used by both server and client
      fsrs.ts                     # FSRS-6 scheduler on ts-fsrs: review, preview, reset log
      settings.ts                 # Shared settings: type, defaults, FSRS config
      categories.ts               # Word categories, normalization, category-like tag check
      category-rules.ts           # Rules: phrasal verbs, register labels, base verb of an expression
      category-rules-data.ts      # Verb list, irregular forms, particles, register markers

    vite.config.ts
    rules/
      project-context.md

***

## Application Structure & Features

### Left Navigation (Mochi-style)

Sections with nested items and card counts:

    Review           ← review queue (due cards across all decks)
    Decks
      └─ My Deck
    Categories       ← all five, always shown
      └─ Phrasal Verbs
           └─ get    ← verbs with 2+ cards, shown while the category is open
    Tags
      └─ Untagged    ← shown while any card has no tags
      └─ grammar
      └─ phrasal-verbs
           └─ motion

No count includes archived cards (the lists hide them by default): Review, decks, categories,
verbs, tags, Untagged, and the options of the list filters.

### Card Lists (Deck, Tag, Category, Untagged)

All list views are one component, `CardListPage`, given a different set of cards.

- Filter bar: text search (word and translation), archived, tags, categories (with "Not classified"), keyword.
  Keyword lists the words of multi-word cards found on 2+ cards: the leading verb in its base form,
  particles (up, out) and other words (time); articles, pronouns and object slots are left out.
  Filters of different kinds combine with AND, values inside one filter with OR.
- "Select all" selects every card the filters show; bulk actions work on the selection,
  including "Move to deck" and "Classify with AI".
- "Group by verb" splits the list into sections by the verb an expression starts with,
  largest first; verbs with one card and cards without a verb go to "Other".
- Two display modes: Grid and Table. Switchable via toolbar toggle.
  Architecture must allow adding more view types later without major refactor.
- On phones the search stays on the page; the other filters, sorting and view options open in a bottom
  drawer behind "Filters (n)". The selection toolbar keeps "Send to review" and "Delete", the rest is under "More".
- When filters hide every card, the page says so and offers "Clear filters".
- The word is a real button, so cards open from the keyboard in both views.
- Sorting in table view (word, created date, due date, interval).

### Review (Review Session, `InboxView`)

- Shows cards due by the end of the user's local day across all decks, in this order:
  learning steps due within 20 minutes, review cards (most overdue first), new cards up to the daily limit.
- The daily new-card limit counts new cards already started today (from the review log, all devices).
- One card at a time: front shown → user recalls → reveals back. Tags and categories appear only with the
  answer, because they can give it away.
- Keyboard: Space shows the answer, 1–4 grade it.
- Four response buttons: **Again / Hard / Good / Easy** (FSRS grades 1–4), each showing when the card would return.
- A card sent to a learning step (1m / 10m) or relearning step (10m) comes back in the same session.

### Scheduling Algorithm — FSRS

The app uses **FSRS-6** through the official **ts-fsrs** library (v6), with learning steps 1m, 10m
and relearning step 10m. Code lives in `shared/fsrs.ts` and runs on both sides:

- **Server is the source of truth.** The client sends only `{ reviewId, rating, reviewTime, timeZone }`;
  the server schedules with its stored settings, updates the card and writes `review_logs` in one transaction.
- **Client** uses the same code for interval hints on the buttons and for offline reviews,
  which are queued and rescheduled by the server on sync.
- A re-sent `reviewId` changes nothing. A review older than the card's last logged event
  (e.g. offline on another device) is logged but does not change the card.
- Progress reset makes the card New and logs a `Manual` (rating 0) entry with the state before.

**Why FSRS-6 and not FSRS-7 (ts-fsrs default):** FSRS-7 memory state (two stabilities) cannot be
converted from FSRS-6 without the full review history, which the app did not store before
`review_logs`. Plan: switch once enough history is logged; ts-fsrs `Reschedule.replay` accepts an
initial state, but it must already be in FSRS-7 form, so cards older than the log need an estimate.

**Cards from before FSRS state existed** (interval but no stability) are scheduled with
stability = last interval and difficulty 5.

**Parameters:** 21 FSRS-6 weights; defaults in `shared/settings.ts`. Train them on `review_logs`
once enough history exists (ts-fsrs optimizer guide).

### Settings

- **Shared (server, `app_settings` table):** target retention, FSRS parameters, max interval,
  fuzzing, retire cards, review in reverse, new cards per day, AI prompt.
  The first device to connect after the table appears seeds it with its own values.
- **Per device (localStorage):** theme, grid or table view, table columns (Categories off by default), show translation,
  auto-play audio.

### Tagging

- Cards can have multiple tags.
- Tags support hierarchy with / separator (e.g. grammar/tense/past).
- Tag tree visible in left navigation; clicking a tag filters the card view
  to that tag and its children.
- "Delete tag" in a tag's sidebar menu removes the tag and its children from every card,
  archived ones included, after a confirmation; the cards stay. Not available offline.

### Card Creation

The user fills in:
- **Word** (required)
- **Translation / Definition** (required — their own translation or meaning)
- **Examples** (optional — their own example sentences, one per line)
- **Tags** (optional — hierarchical, `/`-separated)
- **Deck** (the page's deck, otherwise the first one; hidden while there are no decks)
- **Add to review** (on by default; off saves the card without scheduling it)

A toast confirms the save and names the deck.

The edit dialog has the same deck field; a card without a deck shows "No deck" there until one is picked.

On submit the frontend:
1. Calls `POST /api/cards` with the user fields and a New FSRS state → the server saves the card
   and starts audio generation in the background.
2. Calls `POST /api/cards/:id/generate-content` in the background → the server generates and
   saves the dictionary entry and AI example; the client only refreshes its cache.
3. Calls `POST /api/cards/classify` for the card in the background → AI categories and tags
   (see Word Categories and Auto-tags).
3. User-provided fields (`definition`, `examples`) are **never overwritten** by AI output.

### Card Data Model

| Field | Source | User-editable |
|-------|--------|---------------|
| `word` | User | Yes |
| `definition` | User (translation) | Yes |
| `examples` | User (own sentences) | Yes |
| `dictionary` | LLM (`{ transcription: string; meanings: string[] }`) | No |
| `aiExample` | LLM (one sentence) | No |
| `audioUrl` | TTS | No |
| `tags` | User; AI may add up to 2 | Yes |
| `categories` | Rules + AI (`WordCategory[]`, never empty) | Yes (sets `classifiedAt`) |
| `classifiedAt` | Set by AI classification or a manual category edit; null = not classified | No |
| `state` (0 New, 1 Learning, 2 Review, 3 Relearning) | FSRS scheduler | No |
| `dueAt`, `lastReviewAt` (ISO timestamps) | FSRS scheduler | No |
| `stability`, `difficulty`, `reps`, `lapses`, `scheduledDays`, `learningStep` | FSRS scheduler | No |
| `interval`, `dueDate` | Legacy mirror of the FSRS state; to be removed once nothing reads them | No |

`review_logs` holds one row per review (ts-fsrs revlog shape: card state before + rating + time).
It is never deleted with the card, so history survives for replay and parameter training.

### Word Categories and Auto-tags

Every card has one or more categories: General, Idioms & Expressions, Phrasal Verbs, Formal, Informal.
General is set only when no other applies. Categories describe the learner's own translation
(`definition`), not the AI dictionary.

They come from rules first and AI only where rules cannot decide:

| Category | Decided by |
|---|---|
| Phrasal Verbs | Rule: a known verb followed only by particles and object slots (sb, sth, one's…). AI only when the first word is not a known verb ("rifle through", "hard up") |
| Idioms & Expressions | AI, and only for multi-word items that are not phrasal verbs |
| Formal / Informal | Rule: a register label in brackets in the translation ("(разг.)", "(формально)"); otherwise AI |
| General | Computed when nothing else applies |

- **On creation** the server sets the rule categories; the client then classifies the card with AI
  in the background. The same AI request suggests topic tags.
- **`classifiedAt`** is null until AI or the user has set the categories. Bulk "Classify with AI"
  sends only such cards (6 per request, one AI call, so a slow model stays under the 60 s nginx timeout) and stops at the first AI failure, e.g. the daily limit.
  "Reclassify with AI" (card menu, or bulk after a confirmation) always runs and overwrites the categories,
  manual edits included. If a request's response is lost, the client reads the cards back to see what was saved.
- **A manual category edit** (checkboxes in the edit dialog) sets `classifiedAt`, so bulk
  classification keeps it. Editing the word or translation does not reclassify the card.
- **Auto-tags:** at most 2, usually 1, and none when the word has no clear topic. Existing tags are
  preferred and keep their spelling; new ones follow the existing style (`Title-Case-hyphen`).
  The user's tags are never removed. Tags that name a category (Idiom, Phrasal-verb/…, formal)
  are not offered to AI and never added.
- **Verb grouping:** the base verb of an expression ("had a laugh" → have) is computed by rule on the
  fly and not stored. It drives "Group by verb" and the verbs in the sidebar;
  a sidebar verb opens the category with that verb selected in the Keyword filter.
- Classification uses `GEMINI_CLASSIFY_MODEL` with thinking level `low` and the default temperature
  (Gemini 3 thinks long by default and advises against low temperatures); it needs a Gemini 3+ model.
  When that model is overloaded or does not answer in 20 s, the retry and the next 10 minutes use `GEMINI_MODEL`.
  The AI prompt from Settings is not applied to it. Card ids never reach the model: items are numbered within the request.

### Tags (future)

Tags will use a combobox with autocomplete: typing filters existing tags, selecting
confirms, and entering a non-existing name creates it. Hierarchy via `/` is already
supported in the data model. Combobox UI is planned for a future release.

### Import / Export

Planned for a future release. Design the card data model with portability in mind
(clean JSON schema) from the start. Do not implement now.

***

## UI Conventions (Web Awesome)

- Build UI from Web Awesome components; use the `App*` wrappers where one exists
  (they give typed `v-model`/`change` — `v-model` directly on `wa-*` is unreliable in Vue).
- Register every new `wa-*` component in `src/web-awesome.ts` (explicit imports, no autoloader).
- Style only with `--wa-*` tokens (color, space, font, radius, shadow, border, transition).
  No px, hex or `color-mix` in components; app-only values live named in `styles/tokens.scss`.
- Sizes by context: `s` in toolbars, filters, tables and card previews; `m` in dialogs, forms,
  settings, login and review. On phones all controls get a 44px minimum (`styles/layout.scss`).
- Icons: `<wa-icon name="…">` from `public/icons` (Font Awesome Free solid, downloaded once —
  the default library would load from a CDN and break offline). Sidebar navigation uses line icons:
  `<wa-icon library="outline" name="…">` from `public/icons/outline` (Lucide). Icon-only buttons need `label`.
- Dialogs go through `AppDialog`. `wa-hide`/`wa-after-hide` bubble from nested dropdowns and
  dialogs, so only handle events whose target is the element itself.
- `wa-dropdown` is `display: contents`: position or hide it through a wrapper element.

***

## Mandatory Rules

### Package manager
- Always use pnpm. Never npm, yarn, or bun.
- Enforce with "packageManager": "pnpm@x.x.x" in package.json.

### Versions
- Use latest stable versions of all packages at the time of installation.

### Adding / updating dependencies
- Before adding or upgrading any dependency, check for peer-dependency conflicts.
- If a conflict exists — stop, report it explicitly (package, version ranges,
  proposed resolution) — do not silently accept warnings or proceed without
  reporting.

### Commands

    pnpm dev        # Vite dev server (frontend)
    pnpm build      # Vite production build
    pnpm preview    # Vite preview server
    pnpm test       # Vitest watch
    pnpm test:run   # Vitest single run (CI)

### Testing
- Run tests after every non-trivial change. No exceptions.
- Use Vitest with jsdom or happy-dom for component tests.
- Share Vite config with Vitest via the test block in vite.config.ts.
- On failure: report which tests failed, the error, and the fix before moving on.

### Vite is the only build tool
No parallel bundlers. Vite handles dev, build, and preview.

***

## context7 MCP

- Use context7 MCP to resolve library documentation and API references.
- Query context7 before guessing at library APIs or version-specific behavior.
- Keep rules/project-context.md in the active MCP context for every session.
```