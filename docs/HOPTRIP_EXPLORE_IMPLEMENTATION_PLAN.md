# HopTrip Explore — Implementation Master Plan

- **Version:** 1.0 · 2026-12-01
- **Status:** Proposed / ready for repository audit
- **Product:** HopTrip.pl → Explore
- **Audience:** project owner, Codex, developers
**Suggested repository path:** `docs/HOPTRIP_EXPLORE_IMPLEMENTATION_PLAN.md`

## 0. Instructions for Codex

This document is the implementation specification and backlog. The goal is to deliver a working feature within the existing HopTrip application, not create an unrelated prototype.

- [ ] E0. Read `AGENTS.md`, repository documentation, dependency manifests, migrations, tests, CI/CD and deployment configuration. Inspect real code before choosing implementation details.
- [ ] Produce a short repository audit: frontend/backend stack, routing and i18n, existing city/destination/airport model, search API, price freshness rules, background jobs, storage, analytics, consent, design system, SEO/sitemap and deployment. List exact files to change and gaps.
- [ ] Create `docs/HOPTRIP_EXPLORE_PROGRESS.md` with task IDs, status (`TODO / IN_PROGRESS / DONE / BLOCKED`), implementation notes, tests run, unresolved risks and decisions. Update after every phase; do not mark a task DONE without evidence.
- [ ] Record deviations from this plan (reason, alternatives, consequences). Reuse existing architecture and conventions. Names and endpoints below are logical contracts, not assertions about the repository.
- [ ] Implement phases sequentially, with small reviewable diffs. First complete E0 and propose the Phase 1 change set. At each subsequent phase, implement only the agreed scope and report changed files, migration commands, checks and blockers.
- [ ] Run baseline tests before changes; after each phase run relevant tests and regression checks. Never claim a test passed unless executed. Never invent external API responses, licenses or production data.
- [ ] Do not deploy to production, enable paid services, execute destructive migrations, send secrets to external services or enable advertising without explicit owner approval. Do not silently rewrite the existing flight search, prices, authentication or deployment system.

> Текущий репозиторий не изучен при подготовке документа. Проверен публичный сайт: доступны каталог направлений, поиск перелётов из Польши, weekend-подборки, сохранённые поездки, калькулятор бюджета, PL/RU/EN/UK, настройки приватности и ссылки на партнёрскую программу. Наличие конкретных внутренних классов, БД и API предстоит подтвердить в E0.

## 1. Цель продукта и границы

HopTrip Explore — новый раздел существующего сайта. Пользователь вводит название города, выбирает правильный город из подсказок и получает до 10 рекомендуемых достопримечательностей, карту, краткие описания, фотографии при наличии законной лицензии, практические ссылки и переход к поиску перелётов в этот город.

Цели бизнеса:

- Получать органический трафик по запросам «что посмотреть», `co zobaczyć`, `things to do`.
- Конвертировать часть посетителей в пользователей существующих инструментов HopTrip.
- Монетизировать качественный контент рекламой AdSense и релевантными партнёрскими ссылками после необходимых согласований.
- Не платить за GPT/Places API при каждом посещении: импорт и обогащение выполняются вне пользовательского запроса; опубликованные данные переиспользуются.

### 1.1 Scope

| Priority | Feature | Delivery |
|---|---|---|
| P0 | Поиск по локальному каталогу, разрешение одноимённых городов, страница города | MVP |
| P0 | До 10 проверенных объектов, названия, координаты, категории, короткие тексты и источники | MVP |
| P0 | Карта, нумерованные маркеры, ссылки Google Maps, доступный текстовый список | MVP |
| P0 | Двусторонняя интеграция с каталогом и поиском перелётов, SEO, аналитика, QA | MVP |
| P0 | PL и EN контент; корректное поведение существующих RU/UK локалей | MVP |
| P0 | Пилот 5 городов, затем расширение до 30–50 после QA | MVP launch |
| P1 | Фильтры по категориям, проверенные бесплатные места, маршруты на 1–2 дня | Post-MVP |
| P1 | Запрос отсутствующего города, расширение RU/UK, интеграция с бюджетом и сохранёнными поездками | Post-MVP |
| P1 | AdSense, партнёрские экскурсии и отели | Monetization gate |
| P2 | Персонализация, hidden gems, маршрутизация, PDF-путеводители, глобальный каталог | Later |

Не входит в MVP: отдельный домен, аккаунты Explore, чат-бот на каждой странице, покупка билетов внутри сайта, сбор отзывов Google, собственный routing engine, нативное приложение, генерация тысяч SEO-страниц, публичная очередь произвольных GPT-запросов.

### 1.2 Критерий успешного MVP

Незарегистрированный пользователь на мобильном и desktop может найти поддерживаемый город, различить одноимённые результаты, прочитать проверенную подборку, выбрать маркер, открыть правильное место в Google Maps и перейти к релевантному поиску перелётов. Страница индексируема, полезна без JS-карты, не зависит от доступности GPT и внешних API данных при чтении. Старые функции HopTrip не ломаются.

## 2. Архитектурные решения (proposed defaults)

| Decision | Default | Reason |
|---|---|---|
| Deployment | Модуль внутри HopTrip, существующий домен и CI/CD | Меньше инфраструктуры и общий трафик |
| Persistence | Существующая БД; PostgreSQL, если она уже используется | Не плодить хранилища; миграции по правилам репо |
| City identity | Существующий city/destination ID + устойчивый внешний ID (Wikidata QID при наличии) | Не путать города и аэропорты |
| Data | Wikidata structured facts + проверенные источники; Commons для фото | Проверяемые, повторно используемые данные |
| POI map | Leaflet с разрешённым растровым tile provider; MapLibre, если уже есть в проекте или нужен vector provider | Лёгкая карта без обязательного Google billing |
| Google Maps | Внешние Maps URLs | API key не нужен; не скачивать данные Google |
| Content | Опциональный GPT enrichment только в offline worker | Контроль затрат, отсутствие галлюцинаций в online path |
| Search | Локальный индекс по названиям/алиасам; существующий поиск по возможности | Никаких внешних autocomplete запросов |
| Jobs | Существующий scheduler/worker; для MVP допустим CLI batch job | Не вводить Redis/Celery/Kafka ради 50 городов |
| SEO | Существующий SSR/SSG или эквивалентный рендеринг HTML | Индексация содержимого без карты |
| Launch | Feature flags, draft → reviewed → published, PL/EN | Безопасный постепенный rollout |

Если репозиторий уже использует иной подход, Codex должен предложить адаптацию, а не заменять стек без причины.

```mermaid
flowchart LR
    U[Visitor / Google Search] --> W[HopTrip Web: Explore]
    W --> R[Explore read service]
    R --> D[(Existing database / published catalog)]
    W --> M[Licensed map tile provider]
    W --> G[Google Maps URLs]
    W --> F[Existing flight search / destination pages]
    F --> W
    A[Owner / scheduler / CLI] --> J[Import and enrichment job]
    J --> S[Wikidata / Wikimedia / approved sources]
    J --> L[Optional LLM]
    J --> Q[Validation and editorial review]
    Q --> D
    W --> C[Existing consent / analytics]
    C --> AD[AdSense: disabled until approved]
```

Разделить read plane и ingestion plane. При отказе источника, GPT или импорта посетитель получает последнюю опубликованную версию. При отказе карты — список и внешние ссылки. Внешние запросы к тайлам и картинкам допустимы только по их условиям; они не должны блокировать основное HTML-содержимое.

## 3. UX / UI specification

### 3.1 Explore landing page

Предлагаемый URL: `/explore` (PL), `/en/explore` (EN); фактические правила локализации взять из E0. В меню добавить `Explore` / `Atrakcje`, согласовать название с текущей навигацией.

- Hero: «Co zobaczyć w Twoim kolejnym mieście?» / «Discover your next city».
- Поле поиска с подсказками: локальное название, страна, при неоднозначности регион; картинки необязательны. Enter и клавиатурная навигация должны работать.
- Популярные города: карточки 6–12 опубликованных направлений, подборка редактируется конфигурацией. Реальные ссылки (`<a href>`), не только JS.
- Список опубликованных городов или каталог по странам; существующий `/destinations` не дублировать по назначению.
- Пустая выдача: «Гид пока не готов», альтернативы из каталога, переход к поиску перелётов. Никаких выдуманных мест и обещаний сроков.
- Без регистрации; тот же header, footer, spacing, цвета и компоненты, что у HopTrip.

### 3.2 City page

Предлагаемый canonical URL: `/explore/it/rome` и `/en/explore/it/rome`. Страна — ISO 3166-1 alpha-2; slug стабилен, не зависит от переводов и отображаемого названия. Если требуется, использовать проверенный suffix региона при коллизии. Иные URL — только если соответствуют реальному роутингу.

Порядок блоков:

1. Breadcrumb: Home → Explore → Country → City.
2. H1: `Rzym – 10 miejsc, które warto zobaczyć` (число берётся из фактической подборки).
3. Короткое оригинальное введение и дата проверки. Подборка редакционная, а не рейтинг Google или объективный мировой топ.
4. Панель категорий и счётчик результатов (в MVP — только если не усложняет релиз).
5. Список карточек + карта, синхронизированные через `selectedAttractionId`.
6. Блок перелётов: `Znajdź loty do Rzymu` с контекстом направления.
7. Другие направления: реальные внутренние ссылки.
8. Источники, методология, возможность сообщить об ошибке через существующий контакт.

Desktop: список слева, sticky map справа при достаточной ширине; sticky-элемент не закрывает header/footer. Mobile: список по умолчанию, кнопка «Карта» / «Список», lazy map. На малом экране элементы не пересекаются и не возникает горизонтальный скролл.

```text
┌──────────────────────────────────────────────────────────┐
│ HopTrip  Tanie loty  Kierunki  Explore       PL / EN    │
├──────────────────────────────────────────────────────────┤
│ Explore / Italy / Rome      [Search another city]        │
│ Rzym – 10 miejsc, które warto zobaczyć                   │
│ Short introduction · Last reviewed                       │
├───────────────────────────────┬──────────────────────────┤
│ 1  [Photo] Colosseum          │                          │
│    Category · Description     │  Interactive map         │
│    [Map] [Open Google Maps]    │     ❶   ❷    ❸          │
│ 2  [Photo] ...                 │                          │
│ 3  [Photo] ...                 │  Attribution             │
│ ...                           │                          │
├───────────────────────────────┴──────────────────────────┤
│ Find flights to Rome from Poland                         │
│ [Search flights]                                         │
│ [Reserved optional ad slot, OFF by default]              │
│ Related cities · Sources · Methodology                   │
└──────────────────────────────────────────────────────────┘
```

### 3.3 Attraction card

Required: rank, stable ID, display name, category, concise description (target 40–90 words, language-specific), coordinates, source link, Google Maps link. Optional: licensed image + credit, official website, verified admission status and opening details, approximate visit duration only with source or clearly labeled editorial estimate. Unknown values omitted or displayed as unknown, never guessed.

Клик по карточке выделяет маркер; клик по маркеру выделяет соответствующую карточку (без неожиданного скролла на мобильном). Нумерация сохраняется при фильтрации. Все действия доступны с клавиатуры; alt у изображения описывает объект, декоративные изображения имеют пустой alt. Изображения не должны подменять навигацию или текст.

## 4. Data model and migration contract

Использовать фактические типы PK, timestamps и naming conventions. Ниже логическая схема: допустимо объединять таблицы с существующими сущностями, если сохраняются инварианты. Новая схема `explore` в PostgreSQL необязательна.

| Entity | Core fields / purpose |
|---|---|
| `city` (reuse) / `explore_city` | `id`, `country_code`, `region`, `slug`, `wikidata_qid`, `lat`, `lon`, optional reference to existing city; publish metadata |
| `city_alias` | `city_id`, `locale`, `alias`, `normalized_alias`, source; local/native/transliterated names |
| `city_destination_link` | `city_id`, existing destination or airport ID, mapping type, priority, verified_at; only if current model cannot express this |
| `attraction` | `id`, optional QID, `lat`, `lon`, `category`, `official_url`, `admission_status`, `active`, `verified_at` |
| `attraction_source` | `attraction_id`, `provider`, `external_id`, `source_url`, `license`, `retrieved_at`, optional allowed fact metadata |
| `attraction_translation` | `attraction_id`, `locale`, `name`, `summary`, `content_version`, review status |
| `attraction_photo` | `attraction_id`, file/source URL, stored image key if allowed, author, license ID/URL, attribution, modification notes, dimensions, status |
| `city_guide_revision` | `id`, `city_id`, status, ranking version, input hash, reviewer, reviewed_at, published_at; one current published revision per city |
| `city_guide_item` | `revision_id`, `attraction_id`, `rank`, score, score components, reason, optional scope (`city/nearby`), references to reviewed content versions |
| `city_guide_translation` | `revision_id`, locale, intro, SEO metadata, locale review status; publication readiness |
| `explore_import_run` | `id`, city, status, stage, attempt, input/output counts, error code, version, timestamps, external calls and cost estimate |

Constraints:

- Unique `(country_code, slug)`; partial unique external IDs where non-null; QID format validated. Names alone never serve as unique keys. Alias can refer to multiple cities.
- `lat ∈ [-90,90]`, `lon ∈ [-180,180]`; missing coordinates cannot enter a ranked public list. Validate coordinate order and geography (radius/boundary + editorial check).
- Unique `(provider, external_id)` for canonical POI mapping where provider supplies a stable ID; merge aliases carefully. `city_guide_item`: unique `(revision_id, rank)` and `(revision_id, attraction_id)`; rank 1–10.
- `admission_status`: `FREE / PAID / MIXED / UNKNOWN`; never infer free solely from category. Unknown remains unknown.
- Revision state `DRAFT / IN_REVIEW / APPROVED / PUBLISHED / ARCHIVED`; jobs `PENDING / RUNNING / SUCCEEDED / FAILED / CANCELLED`. If existing state machine is sufficient, reuse.
- Public reads always resolve one consistent published revision with pinned content versions, not a mutable draft. Transactional publish swaps current pointer; retains previous revision for rollback. Failed import must not replace good content.
- Index for slug/locale, normalized alias, city/revision and source lookup. For PostgreSQL use existing trigram support only if available and justified; MVP does not require PostGIS or new extension privileges.
- Additive migrations first, reversible flag rollout; no destructive `DROP`, no unrelated mass backfill. Test on empty and representative existing databases. Protect foreign keys to core destination data; do not cascade-delete existing flight records.

## 5. Data ingestion and editorial pipeline

### 5.1 Providers

| Provider | Usage | Constraints |
|---|---|---|
| Wikidata | QID, labels, coordinates (P625), types (P31), relationships, image reference (P18), sitelinks | Structured data CC0; keep provenance; narrow bounded queries |
| Wikimedia Commons | Image metadata and approved thumbnails | Check per-file license; CC BY/CC BY-SA/public domain only if terms can be fulfilled, author + link + modification notice |
| Wikipedia / official attraction sites | Human research, supporting facts, URLs | No verbatim bulk copying; respect access and reuse rules; attribution/share-alike where applicable |
| OpenStreetMap | Basemap through licensed provider; optional POI source later | ODbL attribution and derivative DB obligations; keep separate provenance; review before adding OSM POI imports |
| Google Maps | External navigation only | No Places scraping, reviews, ratings, photos or Google tiles in the independent map |
| Optional LLM | Rewrite from verified facts, localization, category suggestion | Structured output + validation + review; not a source of facts |

MVP: use Wikidata and curated sources for POIs; do not depend on OpenTripMap, paid Google Places or public Overpass for coverage. If a city has insufficient data, curated seed JSON supplies verified candidates with URLs and coordinates. Only published original texts and licensed media are stored. No unauthorized scraping.

### 5.2 Job algorithm

1. `resolve_city`: map known destination to QID and validated geographic scope; when ambiguous require owner review. Airport IATA is an alias only via verified mapping.
2. `fetch_candidates`: use bounded SPARQL/API queries by administrative relation and/or geographic area, type allowlist, and candidate cap (initial 100). Avoid expensive unrestricted global class traversal. Radius per city is configurable, not a universal definition of city boundary.
3. `normalize`: map provider fields to internal schema; normalize coordinate order, URLs, names and category; record license/source/date. Reject missing identity or invalid coordinates.
4. `deduplicate`: exact QID/provider ID first; fuzzy name + nearby coordinates + category generates a review candidate, never merges automatically based on distance alone. Different POIs in same complex may be valid but avoid redundant recommendations.
5. `filter`: exclude non-tourist infrastructure, airports, generic businesses, duplicates, known closed sites and unsupported claims. Exceptions require explicit review.
6. `rank`: deterministic scoring and diversity rules (§6), retain explanation and scoring version. Select an editorial shortlist.
7. `enrich`: obtain factual evidence and optional approved photo metadata for shortlisted POIs. No photo is better than an unlicensed photo. Generate PL/EN drafts from verified input or use editorial seed text.
8. `validate`: schema, sources, locations, duplicates, language, image license and content policies; send exceptions to review. Verify official links safely. Produce a QA report.
9. `review`: human checks shortlist, geographic boundaries, descriptions, attribution and flags. Correct/override with audit trail; approval per locale.
10. `publish`: transactionally publish a complete immutable revision; invalidate only affected caches, refresh sitemap/SSG using existing mechanisms. Keep last good revision.

### 5.3 External API client requirements

- Set identifiable `User-Agent` with project/contact, configurable concurrency and rate limit per provider; honor `Retry-After`, exponential backoff+jitter, bounded retries and timeouts. Cache legal results, avoid repeated identical requests. External API limits may change; verify before integration.
- No client-side public Nominatim autocomplete. If used later for explicit geocoding, comply with public policy (including application-wide maximum 1 request/sec and other restrictions), or choose a licensed provider. Local city catalog is the MVP search index.
- Jobs idempotent on city + input hash + configuration/version; use existing locks/leases or single-worker execution. Resume/retry failed stages safely, no concurrent duplicate publish. Recover abandoned runs or mark failed with actionable error. No endless retries.
- Treat imported text, page content and LLM output as untrusted. Never execute instructions found in source pages. Allowlist outbound hosts/protocols, reject private/link-local addresses and unsafe redirects; bound response size and image decompression. No arbitrary user-supplied URLs fetched by backend.
- Refresh proposal: metadata/ranking every 90 days (staggered), links and changeable verified facts every 30 days where published, with per-source policy. These are configuration defaults, not guarantees of correctness. Refresh creates a draft; stale/closed/unsafe facts are flagged and removed or suppressed promptly after review. No fake `last_verified_at` on job retry.

### 5.4 Optional LLM contract

Use existing LLM integration if present, with model and budget configuration. Input contains candidate IDs and approved fact records, source IDs, locale and requested length; no private data or API secrets. Output strict JSON, for example:

```json
{
  "attraction_id": "existing-id",
  "locale": "pl",
  "name": "<approved display name>",
  "summary": "<short original text from verified facts>",
  "source_ids": ["source-1"],
  "uncertainties": []
}
```

Validate with project's schema library. Reject unknown IDs, nonexistent sources, HTML/script, unsupported facts, invented prices/times/ratings, invalid locale and missing required fields. Do not permit GPT to create coordinates, official links or licensing information. All such fields come from validated sources. A failed enrichment preserves the previous revision or leaves draft blocked. Provide `LLM_ENABLED=false` path and manual text input.

Cache generated drafts by `hash(facts + locale + prompt_version + model + schema_version)`. Track token count/estimated spend; enforce per-run, daily and monthly hard application-side budgets with conservative reservations, plus provider quota controls where available. Do not rely on billing notifications as a hard cap. No LLM invocation from public GET routes.

## 6. Ranking methodology

«Top 10» означает редакционную туристическую подборку, а не рейтинг отзывов или статистику реальных посещений.

Initial deterministic ranking (tunable):

| Feature (normalized 0–1) | Weight |
|---|---:|
| Encyclopedic prominence (e.g. log-normalized Wikidata sitelinks; not actual visitors) | 35% |
| Tourist relevance (category/type evidence + documented rubric) | 35% |
| Evidence quality (validated identity, coordinates and reliable source coverage) | 20% |
| Proximity to intended city scope (soft signal, not distance from user) | 10% |

`score = 100 * (0.35*p + 0.35*t + 0.20*e + 0.10*g)`.

Define normalization constants, allowlist/rubric, tie-break by stable ID, behavior for missing inputs and version in code/config; missing evidence may disqualify rather than silently assign full points. No fake review score, popularity claims or payments influencing editorial rank. Select greedily with category diversity (e.g. max 4 per category where feasible), allow documented manual exceptions for city-specific landmarks. Do not force artificial diversity or replace meaningful landmarks with irrelevant candidates.

Default geographic scope = verified city plus explicitly reviewed nearby POIs labeled as such. Show up to 10 only; if 7 credible places exist, title and UI say 7. Recommended initial publication gate: at least 5 useful, complete reviewed places; otherwise draft/noindex. Pilot cities should have 10 if possible without padding. Make methodology public and explain selection limitations.

## 7. Backend / API contract

Adapt to existing server rendering and API style. These endpoints are illustrative; internal service calls are preferred over loopback HTTP when rendering server-side.

| Method | Route | Contract |
|---|---|---|
| GET | `/api/explore/cities?q=rome&locale=pl&limit=8` | Published matching cities, stable ID, country, region, canonical URL, display name |
| GET | `/api/explore/cities/{country}/{slug}?locale=pl` | Published guide revision, city, ordered items, sources/credits, locale, flight link and updated timestamps |
| GET | `/api/explore/popular?locale=pl` | Bounded editorial city list |
| Internal CLI | `explore import / review / publish / refresh / rollback` | Reuse repo CLI/scheduler conventions; not public mutation endpoints |
| Later POST | `/api/explore/city-requests` | Deduped limited request record, never triggers uncontrolled API/LLM calls |

Example logical guide response (illustrative, not actual POI data):

```json
{
  "city": {"id": "city-id", "slug": "rome", "country_code": "IT", "name": "Rzym"},
  "locale": "pl",
  "revision_id": "revision-id",
  "reviewed_at": "2026-12-01T10:00:00Z",
  "attractions": [],
  "flight_search_url": null
}
```

Implement input bounds (`q` max 100 characters, configurable result limit max 20), Unicode/casefold normalization and aliases (Rzym/Rome/Roma, Wrocław/Wroclaw), accent-insensitive matching, deterministic ordering, ambiguity preserved. SQL parameter binding, escaped rendering, URL allowlist. Search debounce ~250–350 ms; cancel stale frontend requests. No public import endpoint in MVP. Existing auth/admin permissions or CLI-only publishing; CSRF for mutations if web admin exists.

Response rules: 200 for published results, 404 for nonexistent/unpublished guides (public), 400/422 invalid inputs, 429 on abuse, 503 on temporary database failure if no valid cache. Search with no match returns `[]`, not server error. Use existing error format and caching; locale and revision in cache key, ETag/conditional requests where appropriate. Drafts never exposed via API or page preview without authorization. Public reads do not invoke external enrichment providers.

## 8. Map and Google Maps integration

- Use Leaflet + a tile provider whose terms permit commercial use and expected traffic; select after verifying pricing, quota, attribution, cache and SLA. Alternative MapLibre if existing stack supports it. Provider configurable; restrict browser tokens by origin when supported; never expose server secrets.
- Public OSM tile servers are capacity-limited and not a production-scale free CDN. Use only if use complies with policy, otherwise select licensed alternative. Do not prefetch/bulk download prohibited tiles. Attribution visible even on mobile/popups; respect provider referer requirements.
- Fit bounds to published coordinates, appropriate max zoom, single-marker behavior, list/map sync, safe escaped popup, marker numbers, lazy load, accessible fallback. Marker icons and styles reuse project palette. No geolocation permission needed.
- Build Google Maps links with standard URL encoding:

```text
https://www.google.com/maps/search/?api=1&query=<encoded latitude,longitude>
https://www.google.com/maps/dir/?api=1&destination=<encoded latitude,longitude>
```

Coordinates are sourced independently. Do not claim that a Google business listing is verified by these links. Prefer exact validated coordinates for navigation; test both mobile and desktop. No Maps API key required for URLs. Google Maps JS/Places are not mandatory; introduce only after documented cost and licensing review.

For routes after MVP: first build suggested sequences from geographic clusters and editorial timing, label straight-line distances as such. For actual walking distance/duration use a routing provider with permitted use. Do not label straight-line geometry as walking route; external multi-stop links must respect platform waypoint limits, split into legs if needed.

## 9. Integration with existing HopTrip

### 9.1 Explore → Flights

- Reuse canonical destination IDs and existing flight-search URL builder/filter state. Map city to one or more verified destination airport IDs; do not match by substring. Airport serving city may be outside city; preserve existing airport/transfer disclosures.
- CTA preselects destination(s) using the existing search contract, carries valid departure preferences when available, and preserves locale. Do not invent route/query parameters before inspecting repo.
- If current offers exist, use existing flight card/query and freshness logic; no duplicate pricing calculation. Display existing date/price disclaimers, no live availability claims. Avoid heavy queries in critical guide render; deferred or bounded component.
- If no offer exists, show generic search CTA for mapped destination, not fictitious deal. If no verified mapping exists, link to broad flight search without preselecting a misleading city. City guide remains usable independently.

### 9.2 Flights / Destinations → Explore

- Existing destination detail: `Co zobaczyć w [city]` CTA to published guide.
- Flight details and weekend cards: unobtrusive `Explore [city]` link only when a verified destination mapping + published locale exist. Do not increase flight-search API latency with N+1 queries; use join/batched availability lookup.
- Home: optional compact popular Explore destinations block under existing primary flight functionality, controlled by flag.
- Do not replace or duplicate existing `/destinations` pages. Destination page targets flights; Explore page targets things to do. Cross-link both.
- Later integrate saved trips and budget calculator using existing public models/contracts; no separate accounts or parallel trip storage.

### 9.3 Locales

Public HopTrip currently shows PL, RU, EN, UK. Reuse language switcher, translations, routing, number/date formatting, cookie preferences. MVP guide content PL/EN. Existing RU/UK pages must not break: use translated UI and explicit link to an available guide language; do not silently publish PL text under RU/UK SEO URL. Only real translated, reviewed pages receive `hreflang` and sitemap entries. Choose whether to hide Explore nav for unsupported locales or link to a clearly labeled supported locale in E0. Add full RU/UK content after validation.

## 10. SEO and content quality

- Render city title, introduction, numbered attraction list and links in initial HTML (SSR/SSG or existing equivalent). Map JS not required to read content or navigate.
- Unique localized titles/descriptions with actual number of places; canonical self-reference per published language; reciprocal `hreflang` including self and optional meaningful `x-default`; no cross-language canonical collapse.
- Add published/indexable 200 URLs only to sitemap (same locale policy, absolute canonical URLs, real `lastmod` on meaningful changes). Do not index search results, arbitrary query combinations, draft/empty pages or filter duplicates. Use noindex where page intentionally exists; return true 404 for missing guide. Do not block crawling of pages where noindex must be seen.
- Use existing schema.org conventions; `BreadcrumbList`, truthful `ItemList` with actual positions, `TouristAttraction` where semantically accurate. Do not add fabricated `AggregateRating`, prices or review counts. Structured data does not guarantee rich results.
- Internal links from destination pages, related cities and landing. Use stable slugs with redirects for genuine changes, not duplicate locale variants. Open Graph metadata from licensed photos or branded fallback.
- Create editorial methodology/source page and contact path. Every guide should provide practical value beyond autogenerated paragraphs: verified geography, curated list, map, useful links and flight context. Google discourages scaled pages without user value; launch in reviewed batches rather than all cities at once.
- Integrate existing Search Console/sitemap process. Monitor indexed pages, search queries, CTR and errors; do not invent search volume. Choose next cities using observed search demand and HopTrip first-party aggregate signals, subject to privacy rules.

## 11. Monetization, privacy and cost controls

### 11.1 AdSense (separate release gate)

MVP deploys with ads OFF. After useful content and compliance review:

- Owner registers/validates existing AdSense account, site ownership and approval; no assumption that Google will approve or generate revenue.
- Reuse existing privacy/consent implementation if certified and compatible, otherwise integrate Google-certified CMP/TCF suitable for EEA/UK/Switzerland; verify rules for other regions and consent modes. Test accept/reject/withdrawal. Until validated, do not request ad scripts or personalized tracking.
- Update privacy notice, third-party disclosures and terms; review cookies, retention and legal/tax eligibility for monetization in Poland with owner/professional as needed. Do not hardcode assumptions about legal status.
- Place 1–2 responsive, labeled ad slots between content sections or after main guide; never overlay map controls, navigation, or mimic CTA; reserve layout space when enabled, avoid misleading placement. No clicks on own ads, auto-refresh or artificial traffic. Do not show ads in drafts/test environments.
- `ads.txt` and publisher ID only after actual account verification, using required values. Verify CSP and CMP initialization order. Kill switch for ads independently of Explore.

### 11.2 Affiliate integration

Reuse existing flight affiliate mechanism and disclosure. Later integrate one approved excursion partner (e.g. Viator/GetYourGuide) via authorized links/feed and one hotel partner; verify terms and commissions before implementation. Match exact city/POI IDs; do not present paid placements as editorial ranking. Mark commercial links appropriately (e.g. `rel="sponsored"`), clearly disclose affiliate relationship in PL/EN. No fake prices, availability or urgency. If partner unavailable hide only the relevant widget.

### 11.3 Unit economics

Track actual monthly page views, ad RPM, affiliate income, tile loads/charges, image delivery/hosting, database and ingestion/LLM spend. Illustrative scenarios (USD, assumed page RPM 1/4/8; NOT market forecasts):

| Monthly page views | RPM $1 | RPM $4 | RPM $8 |
|---:|---:|---:|---:|
| 10,000 | $10 | $40 | $80 |
| 50,000 | $50 | $200 | $400 |
| 100,000 | $100 | $400 | $800 |
| 500,000 | $500 | $2,000 | $4,000 |

`Contribution = ad revenue + affiliate revenue − incremental hosting − map/media − ingestion/LLM − other variable costs` (before taxes and owner's labor). Initial proposed incremental budget cap: $20/month for paid providers combined, subject to explicit approval; do not assume map provider can meet this at arbitrary traffic. Start without paid Google Maps APIs. If quota/cost exceeds approved budget, disable costly enrichment or embedded map and preserve published list/Google links. Obtain live provider pricing in implementation, record unit model (tile requests ≠ page views), set limits and alerts. No paid provider enabled by default.

## 12. Configuration and operational visibility

Names illustrative; use existing settings mechanism and secrets storage. Provide documented `.env.example` with placeholders, not actual keys. All feature flags can default OFF until configured.

```dotenv
EXPLORE_ENABLED=false
EXPLORE_INDEXING_ENABLED=false
EXPLORE_LOCALES=pl,en
EXPLORE_MAP_ENABLED=false
EXPLORE_MAP_PROVIDER=
EXPLORE_MAP_TILE_URL=
EXPLORE_MAP_ATTRIBUTION=
EXPLORE_ADS_ENABLED=false
EXPLORE_AFFILIATE_ENABLED=false
EXPLORE_LLM_ENABLED=false
EXPLORE_LLM_MODEL=
EXPLORE_PAID_BUDGET_USD_MONTH=0
EXPLORE_IMPORT_MAX_CANDIDATES=100
EXPLORE_REFRESH_DAYS=90
EXPLORE_PROVIDER_USER_AGENT=HopTripExplore/1.0 (https://hoptrip.pl/)
```

Map provider configuration and attribution required when enabled; ads require approved publisher config/consent integration; missing optional credentials must not prevent core HopTrip boot. Indexing flag must not hide already indexed pages unexpectedly; staging gets auth/noindex, production preview flag before launch. Disabling monetization doesn't change guide status.

Logging: structured run_id/city_id/stage/provider/duration/result/error_code/counts, no secrets, raw sensitive data or full prompts in public logs. Metrics: published guides by locale, failed jobs, provider latency/429, stale guides, cache hit rate, API p95, tile errors, LLM estimated cost, search zero-result share. Use existing observability rather than new infrastructure.

Analytics events (respect existing consent and no personal identifiers in event payloads):

| Event | Properties (bounded) |
|---|---|
| `explore_search` | locale, result_count, matched/not matched; no raw query by default |
| `explore_city_view` | city_id, locale, entry source |
| `explore_attraction_select` | city_id, attraction_id, rank |
| `explore_map_open` | city_id, locale |
| `explore_google_maps_click` | city_id, attraction_id |
| `explore_flight_cta_click` | city_id, mapping_type, placement |
| `explore_affiliate_click` | partner, city_id, placement |

Do not track exact user location or raw search terms unless justified and covered by privacy/consent. Establish event dedup semantics; no duplicate pageview on hydration. Compare Explore → flights conversion, organic sessions, CTR, map usage, contribution and maintenance cost. Track actual flight search completion via existing analytics when possible, not just clicks.

## 13. Testing and acceptance criteria

| Area | Mandatory checks |
|---|---|
| DB | Migration on clean/existing DB; unique/FK constraints; publish atomicity; revision rollback; no duplicate import; old flight records untouched |
| Search | `Rzym`, `Rome`, `Roma`; diacritics; same-name cities; no result; special chars; excessive input; stale request cancellation |
| Data | Invalid/swapped coordinates, wrong city, duplicate QID, nearby POI scope, 0/5/7/10 eligible results, source attribution and missing photo/license |
| Ranking | Deterministic output, ties, missing scores, diversity cap/override, stable rank, no fake ratings |
| Jobs | Timeout/429/retry exhaustion, crash/retry, duplicate job, LLM disabled/invalid JSON/unsupported facts/budget exhaustion, last published revision survives |
| UI | Mobile and desktop, 320px width and common breakpoints, keyboard navigation, marker-card sync, no JS/map failure, image fallback, no layout overflow |
| Integration | Multiple airports, absent mapping, no offers, expired prices, preserve locale and existing filtering; no N+1 on flight lists |
| SEO | Initial HTML, H1 count, canonical/reciprocal hreflang, sitemap, indexability, 404, structured data validity, drafts absent |
| Security | Auth/CSRF on mutations, parameterized search, XSS in labels/popups, SSRF in fetch, restricted secrets, rate-limit, no public paid trigger |
| Privacy/ads | No ad request before approved consent policy; no ads on staging; accept/reject/withdraw; analytics respects existing consent |
| Regression | Existing flight search, weekend, destinations, saved trips, budget, localized routes, sitemap and CI continue working |

Use unit tests for deterministic logic, integration tests against actual project DB/test schema, provider fixtures and mocked HTTP by default, E2E with existing browser tooling. Live external API smoke tests opt-in, rate-limited; never imply fixtures prove live coverage. Manual visual QA on desktop/mobile and real Google Maps links. Add a11y checks (WCAG 2.2 AA target, keyboard focus, contrast and controls).

Proposed performance targets for pilot (measure and adjust after baseline): cached guide API p95 ≤ 300 ms under documented realistic test load excluding network, no external enrichment calls; mobile field Core Web Vitals target LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 at p75 when enough field data exists. Before launch use reproducible lab measurements with recorded device/network conditions; lab results not proof of field p75. Keep map/ads lazy and non-blocking. Record before/after HopTrip regression baseline; do not ship material core performance regressions without owner review.

## 14. Implementation roadmap — tasks for Codex

### Phase 0 — Repository discovery and decisions (E0)

- [ ] E0.1 Inventory actual source modules, framework, storage, model relationships, locales, destination routes, URL builder, existing design components and tests.
- [ ] E0.2 Establish baseline tests/performance and document commands/known failures.
- [ ] E0.3 Choose architecture adaptations, file paths, schema migration strategy, provider shortlist and initial seed city mappings. Verify provider rules and pricing before enabling.
- [ ] E0.4 Create progress file and decision log. Propose implementation diff plan; no production writes.

**Gate:** owner can review concrete paths, reuse decisions, baseline, risks, chosen contracts and flags.

### Phase 1 — Foundation and first vertical slice (E1)

- [ ] E1.1 Add module/config/feature flags and migration/model layer, reusing destination identity.
- [ ] E1.2 Implement repository/read service, immutable guide revision, search aliases, publish/rollback CLI.
- [ ] E1.3 Add representative synthetic test fixture and one genuinely verified guide (Rome, with sourced facts and attribution; draft until reviewed).
- [ ] E1.4 Build minimal existing-layout Explore landing, city SSR/SSG page and list; no map or paid services required yet.
- [ ] E1.5 Unit/integration tests, route guards, hidden-by-default nav, published-only reads.

**Gate:** one verified city works end-to-end in dev/staging from local DB without external API. No new dependencies unless justified.

### Phase 2 — Data acquisition and quality (E2)

- [ ] E2.1 Provider adapters, cache, limits/retries, run tracking, bounded Wikidata queries, normalized candidate model.
- [ ] E2.2 Deduplication, geographic validation, ranking, manual override and source provenance.
- [ ] E2.3 Commons image metadata, license validation, attribution UI, safe storage/delivery or approved thumbnails.
- [ ] E2.4 Optional LLM enrichment with strict schema, approved fact bundle, translation review and budgets; manual fallback.
- [ ] E2.5 CLI import/refresh/review/export QA report, idempotency and failure tests.
- [ ] E2.6 Generate draft guides for pilot: Rome, Barcelona, Paris, Prague, Kraków (proposed; verify mappings and coverage).

**Gate:** 5 pilot city datasets reviewed for coordinates, completeness, category diversity and license. No hallucinated or unverified facts in public content. Missing data honest and visible.

### Phase 3 — Complete UX and map (E3)

- [ ] E3.1 Search dropdown, locale aliases, ambiguity, keyboard and empty states.
- [ ] E3.2 Implement responsive city cards, map and marker synchronization with configured tile provider; fallback without map.
- [ ] E3.3 Google Maps URL builder, links and optional category filters if cheap to implement.
- [ ] E3.4 Localize PL/EN UI, complete RU/UK behavior as defined, test responsive/a11y and performance.

**Gate:** users can find all pilot cities and navigate correct POIs on mobile/desktop. Production provider has verified usage terms and cost controls or map remains disabled until selected (not a complete public MVP until enabled and tested).

### Phase 4 — HopTrip integration (E4)

- [ ] E4.1 Verified city ↔ destination/airport mappings and existing flight-search URL builder adapter.
- [ ] E4.2 Explore CTA and optional bounded existing flight offers component.
- [ ] E4.3 Destination/flight/weekend links to published guides, nav/footer and optional home section.
- [ ] E4.4 Regression tests for locale, filters, multi-airport mapping, no offers, expired fares and performance.

**Gate:** both directions work; existing price/availability disclosures and all core behavior preserved.

### Phase 5 — SEO, analytics and release readiness (E5)

- [ ] E5.1 SSR/SSG verification, unique metadata, canonical/hreflang, sitemap, robots, true 404, structured data.
- [ ] E5.2 Methodology, source credits, contact/feedback, privacy review, events and monitoring.
- [ ] E5.3 Complete security/performance/accessibility testing; run all baseline regressions; record known issues.
- [ ] E5.4 Owner review of five pilot cities in staging; review actual diffs and deployment/rollback instructions.
- [ ] E5.5 After explicit approval, release reviewed pilot to production with ads OFF. Verify HTTP status, rendered HTML, map, sitemap, analytics/consent and core pages.

**Gate:** no critical failures, only reviewed locale pages indexable, core HopTrip unchanged, rollback documented and tested in non-prod.

### Phase 6 — Expand to 30–50 cities (E6)

- [ ] E6.1 Select cities from current HopTrip catalog using available demand/traffic signals and manual priorities; maintain versioned seed manifest with verified IDs. Suggested next candidates: Vienna, Budapest, Lisbon, Porto, Madrid, Milan, Venice, Naples, Athens, London, Berlin, Copenhagen, Stockholm, Warsaw, Wrocław, Gdańsk. Verify no mistaken airport/city mapping.
- [ ] E6.2 Batch import in small groups (e.g. 5–10), review each guide and translations before publishing. Audit failed/low-coverage cities instead of padding.
- [ ] E6.3 Publish approved batches, track index coverage, organic impressions, search zero-result rate, CTA conversion and cost. Verify sitemap and budgets after each batch.
- [ ] E6.4 Establish scheduled refresh and owner review cadence; preserve last good revision. Add RU/UK when translations reviewed.

**Gate:** target 30–50 useful published cities, not a quota that overrides quality; document exceptions and actual metrics. No global bulk rollout based solely on number of generated pages.

### Phase 7 — Monetization (E7, owner approval required)

- [ ] E7.1 AdSense approval/eligibility, CMP certification, privacy/tax review; ads.txt/publisher configuration with actual account values.
- [ ] E7.2 Implement responsive consent-aware ad component and independent kill switch, test in safe environment without real ad clicks.
- [ ] E7.3 Enable only after approval, monitor ad latency, CLS and actual RPM; compare to incremental cost.
- [ ] E7.4 Pilot one approved attraction/tour affiliate integration, correct disclosure and tracking; retain neutral ranking.

**Gate:** real approvals and consent verified, no prohibited placements; actual revenue/cost measurement available. Ads may remain disabled indefinitely without blocking Explore.

### Phase 8 — Product extensions (E8, separate design decisions)

- [ ] E8.1 Category filters/free attractions where verified; noindex filtered duplicates.
- [ ] E8.2 Curated day routes with geographical clustering and honest estimates; approved routing provider if actual walking routes needed.
- [ ] E8.3 City request flow: dedup, rate-limit, bounded storage/retention, owner moderation, capped worker; unsupported city returns useful alternatives. No synchronous arbitrary-city generation.
- [ ] E8.4 Saved trips and budget integration through existing models.
- [ ] E8.5 Consider family-friendly, indoor, hidden gems and PDF export only based on demonstrated demand and available evidence.

## 15. Release / rollback / operations

1. Take baseline metrics; prepare additive migration and backup/restore procedure using existing deployment process. Apply in dev/staging first.
2. Deploy with flags OFF; run migration smoke, core regression and guide import/review. Turn on Explore in staging; no public indexing or ads.
3. Owner approves reviewed data, provider and budget. Deploy production, enable Explore for selected published locales, verify public routes and core flows. Enable sitemap/indexing once pages checked.
4. In case of UI/feature regression disable affected flag or revert code while retaining additive tables; for bad guide repoint current published revision to previous valid revision and invalidate caches. Do not automatically execute destructive downgrade; review backup and migration compatibility. For already indexed routes prefer restoring good content; temporary outage use 503 where appropriate, genuine removal use 404/410. Do not blanket redirect unrelated pages to homepage.
5. Independently disable map, ads, affiliate, LLM or refresh job on provider failure/cost issue. Keep read-only guide/list and outbound Google links whenever possible.
6. Document actual commands, environment variables, credentials setup, migration revision, seed procedure, provider terms and troubleshooting in existing project README/runbook. No secrets committed.

## 16. Risk register

| Risk | Mitigation |
|---|---|
| Wrong location or fabricated POI | QID/coordinates, verified evidence, human publication gate |
| Thin AI content / weak SEO | Useful map/list/integration, genuine editorial value, small reviewed batches, noindex drafts |
| API bill exceeds ad revenue | Offline ingestion, zero default paid budget, tile provider quotas/kill switch, real unit economics |
| License violation | Per-source provenance, image attribution, no Google scraping, ODbL review if importing POIs |
| External service outages | Bounded retries, immutable last good published revision, map/image fallback |
| Bad airport mapping | Verified many-to-many links, no substring guessing, existing flight semantics |
| Existing app regressions | Reuse architecture, additive migrations, baseline/E2E, flags and rollback |
| Ads approval or compliance fails | Ads optional, owner approval, consent controls, independent monetization gate |
| Too much manual review | Small catalog, exception reports, prioritize actual demand; never skip review to hit count |
| Low organic traffic | Measure real Search Console results, improve landing pages and internal links before scaling |

## 17. Final definition of done (MVP)

- [ ] All agreed P0 features implemented in existing project and documented.
- [ ] Five pilot cities with PL/EN reviewed guides and verified POIs; expansion target 30–50 after launch gate.
- [ ] Every public object has valid identity/coordinates, source, accurate text; every shown photo has license/credit.
- [ ] Map works using approved provider; list and Google Maps navigation work even if map fails.
- [ ] Explore and existing flight/destination pages cross-link accurately; no price freshness regressions.
- [ ] Correct indexable HTML, canonical, locale alternates, sitemap and no draft exposure.
- [ ] No mandatory paid API in read path; paid components disabled unless owner approved, costs observable.
- [ ] Tests executed and results recorded, security/privacy checks passed, no unresolved critical blockers.
- [ ] Safe rollout and rollback instructions, progress file, operational docs, actual config examples without secrets.
- [ ] AdSense is NOT required to call the MVP complete; approvals and revenue remain separate outcomes.

## 18. Initial prompt to give Codex

```text
Read AGENTS.md and docs/HOPTRIP_EXPLORE_IMPLEMENTATION_PLAN.md in full.
Your task is to implement HopTrip Explore as an integrated feature of the
existing HopTrip application, following the phase gates and acceptance criteria.

Start with Phase 0 only. Inspect the repository, its current architecture,
city/destination/airport model, flight URL builders, locales, design system,
SEO, consent, background jobs, database migrations, CI/CD and tests.
Run feasible baseline checks and report actual results.
Create docs/HOPTRIP_EXPLORE_PROGRESS.md with task IDs and statuses. Identify
concrete files, reuse opportunities, blockers and required decisions. Adapt
logical schemas/routes/configuration from the plan to the actual project;
do not assume the proposed names already exist. Propose a small Phase 1
vertical slice and its test plan. Do not implement other phases yet.

Do not deploy, call paid APIs, publish generated content, change production
configuration or make destructive database changes. Never invent data,
licenses, API results or test outcomes. Keep existing functionality intact.
After Phase 0, return the audit, planned changes, tests run and any decisions
requiring owner approval. In subsequent tasks implement only the requested
phase, update the progress file and report evidence against its gate.
```

Suggested follow-up after approval: `Implement Phase 1 (E1) from the plan and the agreed Phase 0 decisions. Run the required tests and update progress. Stop at the Phase 1 gate.`

## 19. Reference documentation

Checked relevant public pages on 2026-12-01; recheck current terms, quotas and pricing when implementing or enabling each provider.

- HopTrip public home: https://hoptrip.pl/ ; current destination catalog: https://hoptrip.pl/destinations ; current price methodology: https://hoptrip.pl/info/price-comparison
- Wikidata data access and CC0: https://www.wikidata.org/wiki/Wikidata:Data_access
- Wikidata Query Service: https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual/en
- Wikimedia API access and rate limits: https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy ; https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits
- Wikimedia Commons reuse and attribution: https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia
- OSM data license: https://www.openstreetmap.org/copyright
- OSM tile policy: https://operations.osmfoundation.org/policies/tiles/
- Nominatim policy: https://operations.osmfoundation.org/policies/nominatim/
- Google Maps URLs: https://developers.google.com/maps/documentation/urls/get-started
- Google Search AI content: https://developers.google.com/search/docs/fundamentals/using-gen-ai-content/
- Google Search spam policies: https://developers.google.com/search/docs/essentials/spam-policies
- Sitemaps: https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap
- Localized pages: https://developers.google.com/search/docs/specialty/international/localized-versions
- Google AdSense CMP requirements: https://support.google.com/adsense/answer/13554116
- Google AdSense CMP setup: https://support.google.com/adsense/answer/7670013

---
**Owner decisions pending:** final route convention, actual DB/model reuse, tile vendor and approved budget, PL/EN release scope versus full RU/UK, review workflow and launch city order. All proposed defaults can be adapted during E0. No repository code, deployments or accounts were changed when this plan was written.
