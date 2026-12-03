# HopTrip Explore progress

**2026-12-02 · Phase 5 · Подготовка пилота к выпуску**

Explore fits the current application. The smallest useful first release for development is a PL/EN Rome guide read from the existing PostgreSQL database and rendered by the existing Next.js shell. The main work is establishing what can be published, how a revision stays consistent, and which city a flight link actually selects. A map, import scheduler and public launch can each wait for their own phase.

## Audit scope

Reviewed the [master plan](HOPTRIP_EXPLORE_IMPLEMENTATION_PLAN.md) v1.0, sections 0–19, and the complete [web instructions](../apps/web/AGENTS.md). There is no root `AGENTS.md` in the working tree or in `origin/main`. The web instructions require consulting the installed Next version’s documentation before writing code. For E1 start with `apps/web/node_modules/next/dist/docs/01-app/01-getting-started/03-layouts-and-pages.md` and the installed metadata and not-found references.

Evidence comes from the current Windows working tree. Local HEAD is `d928246`, upstream main is `730b73e`, and the local tree includes extensive pre-existing edits and untracked files, including the Explore plan. Start E1 from a clean branch based on current upstream and carry over the approved plan and progress file explicitly. The baseline below describes the working tree on this date.

## Repository findings and decisions

| Area | Existing implementation | Decision and consequence for Explore |
|---|---|---|
| Application boundary | Next.js 16.4.3 App Router, React 19, TypeScript. FastAPI, Pydantic Settings, SQLAlchemy 2, psycopg, Alembic. Compose routes Caddy `/api/*` to the API and pages to web. `apps/api/app/main.py`, `config.py`, `apps/web/src/lib/api.ts`, `docker-compose.yml`, `infrastructure/Caddyfile.domain`. | Add a router under `/api/v1/explore` and server-rendered routes in the web app. Use server-side `HOPTRIP_API_URL` across the existing service boundary. The Next process has no Python service or DB session to call directly. Keep credentials and editorial mutations out of the browser. |
| Persistence | `models/location.py` has integer-PK Airport, Destination and DestinationAlias. Origin airport IATA and destination slug are unique in their respective tables. Primary destination IATA and coordinates are optional. Aliases identify provider codes by provider/code/kind, with a three-character code. `models/deal.py`, `models/offer.py` and the catalog join flight records to locations. | Give a guide city its own stable ID and optional, verified FK to a destination. An inactive or missing flight destination must not remove its guide. Store localized names/search aliases separately. Use the existing destination’s provider aliases for airport resolution. Neither coordinates of an airport nor an IATA code establish a city boundary. |
| Editorial and media | `models/editorial.py` has version snapshots, checksums, owner approvals, channel variants and rehearsal records. `src/lib/destination-editorial.ts`, `destination-activities.ts`, `destination-photo-data.json` and `app/components/destination-card.tsx` already support guides, activity links, imagery and credits. | Reuse the snapshot/checksum and attribution patterns. The private channel approval workflow, partner activity IDs and city photos do not establish factual POI identity, per-locale guide approval or rights to a POI photo. Start with credited sources and text. E2 can add photos with a reviewed per-file license. |
| Flight search | `app/api/catalog.py` serves deals, departures, airports and destinations. `src/lib/search-policy.ts` supplies `searchFilters` and `searchUrl`. The destination filter takes one string. `WAW,WMI` is an origin convention. `src/lib/origin-preference.ts` handles departure preference. | In E4 use `localizedHref(searchUrl("/deals", {destination: verifiedSlug, origin: validOrigin}), locale)`. For separate verified destinations show distinct choices or the primary mapped choice with a label. For an unmapped city provide generic search. Do not invent a destination CSV filter. Keep reverse links out of the compact home cards unless separately designed. Batch published-guide availability for listing pages. |
| Prices and partners | `app/services/price_lifetime.py` uses windows of 6, 24 or 48 hours according to proximity to departure. `price_freshness.py` also limits display by explicit expiry and departure, and distinguishes observation from fetch time. `affiliate_adapters/stored.py` validates approved stored HTTPS hosts and tracking parameters in the redirect flow. | Keep fares out of revision snapshots. Use the catalog’s existing eligibility and presentation if offers are shown in E4. Use ordinary coordinate links for Google Maps. No E1 change to the stored partner adapter, flight search policy, prices or booking flow is needed. |
| UI and search | `src/app/layout.tsx` provides fonts, header, navigation, locale provider and consent footer. `globals.css` and the [design system](HOPTRIP_DESIGN_SYSTEM.md) provide spacing, focus and typography. `components/combobox.tsx` supplies keyboard interaction. `lib/destinations.ts` folds accents and explicitly handles ł. `destination-directory.ts` groups active destinations. | Use the page shell, tokens and real links. E1 landing can submit a normal GET form and show a list with JS disabled. E3 can reuse the combobox and add cancellation/debounce. Search published guide cities only. Preserve same-name results and show country/region. |
| Locale and SEO | Default Polish has no prefix. `src/proxy.ts` derives the shell locale via `pathLocale`. `lib/i18n/routing.ts` defaults unknown paths to Polish only. `components/language-switcher.tsx` uses `pageLocales`. Localized wrappers and `[locale]/[...landing]/page.tsx` already coexist. `src/app/sitemap.ts` builds an explicit inventory, `robots.ts` excludes API and redirects. | Use explicit Explore routes; a new English page alone would get the wrong shell locale. Recognize Explore PL/EN paths in routing. Require both translations reviewed together in the pilot so switcher links are truthful. Hide Explore nav in RU/UK and return 404 on unsupported localized guide URLs. An E4 contextual link may explicitly label the English guide. E1 staging pages use noindex and stay out of the sitemap. E5 must query published locales and meaningful revision dates before enabling indexing. |
| Jobs | `app/jobs/sync_destinations.py` defaults to dry-run. `services/jobs.py`, `jobs/runner.py` and `models/job.py` provide CLI patterns, PostgreSQL advisory locking, retries and run journals. The main lock serializes the flight pipeline. Event synchronization has a separate worker. | Use a manual, local-input CLI in E1. Publish under a city-scoped DB transaction; do not make editorial changes wait on the global flight ingestion lock. Reuse run reporting in E2 with city, input hash and stage-specific failure data. No additional queue, daemon or database extension is warranted by five pilot guides. |
| Analytics and consent | `lib/consent.ts` gates analytics and marketing separately, `lib/session.ts` sends first-party events, and the existing page tracker observes navigation. `lib/analytics-context.ts` and `app/schemas/analytics.py` have explicit event/context allowlists. `consent-controls.tsx` can load Travelpayouts Drive after marketing opt-in; `lib/drive-policy.ts` would currently permit a new Explore route. | Add Explore to the managed-page exclusion in E1 and test navigation into it with marketing accepted. Keep official and map links editorial. Reuse the existing page tracker. In E5 extend both event contracts and page-type classification; count matches and stable IDs, omit query text, deduplicate on navigation, test denial and withdrawal. Existing consent controls alone do not establish eligibility to serve ads. |
| HTTP and operations | The typed web client validates JSON, uses an 8s timeout and requests `no-store`. `app/security.py` adds `no-store`, limits POST/PATCH and `/go/`, and does not rate-limit ordinary search GETs. `.github/workflows/ci.yml` runs API checks with PG16 and the web unit/lint/build pipeline. `extended.yml` covers broader browser/rehearsal checks. `scripts/deploy-production.sh` preserves prior images/static files, backs up DB and verifies health. | Start with bounded, indexed reads. Introduce ETags/cache and a scoped public-search rate limit only with defined behavior and tests, before public launch. No current GET quota should be claimed. Use existing Compose services, CI, backup and rollback. A guide rollback moves its publication pointer. An application rollback can leave additive tables in place. |

Paths abbreviated to `app/...` in the backend are under `apps/api`; web `src/...` paths are under `apps/web`. See also [architecture](architecture.md), [local development](local-development.md), and [deployment](branches-and-deployment.md).

### Pilot city mapping evidence

The [catalog manifest](../apps/api/app/data/destinations.json) and [sync service](../apps/api/app/services/destinations.py) provide these candidate links. Resolve each by exact slug and country in the target database; numeric IDs vary by environment. Sync preserves existing primary IATA and manual mappings and checks conflicts. For example, migration 0008 seeded Rome with FCO, while the manifest uses ROM as the city code. Preserve both interpretations in their proper fields.

| Guide key | Flight destination slug | Manifest city code | Manifest airports |
|---|---|---|---|
| it/rome | rome | ROM | FCO, CIA |
| es/barcelona | barcelona | BCN | BCN |
| fr/paris | paris | PAR | CDG, ORY, BVA |
| cz/prague | prague | PRG | PRG |
| pl/krakow | krakow | KRK | KRK |

These are source-controlled flight mappings. City QIDs, bounds, coordinates, POI facts, content rights and approvals still require independent verification. In particular, keep the transfer context for outlying airports such as BVA. A reviewed destination FK per city covers these five candidates. Defer a general many-to-many link table until a reviewed city actually maps to multiple HopTrip destination rows.

## Baseline before implementation

Windows, Python 3.12.10 from the configured project SDK, Node 24.13.0 locally. CI uses Node 22. Commands below use the repo root unless a directory is indicated.

| Executed check | Result |
|---|---|
| `python -m pytest -q -m "not postgres"` | 1,382 passed, 20 PostgreSQL tests deselected, 2 dependency deprecation warnings, 65.80 s. SQLite fixture coverage. |
| `python -m ruff check apps/api`; `python -m mypy` | Both passed. Mypy checked 128 source files. |
| `python -m alembic heads` in `apps/api` | Single head `0021_telegram_alerts`. The two historical 0016 branches already merge at 0017. This command inspects the graph only. |
| `npm run test:unit`, `npm run typecheck`, `npm run lint` in `apps/web` | 423/423 tests passed. Type generation, TypeScript and ESLint passed. |
| `npm run build` in `apps/web` | Production build passed on retry, including generation of 61/61 static pages. The first invocation stopped at the same Next CLI dependency advisory seen during browser startup. Dependency maintenance remains separate from Explore. |
| `playwright test consent.spec.ts --project=desktop` in `apps/web` | 3/3 passed on retry with local Chrome and the repo fixture API. First attempt got connection refused after the Next dev process stopped for its dependency advisory. No dependency change was made. |

The local PG16 Compose engine was unavailable and the configured test port 55432 had no listener. No production DB or shared local DB was used. A clean/persisted-data migration rehearsal, concurrent publication, full browser regression and field performance remain E1 or later release checks. As a separate reference, the [upstream checks for 730b73e](https://github.com/Wrocoder/HopTrip/actions/runs/46679288464) passed for the preceding deployed commit.

**Performance reference.** Started the existing local `apps/api/tests/e2e_app.py` fixture through FastAPI TestClient with `HOPTRIP_E2E=1` and `PYTHONPATH` including `apps/api` and `apps/api/tests`. For each URL, issued one warm-up and 30 sequential successful requests, measured wall time with `perf_counter`, then took the median and the 29th sorted observation for p95. Closed the client and disposed the fixture engine. Results from the clean run:

| Existing endpoint | Rows | p50 | p95 |
|---|---:|---:|---:|
| `GET /api/v1/destinations` | 3 | 3.91 ms | 4.88 ms |
| `GET /api/v1/deals?limit=12` | 12 | 24.99 ms | 27.63 ms |

This measures in-process API/SQLite work. A preliminary run under concurrent checks had a Windows SQLite cleanup warning and higher timings. For E1 repeat the same harness, add a populated guide and measure query count; before launch, repeat on PG16 against a running server under documented load and measure mobile rendering. No Explore latency or field CWV exists yet.

## Phase 1 proposal for approval

**Acceptance journey.** On an explicitly enabled development instance, open `/en/explore`, search “Rzym”, follow the Rome link and read an ordered list and source links with JavaScript off. Check the same revision in Polish. Before approval the real draft yields a public 404. Turning the feature off removes both read routes and navigation. The normal home, deals and destination journeys continue to work.

| Task | Proposed change set and contract | Evidence required to finish |
|---|---|---|
| E1.1 | Add default-off server setting in `apps/api/app/config.py`, document dev flag(s) in `.env.example`, pass the feature state to web on the server. Keep indexing off throughout E1. Proposed new files `apps/api/app/models/explore.py` and `apps/api/alembic/versions/0022_explore_guides.py`; register models in `app/models/__init__.py`. Recheck current migration head before assigning the revision. | Model metadata and Alembic agree; migration runs on empty and populated isolated PG16 DBs; existing flight IDs, aliases, visibility and row counts survive. Flag-off needs no credentials or UI fetches. |
| E1.2 | Add `apps/api/app/schemas/explore.py`, `services/explore.py`, `api/explore.py` and `jobs/explore.py`; register the router in `app/main.py`. Expose bounded published-only search and guide reads. Implement validate/load-draft/review/publish/rollback CLI using local input, dry-run by default, explicit apply, operator identity and expected revision. | Test empty search, diacritics, ambiguity, literal wildcard characters, invalid parameters, unpublished, database unavailable, idempotent retries, cross-city and stale-revision rejection, concurrent pointer changes and rollback. Public GETs make no provider calls. |
| E1.3 | Add synthetic fixtures under `apps/api/tests/fixtures/explore/`; keep the independently researched Rome seed in `apps/api/app/data/explore/it/rome.json`. Store source URLs, dates, stable POI references, verified coordinates/scope and original PL/EN copy. Reviewers approve the exact snapshot; fixture names and approvals stay in tests. | A real draft has 5–10 eligible places before approval; rendered count matches the actual list. Missing rights omit the photo; uncertain admission remains unknown. Record named reviewer, locale and source evidence. Review may leave Rome in draft. A synthetic pass cannot close the real-guide gate. |
| E1.4 | Add `apps/web/src/app/explore/page.tsx`, `explore/[country]/[slug]/page.tsx` and corresponding `app/[locale]/explore/` wrappers. Share rendering and copy under `app/components/explore-guide.tsx` and `lib/i18n/explore-copy.ts`. Extend `lib/api.ts` and `lib/api-contract.ts` with typed reads. Adjust `lib/i18n/routing.ts`, `app/layout.tsx`, `components/site-nav.tsx` and `lib/drive-policy.ts` where needed. | Initial HTML contains localized H1, review date, ordered POIs and sources; landing offers ordinary links. No horizontal overflow at 320px. Verify shell language, canonical URLs, PL/EN switcher, unsupported locale 404, and noindex on both pages. Omit a country breadcrumb link until there is a real country page. |
| E1.5 | Add targeted `apps/api/tests/test_explore.py`, PostgreSQL cases alongside `test_postgres.py`, and `apps/web/tests/explore.spec.ts`. Extend the local E2E fixture, consent and routing checks as needed. Keep production configuration outside the change set. | Exercise flags off/on, wrong slugs, locale parity, empty/error states, keyboard and JS-off navigation, no Drive/ads even with marketing opt-in on Explore. Run E0 baselines, PG16 migration rehearsal, full CI and core route smoke. Record actual commands/results and stop at the owner gate. |

### Data and publication contract

1. Use integer PKs, UTC timestamps, ISO country code plus stable slug uniqueness, optional unique non-null QID, and city aliases indexed by normalized name. Alias uniqueness is per city and locale; different cities can share an alias. Enforce lat/lon checks and reject out-of-scope coordinates at editorial validation. Add an optional FK to `destinations.id` with deletion protection and no writes to core location tables.
2. Keep stable POI identity and source references. For E1, a revision can own immutable ranked item snapshots including verified coordinates, names, original descriptions, category and sources in both locales. A unique `(revision_id, rank)` and `(revision_id, attraction_id)`, a 1–10 rank check and publication-time validation of contiguous ranks prevent contradictory lists. Snapshot all displayed fields, including city title/intro and credits. Later normalization of photos/translations can preserve this read contract. Mutable POI translations joined at render time would change old publications.
3. Keep a single current revision per city. Use a same-city foreign key constraint for the pointer (or a dedicated current-publication table with a composite FK), serialize changes on the city row, compare the expected current revision, then update the pointer and audit event in one transaction. Repeating an identical applied operation returns its result. Archive the superseded revision and allow rollback only to an earlier approved, previously published snapshot for that city. Keep actor, old/new revision, checksum and time. Hash duplicate draft input plus schema/content version. A failed operation leaves the prior publication readable.
4. Recommend joint PL/EN publication for the pilot. Review each locale separately against the content hash; any edit creates a new revision requiring review. Public reads select through the pointer and return only the approved localized snapshot. Joint publication fits the current path-based switcher. If independent locale launch is required, use locale-specific pointers, available-locale metadata and a guide-aware switcher before exposing the first guide.
5. Implement `GET /api/v1/explore/cities?q=…&locale=…&limit=…` and `GET /api/v1/explore/cities/{country}/{slug}?locale=…`. Limit query to 100 characters and results to 20 (default 8). Normalize whitespace, Unicode, case and accents including ł; order exact before prefix matches and break ties by country, region and stable ID. A bounded published list can serve the single-city landing. Empty matches return 200 with an empty list; malformed query returns 422; missing/draft/disabled guide returns 404; database outage returns 503 from the API. Preserve that distinction in the web client. Test actual HTTP status before streaming a missing page. Do not silently convert an API failure into an empty guide or permanent 404.

### Deferred decisions and risks

| Decision | Recommendation | Gate |
|---|---|---|
| Product scope | Approve PL/EN, stable country/slug routes, single verified flight destination per pilot city and Rome first. Choose a reviewer responsible for factual and language sign-off. | Before E1 publication in development/staging. Independent-language publication would alter the schema and switcher design. |
| Data suppliers | Start with manually verified original text, Wikidata identifiers/structured facts and official sources. Evaluate Commons per file in E2. Store provenance and change dates; prevent unsafe redirects and private-address fetches in any later importer. | Before enabling automated import, verify actual terms, request limits, identity and attribution requirements against the providers linked in master plan §19. E0 approves no provider terms or spend. |
| Map and paid features | E3 shortlist is Leaflet with a licensed commercial raster tile service (evaluate MapTiler Cloud), plus standard external Google Maps coordinate URLs. MapLibre is an alternative if vector tiles become required. Confirm quotas, commercial entitlement, attribution, allowed caching and hard spend controls before choosing. Keep list usable on provider failure. | Owner selects provider/budget in E3. Paid enrichment, AdSense, CMP assessment and commercial placements have separate gates. E1 requires no tiles, keys, paid API, Redis, PostGIS or LLM. |
| Search abuse and SEO | Add a bounded GET protection strategy with realistic proxy identity before opening autocomplete. Keep query pages noindex. Add sitemap entries and reciprocal alternates only for actual published, indexable locales, with meaningful revision lastmod. Plan how the sitemap recovers from API outage without dropping existing entries. | E3–E5, with a staging test of disabled, absent, failed and restored publication. Reuse the current contact route for corrections. |
| Release | Stage with feature disabled by default; enable only in an isolated environment with reviewed content. Preserve prior source, images, DB backup and published pointer. Roll back content by pointer, and code through the existing release procedure. | E5 owner sign-off before production; subsequent public releases require live checks of status, HTML, sitemap and core journeys. |

## Task ledger

Status vocabulary is `TODO`, `IN_PROGRESS`, `DONE` and `BLOCKED`. E0 closes the discovery gate. E5–E8 remain proposals. Future updates should attach files, commands/results and unresolved decisions to the affected ID before advancing its status.

| Task | Status | Evidence or next deliverable |
|---|---|---|
| E0.1 | DONE | Repository findings and pilot mapping table above. |
| E0.2 | DONE | Executed baseline and performance reference above; PG16 rehearsal remains an E1 acceptance check. |
| E0.3 | DONE | Proposed schema, read contract, publication workflow, provider shortlist and explicit owner gates. |
| E0.4 | DONE | This progress ledger and E1 implementation/test proposal. |
| E1.1 | DONE | Флаг для API и web. Аддитивная миграция 0022 на PostgreSQL 16, контрольная сумма существующих направлений совпала. |
| E1.2 | DONE | Поиск, публичное чтение, CLI, отдельные согласования языков и атомарная смена редакции. Проверена гонка двух издателей на PostgreSQL. |
| E1.3 | DONE | Тестовый город отделён от черновика Rome. Проверены пять источников и координаты. Публикация реального гида ожидает редактора PL/EN. |
| E1.4 | DONE | SSR, форма GET, поиск по алиасам, список, источники, дата проверки и переключение PL/EN. Браузерный сценарий работает без JS. |
| E1.5 | DONE | Локальные проверки CI, PostgreSQL 16, браузерные маршруты с флагом в обоих состояниях и JS-off. Результаты ниже. |
| E2.1 | DONE | Wikidata и Commons, ограниченный геопоиск, кэш, повторы и журнал запусков. |
| E2.2 | DONE | Проверка границ и координат, дубликаты QID и близкие одноимённые объекты, оценки и редакционный порядок. |
| E2.3 | DONE | Проверка метаданных CC BY/CC BY-SA, локальная доставка оригинала и атрибуция. Проверено на одном реальном файле. |
| E2.4 | DONE | Ручной путь и опциональный импорт структурированных правок из файла. Внешний LLM и платный бюджет отложены. |
| E2.5 | DONE | CLI import, refresh, qa-report, review и тесты с ошибками источников, повторами и восстановлением журнала. |
| E2.6 | DONE | Пять черновиков, 25 мест, источники и координаты проверены. Согласование текстов PL/EN остаётся редакционным шагом перед публикацией. |
| E3.1 | DONE | Подсказки на PL/EN, локальные алиасы, страна и регион, клавиатура, отмена старых запросов, пустая выдача. |
| E3.2 | DONE | Leaflet, выбор в обе стороны, адаптивное расположение и отказ слоя проверены на тестовых тайлах. |
| E3.3 | DONE | Ссылки Google Maps с координатами; фильтры по категориям остаются в E8.1. |
| E3.4 | DONE | PL/EN, 404 для RU/UK, 320/1280 px, Axe, сборка и измерение размера отложенного модуля. |
| E4.1 | DONE | Проверены 5 соответствий каталога и IATA-алиасы, фильтр строится через существующий searchUrl. |
| E4.2 | DONE | Переход из гида сохраняет язык, проверенный вылет и направление. Цена показывается в каталоге. |
| E4.3 | DONE | Обратные ссылки на направлениях, в предложениях, результатах на выходные и подходящих меню. |
| E4.4 | DONE | Проверены FCO/CIA, пустая выдача, просроченный тариф, 503 и один запрос за гидами на страницу. |
| E5.1 | DONE | SSR без JavaScript, метаданные PL/EN, 404, структурированные данные и отдельная карта сайта проверены на production build. |
| E5.2 | DONE | Методология PL/EN, шесть событий с согласием и сводка. В браузере проверены отказ и отзыв согласия. |
| E5.3 | DONE | Локальные проверки CI, браузерные регрессии и замеры прошли. Ограничения сборки и staging указаны ниже. |
| E5.4 | BLOCKED | Закрытый preview, загрузка черновиков и репетиция отката проверены локально. Нужны контейнерный прогон, приёмка пяти гидов и решение по провайдеру карты. |
| E5.5 | BLOCKED | Нужны приёмка staging и отдельное разрешение на выпуск. |
| E6.1 | TODO | Choose expansion cities from measured demand and verified IDs. |
| E6.2 | TODO | Import and review in small batches. |
| E6.3 | TODO | Publish approved batches and measure coverage, use and costs. |
| E6.4 | TODO | Refresh cadence and separately reviewed RU/UK content. |
| E7.1 | TODO | Validate account approvals, privacy/CMP and publisher setup. |
| E7.2 | TODO | Consent-aware ad slots and kill switch in test environment. |
| E7.3 | TODO | Obtain approval before activation; measure layout and revenue. |
| E7.4 | TODO | Approved tour partner with disclosures and separate tracking. |
| E8.1 | TODO | Verified free/category filters and duplicate-page controls. |
| E8.2 | TODO | Curated routes with defensible time/distance estimates. |
| E8.3 | TODO | Moderated, limited city requests. |
| E8.4 | TODO | Saved-trip and budget integration. |
| E8.5 | TODO | Evaluate extensions against observed demand. |

## E1. Локальная эксплуатация

Реализация находится в ветке `feature/explore-e1`, созданной от `730b73e`. Публичный API использует маршруты `/api/v1/explore/cities` и `/api/v1/explore/cities/{country}/{slug}`. Алиасы входят в редакцию, поэтому работа над новым черновиком не меняет текущую выдачу. Порядок элементов задаёт редактор. Общая таблица указателей и составной внешний ключ обеспечивают принадлежность опубликованной редакции городу. История смен и отдельные записи проверки PL/EN сохраняют оператора и время. Архивная редакция определяется историей публикаций.

Для разработки запустите обычные API и web с `EXPLORE_ENABLED=true` в окружении **обоих процессов**. В случае локального Compose передайте флаг обоим сервисам через локальный override. По умолчанию флаг выключен. Для сервера web используйте обычный `HOPTRIP_API_URL`. Маршруты PL и EN исключены из sitemap и возвращают noindex. Каталог открывается по `/explore` и `/en/explore`. Обёртки App Router с необязательным сегментом используют общую проверку допустимого пути, включая число сегментов и язык.

Команды из `apps/api` для явно выбранной **базы разработки**:

```sh
python -m alembic upgrade head
python -m app.jobs.explore validate app/data/explore/it/rome.json
python -m app.jobs.explore load-draft app/data/explore/it/rome.json --actor editor --apply
```

Команда загрузки выводит ID редакции и checksum. Параметр `--apply` записывает результат, без него CLI откатывает транзакцию. Для реального гида ответственные редакторы сначала сверяют порядок, тексты, географию и ссылки. Ниже переменные обозначают **фактические** значения из вывода CLI. Значение expected равно 0 только для первой публикации.

```sh
python -m app.jobs.explore review it rome "$REV" --checksum "$HASH" --actor "$PL_REVIEWER" --locale pl --apply
python -m app.jobs.explore review it rome "$REV" --checksum "$HASH" --actor "$EN_REVIEWER" --locale en --apply
python -m app.jobs.explore publish it rome "$REV" --checksum "$HASH" --expected "$CURRENT" --actor "$PUBLISHER" --apply
python -m app.jobs.explore rollback it rome "$PREVIOUS" --checksum "$PREVIOUS_HASH" --expected "$CURRENT" --actor "$PUBLISHER" --apply
```

В черновике Рима каждый из пяти объектов содержит исходную ссылку Turismo Roma, дату сверки, координаты с соответствующей страницы и собственные тексты PL/EN. Границы в seed описывают область этой подборки. Фотографии и цены билетов не использованы. Числовые ID направлений определяются при загрузке, по стране и slug. В базе проверки черновик Рима остался недоступен для публичного чтения на обоих языках. Для воспроизведения публикации без редактора используйте только синтетический fixture в изолированных тестах.

### Проверки E1, 2026-12-01

| Проверка | Результат |
|---|---|
| Полный `python -m pytest -q`, локальная изолированная PostgreSQL 16.16 | 1406 passed, 2 предупреждения зависимостей. Первый прогон обнаружил два теста со старым ожидаемым head; обновлены обе проверки миграции, затем повторён весь набор. |
| Миграции и SQLAlchemy | Развёрнута пустая БД до head; отдельно пройден путь до 0021 и далее 0022 с ранее созданным каталогом. Совпала контрольная сумма строк destinations до и после. Сравнение семи таблиц Explore с ORM не обнаружило расхождений. |
| Инварианты приложения | Две конкурирующие публикации под блокировкой города, повтор одинаковой операции, запрет публикации без двух согласований, откат, несовпадение города, старый expected, неизменность выдачи при редактировании, одинаковые названия, диакритика, SQL wildcard, ошибка БД 503. Проверены реальные команды CLI на локальном PostgreSQL с тестовым городом. |
| Проверки кода | Ruff и mypy прошли. Web unit 423/423, ESLint, TypeScript и production build прошли. Локально выполнены шаги обязательного CI, включая тест deploy-скрипта с имитацией команд под WSL Ubuntu. Git Bash не предоставлял flock. |
| Браузер | Playwright с локальным Chrome: Explore PL/EN без JavaScript, 320 px, поиск с клавиатуры, переход, noindex, 404, выключенный раздел, отсутствие Drive при marketing opt-in. Consent 3/3. Основные переходы PL/EN/RU/UK проверены. Украинский сценарий потребовал повтора после таймаута; повтор прошёл на desktop и mobile. Next dev при первом старте остановился на уведомлении о зависимости и успешно запустился повторно. |
| Производительность | Тот же локальный TestClient/SQLite, прогрев + 30 последовательных запросов после завершения других тестов. Направления p50/p95 3,87/4,75 мс, перелёты 23,52/25,96 мс, опубликованный гид с пятью объектами 4,65/5,88 мс и ровно два SQL-запроса за чтение. |

Браузерный прогон работал через Next dev. Дополнительный запуск собранного сервера командой next start для HTTP smoke был отклонён автоматической проверкой команд среды. Production build подтверждён отдельно. Удалённый CI и выкладка не запускались. Следующий редакционный шаг — проверка и отдельное одобрение реального черновика PL и EN.

## E2. Источники и редакционный импорт

Ветка `feature/explore-e2` продолжает E1. Импорт читает локальный seed через существующий CLI и записывает новую редакцию только при отличии контрольной суммы. Редакционные операции по-прежнему используют отдельное согласование PL и EN. `import` и `refresh` используют отдельную от импорта перелётов блокировку PostgreSQL и журнал `job_runs`. Брошенные записи восстанавливаются при следующем запуске с этой блокировкой. Повторный запуск оставляет историю попыток и переиспользует редакцию. `qa-report` работает без записи в базу. Новой миграции нет, дополнительные поля хранятся в снимке объекта.

Примеры из `apps/api` для локального окружения:

```sh
python -m app.jobs.explore qa-report app/data/explore/it/rome.json
python -m app.jobs.explore discover app/data/explore/it/rome.json --wikimedia-cache /path/to/local/cache --limit 12
python -m app.jobs.explore commons-photo "File:The Colosseum in Rome, Italy.jpg" --wikimedia-cache /path/to/local/cache
python -m app.jobs.explore import app/data/explore/it/rome.json --actor editor --apply
python -m app.jobs.explore refresh app/data/explore/it/rome.json --actor editor --wikimedia-cache /path/to/local/cache --apply
```

- Без `--wikimedia-cache` команды `qa-report`, `import` и `refresh` используют только seed. С параметром выполняется проверка координат по QID и метаданных разрешённых файлов. Расхождение с Wikidata свыше 1 км останавливает импорт. Исходные координаты, тексты и даты проверки остаются частью проверяемого seed. Подбор новых точек ограничен прямыми типами и географическим прямоугольником, максимум 100 идентификаторов. Кэш JSON на 24 часа, фиксированные HTTPS API, идентифицируемый User-Agent, запрет перенаправлений, ограничение времени и размера ответа, не более трёх попыток, обработка 429/5xx и Retry-After.
- `--rank` применяет оценку `explore-v1` с фиксированными весами 35/35/20/10 и сравнением ID при ничьей. Туристическая уместность в этой версии следует из допуска в редакционный список. Ссылки Wikidata дают сигнал известности только при наличии ответа провайдера. Разнообразие влияет на порядок, все 5–10 допущенных объектов сохраняются. Обычный импорт сохраняет порядок редактора. Подозрительная пара с одинаковым нормализованным названием в пределах 200 м отправляется на разбор путём остановки импорта с указанием обоих ID.
- `--enrichment FILE` принимает JSON с `input_hash` из исходного `qa-report` и массивом `suggestions`. Каждая запись содержит `poi_id`, `locale`, `text` с `name` и `summary` и `source_urls` из источников этого объекта. Проверяются совпадение исходной версии, идентификаторы, ссылки и структура. Фактическое соответствие текста источникам проверяет редактор. Сетевой клиент LLM в E2 не включён, стоимость запросов к платным поставщикам равна нулю.
- Фото поставляется как проверенный локальный JPEG. Модель принимает разрешённую страницу файла Commons, автора и каноническую ссылку на CC BY/CC BY-SA 3.0/4.0, размеры до 1200 px и отметку о неизменённом оригинале. Для пилота проверен и скопирован исходный файл Колизея, 960 × 720, автор Lemaneb. Файл отдаётся с HopTrip. Подпись с автором, источником и лицензией присутствует в HTML. Для остальных объектов фотографии отсутствуют. [Файл Commons](https://commons.wikimedia.org/wiki/File:The_Colosseum_in_Rome,_Italy.jpg)
- Порядок работы с источниками сверён с документацией Wikimedia. [Wikidata data access](https://www.wikidata.org/wiki/Wikidata:Data_access), [Wikimedia API access policy](https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy), [Commons reuse](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia)

| Черновик | Мест | Категорий | Источники фактов |
|---|---:|---:|---|
| `it/rome` | 5 | 4 | Turismo Roma, Wikidata. |
| `es/barcelona` | 5 | 3 | Turisme de Barcelona, сайты базилики, Casa Batlló, Palau и кафедрального собора, Wikidata. |
| `fr/paris` | 5 | 4 | Paris je t’aime, Louvre, Sénat, Centre des monuments nationaux, Wikidata. |
| `cz/prague` | 5 | 3 | Prague City Tourism, Wikidata. |
| `pl/krakow` | 5 | 4 | Polska Organizacja Turystyczna, Muzeum Krakowa, Wikidata. |

У каждого объекта своя ссылка на источник координат и описание на PL/EN. В изолированной PostgreSQL 16 применены пять черновиков с точным сопоставлением страны и slug каталога. Живой запрос геопоиска по Риму вернул 12 кандидатов. Проверка 25 точек и фото заняла шесть запросов к Wikimedia. Повторный `refresh` использовал кэш, сохранил те же пять ID редакций и оставил ноль опубликованных указателей. В журнале пять успешных импортов и пять обновлений. Перед публикацией остаётся подтвердить тексты обеих локалей.

Собранный Next.js проверен через существующий `playwright.production.config.ts`. При включённом флаге прошли desktop и mobile с HTML без JavaScript, 320 px, корректными 404, подписью и загрузкой локального JPEG. При выключенном флаге прошли сценарий скрытого Explore и три проверки согласий. Таким образом локальная HTTP-проверка собранной версии, оставшаяся после E1, также выполнена.

### Итог проверок E2

- Полный pytest на изолированной PostgreSQL 16.16 — 1416 пройдено, два предупреждения зависимостей. Ruff и mypy прошли. Тест кэша воспроизводит небольшое расхождение между временем файла и системным временем Windows. После исправления повторён весь набор.
- Frontend — 423 unit-теста, ESLint, TypeScript в составе production build, шесть Playwright-сценариев с собранным сервером. Локальная проверка deploy-скрипта с имитацией команд прошла под WSL Ubuntu.
- Код и черновики проверены локально. Публикация реальных гидов и выпуск на сервер требуют отдельного решения после редакционного согласования.

## E3. Подсказки и карта

**Готово.** Подсказки используют существующий API опубликованных гидов и общий компонент combobox. Начало поиска отложено на 300 мс. Смена текста или потеря фокуса отменяют запрос. У одноимённых городов показаны страна и регион. Работают стрелки, Enter и Escape. Серверная форма и список остаются доступны без JavaScript. На PL/EN используются соответствующие подписи и URL. Страницы Explore на RU/UK возвращают 404.

**Карта.** Leaflet 1.9.4 загружается по действию пользователя. На широком экране карта закрепляется рядом со списком, на узком располагается над ним. Номер связан с порядком в редакции. Нажатие на маркер выделяет карточку, а кнопка карточки выбирает маркер. При отказе слоя сохраняются HTML-список, источники и ссылки Google Maps с проверенными координатами. Отдельные фильтры по категориям остаются в E8.1. [Leaflet](https://leafletjs.com/reference-1.9.4.html), [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started)

В окружении web для карты предусмотрены `EXPLORE_MAP_ENABLED`, `EXPLORE_MAP_TILE_URL` с HTTPS-шаблоном `{z}/{x}/{y}`, `EXPLORE_MAP_ATTRIBUTION` и `EXPLORE_MAP_ATTRIBUTION_URL`. Сервер передаёт браузеру только публичную конфигурацию. При выключенном флаге или неполной конфигурации остаётся список. В браузерном тесте подставлялись локальные ответы на `https://tiles.example.test/{z}/{x}/{y}.png`. Внешний провайдер не активирован.

**Проверки.** 1416 backend-тестов на PostgreSQL 16, 425 frontend unit-тестов, Ruff, mypy, ESLint, TypeScript и production build прошли. На собранном Next.js прошли 17 браузерных сценариев — 12 с тестовой картой, один со включённым Explore и выключенной картой, четыре для выключенного Explore и согласий. Проверены одноимённые города, опоздавшие ответы, ошибки API и тайлов, переходы по клавиатуре, обе локали и пять названий через тестовые публикации. Axe не нашёл нарушений в проверенных областях. Проверены ширины 320 и 1280 px и ноль обращений к тайлам до открытия. Отложенный JS-файл Leaflet весит 148 481 байт, 42 701 байт после gzip. Полевые метрики и задержка реального картографического слоя остаются для предрелизной проверки.

### Что осталось

| Статус | Работа |
|---|---|
| BLOCKED | Боевой слой карты ожидает выбора провайдера, подтверждения условий использования, атрибуции и бюджета. Публичный OSM использует ограниченные ресурсы и работает без SLA. MapTiler Free рассчитан на тесты и некоммерческое использование. Flex указан по $30/месяц до перерасхода, выше ориентира $20 из плана. При его выборе нужны публичный ключ с ограничением по домену и лимит расходов. [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/), [Тарифы MapTiler](https://www.maptiler.com/cloud/pricing/), [Лимиты расходов](https://docs.maptiler.com/guides/account/controlling-expenses/), [Ограничение ключа](https://docs.maptiler.com/guides/developer/credentials/api-key/) |
| DONE | E4 — переходы между опубликованными гидами и предложениями перелётов. Реализация и проверки описаны ниже. |
| DONE | E5.1–E5.3 — реализация и локальная предрелизная проверка на собранном сервере. |
| BLOCKED | E5.4–E5.5 — закрытый staging, согласование пяти гидов PL/EN, проверка боевого слоя карты и отдельное разрешение на выпуск. |
| TODO | E6–E8 — расширение каталога, монетизация и дополнительные функции. |

## E4. Гиды и перелёты

Связь строится по существующему `Destination.id`. При чтении API проверяет, что запись каталога активна и относится к той же стране. В фильтр каталога передаётся её канонический slug. Изолированная база PostgreSQL подтвердила все пять пилотных сопоставлений.

| Город | Фильтр каталога | Аэропорты по справочнику |
|---|---|---|
| Рим | `rome` | CIA, FCO |
| Барселона | `barcelona` | BCN |
| Париж | `paris` | BVA, CDG, ORY |
| Прага | `prague` | PRG |
| Краков | `krakow` | KRK |

Кнопка в гиде открывает обычный каталог с текущим языком. Явный `origin` имеет приоритет над сохранённым аэропортом. Допустимые значения сверяются с активным справочником. Комбинация WAW/WMI сохраняется при наличии обоих аэропортов. Неактивный или неизвестный аэропорт опускается. Для города без связи открывается общий поиск. При отсутствии актуальных предложений для связанного города фильтр города сохраняется, а каталог показывает своё пустое состояние. Цены и доступность отображаются в существующем каталоге, отдельный блок тарифов в гид не добавлялся.

Обратные ссылки доступны на странице направления, в разделе пребывания на странице предложения и в результатах поиска на выходные. Ссылки из карточки перелёта передают её аэропорт вылета. Для RU/UK переход ведёт в английский гид и помечен языком. Верхнее и нижнее меню Explore доступны на PL/EN. Компактные карточки главной сохраняют один переход к предложению.

`GET /api/v1/explore/flight-guides` принимает до 20 точных slug и язык. Возвращаются только активные направления с текущей опубликованной и согласованной редакцией для этого языка. Черновики, отключённые направления и неоднозначные соответствия исключаются. Поиск перелётов не выполняет запросы Explore. Страница результатов на выходные делает один дополнительный HTTP-запрос, который выполняет один SQL SELECT. При ошибке или тайм-ауте 1,2 с исчезает только необязательная ссылка на гид. При выключенном Explore запросов за ссылками нет.

### Проверки и исходные ограничения

- Сопоставления сверены по фактическим строкам локального каталога, связанным FK и IATA-алиасам. В браузерной выдаче по одному фильтру `rome` доступны предложения с FCO и CIA. Просроченное предложение исключено из выдачи и возвращает 404 на API.
- Один запрос на страницу результатов на выходные подтверждён без JavaScript. При ответе API Explore 503 цены и ссылки на предложения остаются в HTML.
- Три сценария проверки ссылок бронирования первоначально упали и на E4, и на чистом коммите E3. Причина — UTC-даты в тестовом билете и в тестовой записи расходились с локальным днём вылета около полуночи. Исправлен только тестовый сценарий, который теперь фиксирует вылет в 23:30 UTC и независимо вычисляет локальные даты обоих участков. Рабочий адаптер ссылок не менялся.
- Реальные гиды остаются черновиками. Браузерные проверки используют локальные тестовые публикации. Для боевой карты сохраняется зависимость от выбора поставщика, условий и бюджета.

**Итог E4.** Прошли 1417 backend-тестов на PostgreSQL 16, 426 frontend unit-тестов, Ruff, mypy, ESLint, TypeScript и production build. Прошли 25 сценариев Playwright на собранном сервере: 20 с включённым Explore на desktop/mobile и пять при выключенном Explore. При параллельной нагрузке один ранний браузерный прогон получил временную ошибку чтения каталога. Повтор отдельно от backend-набора прошёл целиком.

## E5. Подготовка пилота к выпуску

Ветка `feature/explore-e5` продолжает E4. Код E5 записан в `af7ec63`. Приложение рендерит Explore на сервере. Текущая публикация и подтверждение языка читаются при запросе. У PL/EN свои title, description, canonical и взаимные hreflang, польская версия служит x-default. Канонические гиды получают `BreadcrumbList` и `ItemList` с адресуемыми `TouristAttraction` и координатами из видимого списка. Варианты с параметрами поиска и вылета получают noindex и canonical без параметров.

`EXPLORE_INDEXING_ENABLED` по умолчанию выключен. При обоих включённых флагах robots.txt объявляет дополнительный `/sitemap-explore.xml`. Карта содержит пары PL/EN из текущих опубликованных редакций с обоими согласованиями, страницы списка и методологии. Дата изменения берётся из последней активации редакции, включая rollback. При недоступности API дополнительная карта отвечает 503 с Retry-After. Основная карта сайта формируется своим прежним путём. Динамическая карта размещена в корне, чтобы охватывать оба языковых префикса. [Google о картах сайта](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap), [Google о локализованных версиях](https://developers.google.com/search/docs/specialty/international/localized-versions), [Schema.org TouristAttraction](https://schema.org/TouristAttraction)

Страница методологии доступна из списка и каждого гида. Она описывает проверку фактов, координат, локалей, лицензий, загрузку карты и аналитику, использует существующие страницы контактов и политики конфиденциальности. Ссылки на источники и авторство фото остаются у объектов. Внешняя ссылка Google Maps использует `no-referrer`.

Шесть событий поступают через действующий API только при согласии на аналитику. Контекст ограничен результатами формы или выбора подсказки, идентификаторами города и места, позицией, типом входа, способом открытия карты и типом связи с каталогом. Разрешённые поля, диапазоны и значения проверяются на API. В событие не попадают текст запроса, URL, координаты посетителя и IATA из предпочтений. Аналитика использует существующие session ID, правила удаления и дедупликацию. Показ гида и результат формы отправляются один раз за открытие. Ввод текста в подсказки сам по себе событие не создаёт.

Для наблюдения используем внутренний `GET /api/v1/admin/analytics/summary` с `X-Admin-Token` и UTC-периодом. В `by_event` видны просмотры, открытия карты и переходы по CTA. Доля пустых поисков в измеренной выборке — `explore_zero_result_searches / by_event.EXPLORE_SEARCH`. Открытия карты и клики по CTA можно сравнивать с просмотрами гидов. Это агрегаты взаимодействий, подтверждённое завершение поиска перелётов измеряется существующими событиями каталога. Ошибки и 429 видны в действующих логах запросов, состояние импорта — в `job_runs`. Бюджет и ошибки рабочего слоя карты нужно сверить в кабинете утверждённого поставщика.

`EXPLORE_SEARCH_RATE_LIMIT` ограничивает только GET подсказок и списка городов, с отдельным лимитом 1200 запросов за 60 секунд по наблюдаемому API адресу. За Caddy это может быть общий адрес прокси. Ответ 429 содержит Retry-After, пользователь видит понятное сообщение и может повторить поиск. Лимит следует проверить под реальным прокси на staging. Установка адресов из произвольных заголовков клиента не используется. Next.js и его ESLint-конфигурация обновлены с 16.4.3 до патча 16.4.6 по результатам npm audit. [Бюллетени Next.js](https://github.com/vercel/next.js/security/advisories), [Релиз 16.4.6](https://github.com/vercel/next.js/releases/tag/v16.4.6)

### Приёмка и откат

В существующий локальный `docker-compose.rehearsal.yml` передаются флаги Explore, карта и лимит со значениями по умолчанию для репетиции. Подключение этих параметров для выпуска и закрытого предпросмотра описано в конце журнала.

1. Поднять сборку на закрытом staging по существующей процедуре. Начать с выключенных Explore, карты и индексации. Проверить здоровье API, применение миграций, главную, поиск, каталог, направления и предложение. Включить Explore для предпросмотра, оставить закрытую индексацию и рекламу выключенной.
2. Сверить Рим, Барселону, Париж, Прагу и Краков с файлами `apps/api/app/data/explore`. Запустить `qa-report` локально для каждого файла. Сопоставить идентификатор и контрольную сумму импортированной редакции, тексты PL/EN, координаты, лицензии и переходы к перелётам. После отдельного одобрения обоих языков использовать команды `review` с `--locale pl` и `--locale en`, затем `publish` с явным `--expected` и контрольной суммой. Для первой публикации `--expected 0`. Указатель меняется только с `--apply`.
3. Проверить карту с утверждённым поставщиком, его атрибуцию и лимит расходов. На staging проверить согласие, отказ, отзыв согласия, корректные коды 200/404/429/503, HTML без JavaScript и мобильный интерфейс. Повторить основные переходы HopTrip. Для внутренней проверки индексируемого HTML использовать локальную сборку с включённым флагом.
4. После отдельного разрешения владельца использовать существующий процесс выпуска со снимком базы и предыдущими образами. Сначала проверить публичные страницы с выключенной индексацией и рекламой. Затем включить индексацию и проверить robots, обе карты сайта, канонические URL, опубликованные локали и результаты аналитики. [Процедура выкладки](branches-and-deployment.md), [Эксплуатация](operations.md)

Для отката контента вызвать `python -m app.jobs.explore rollback COUNTRY SLUG OLD_REV --checksum OLD_CHECKSUM --expected CURRENT_REV --actor EDITOR` из `apps/api` с настройками целевой среды. Проверить пробный запуск, затем применить с `--apply` и запросить обе локали и sitemap. У первой публикации предыдущей редакции ещё нет. Для отката такого запуска доступен флаг Explore. При инциденте с тайлами отдельно отключается `EXPLORE_MAP_ENABLED`, список и ссылки Google Maps остаются доступны. При регрессии приложения применяется имеющийся откат образов с сохранением добавленных таблиц.

### Проверки

| Область | Результат |
|---|---|
| Backend | 1434 теста прошли с PostgreSQL 16, включая конкурентную публикацию, дату активации после отката, отдельный лимит поиска и строгий контекст событий. Ruff, mypy и Alembic прошли. Новая миграция не нужна. |
| Web | 426 unit-тестов, ESLint, TypeScript в production build. `npm audit --omit=dev` после обновления Next.js показал 0 известных уязвимостей. Проверена разрешимость lockfile для Linux x64 glibc и musl командой `npm ci --dry-run`. |
| Explore в браузере | 35 сценариев Playwright с включёнными Explore, картой и индексацией. 14 — в режиме предпросмотра, где карта и индексация выключены. Desktop и mobile на собранном сервере. Проверены форма и подсказки, HTML без JavaScript, 320 px, Axe, атрибуция, запрет аналитики и отзыв согласия. Тайлы подменены локальной фикстурой. |
| Регрессия без Explore | 62 основных сценария desktop/mobile прошли с учётом отдельного повтора. В первом прогоне 61 тест прошёл, один получил `socket hang up` при очистке тестовой фикстуры выходных. Этот сценарий прошёл при повторе вместе со всеми 16 desktop-сценариями выходных, сохранённых поездок и возврата в каталог. Пройдена отдельная мобильная проверка предпочтения аэропорта. Проверены страницы основного sitemap, SSR локализованного каталога, согласие и калькулятор бюджета. |
| Локальная приёмка | Linux-тест сценариев выкладки прошёл с заглушками под WSL. Compose-конфигурация rehearsal проверена при обоих состояниях флага. Docker Engine был недоступен. Полный Docker rehearsal и удалённый extended workflow остаются непроверенными. |
| Черновики и откат | `qa-report` прошёл по всем пяти файлам. В локальной PostgreSQL 16 пять реальных редакций и ноль опубликованных указателей. В отдельной транзакции проверены две последовательные публикации синтетического гида и откат, обе локали и индекс вернулись к прежней редакции. По завершении транзакция отменена. |

Замер API после прогрева проведён через локальный TestClient и SQLite. p50/p95 на 30 последовательных запросах, миллисекунды — направления 4,34/5,69, перелёты 27,43/32,74, гид 5,45/6,90, индекс 6,69/7,72. На гид приходится два SQL-запроса, на индекс один. При 100 запросах к гиду с четырьмя потоками p50/p95 составили 18,05/26,17 мс. Это измерение локального приложения с синтетическими данными. Для сравнения в E1 при аналогичном последовательном замере p95 был 4,75 мс для направлений, 25,96 мс для перелётов и 5,88 мс для гида.

Мобильный лабораторный замер `explore-lab.spec.ts` выполнен в Chrome на production build. Три холодных загрузки в 390 × 844 для каждой страницы, RTT 150 мс, 1,6 Мбит/с вниз, 750 кбит/с вверх, CPU ×4. Медиана LCP составила 1,08 с для главной, 1,19 с для каталога и 2,96 с для гида. Приоритет загрузки первого фото уменьшил LCP гида с 3,20 с. CLS гида — 0,028, входящий трафик — около 590 КБ. Полевой ориентир LCP до 2,5 с ещё предстоит проверить вместе с INP и задержкой реальных тайлов на staging и после запуска.

### Повторная проверка готовности к выкладке · 2026-12-02

- **Состав релиза.** Удалённый `main` на момент проверки — `730b73e`. Кандидат Explore продолжает его без расхождения истории. Основная локальная рабочая копия содержит сторонние изменения, для выпуска нужен чистый checkout кандидата. Публичный `/health/ready` вернул `ready`, `/explore` — 404. Исторический журнал H3 относится к ранее проведённому выпуску и его незакрытым измерениям. Проверки Explore ведутся в этом журнале.
- **Локальная проверка.** Свежая репетиция PostgreSQL 16 успешно обновила `0021_telegram_alerts → 0022_explore_guides`, сохранила тестовую запись существующего каталога и оставила пустую таблицу публикаций Explore. Повторно прошли 25 целевых тестов API. Аудит production-зависимостей npm вернул 0 известных уязвимостей.
- **Артефакт web.** Самостоятельная сборка Next запущена через фактический скрипт `start-with-static.mjs` на loopback. С выключенным Explore открывались главная и каталог, основная карта сайта отвечала 200, Explore и его sitemap — 404, ссылки в меню отсутствовали. После перезапуска с Explore в режиме предпросмотра тестовый гид отвечал 200 с noindex, отдельный sitemap — 404, SHA-256 проверенного статического файла совпал. Linux-образ, смонтированный том и прокси требуют отдельной контейнерной репетиции. Docker Desktop остался в состоянии `starting`, Linux Engine на этой машине был недоступен.
- **Раскладка production.** `docker compose config` для того же набора файлов, что использует deploy-скрипт, показал том статических файлов. Даже при установленных во входном окружении переменных Explore в сервисах API и web оказалось по ноль параметров `EXPLORE_*`. Текущая конфигурация подходит для выкладки кода с выключенным разделом. Для включения требуется передать параметры по сервисам и подтвердить итоговую конфигурацию Compose. Шаблон Caddy для staging выставляет noindex и закрывает admin API. Для редакционной приёмки нужен отдельный staging с ограниченным доступом, например loopback-репетиция через SSH-туннель или существующий приватный доступ.

| Решение | Статус | Что требуется |
|---|---|---|
| Выпуск кода с выключенным Explore | TODO | Зелёный GitHub CI для точного выпускаемого SHA, репетиция Linux-образов с сохранением статики и отдельное разрешение на production. После авторизованной выкладки подтвердить в базе `0022_explore_guides`: `/health/ready` проверяет только доступность базы. Проверить главную, каталог, детали предложения и 404 для Explore и его sitemap. |
| Публичный пилот PL/EN | BLOCKED | Поднять подготовленный закрытый staging, согласовать и проверить пять гидов, утвердить и проверить поставщика карты и лимит расходов. После разрешения выпустить пилот и включить индексацию поэтапно. |
| Расширение каталога, реклама и дополнительные функции | TODO | E6–E8 запланированы после пилота и для его первого выпуска не требуются. |

### Конфигурация выпуска и закрытый предпросмотр · 2026-12-02

В `docker-compose.production.yml` API получает `EXPLORE_ENABLED` и `EXPLORE_SEARCH_RATE_LIMIT`. Web получает `EXPLORE_ENABLED`, `EXPLORE_INDEXING_ENABLED`, `EXPLORE_MAP_ENABLED` и параметры слоя. Все логические флаги по умолчанию равны `false`. `docker compose config` подтвердил значения по умолчанию и явные настройки, включая лимит и атрибуцию. Контейнеры получают флаги при создании. Менять настройки действующего выпуска нужно по штатной процедуре с пересозданием сервисов.

Для закрытого предпросмотра используется отдельный проект `hoptrip-explore-preview` с временной PostgreSQL. Caddy публикует только `127.0.0.1:58080`. API доступен через прокси, admin API через него отвечает 404. При доступе с другой машины используется SSH-туннель до доверенного хоста. Индексация принудительно выключена. Карта включается только через `EXPLORE_PREVIEW_MAP_ENABLED` и отдельные тестовые параметры слоя `EXPLORE_PREVIEW_MAP_TILE_URL`, `EXPLORE_PREVIEW_MAP_ATTRIBUTION`, `EXPLORE_PREVIEW_MAP_ATTRIBUTION_URL` после выбора поставщика. Валидация Caddy 2.11.9 и HTTP-проверки подтвердили robots, заголовок noindex, отказ для admin API и маршрутизацию PL/EN. [Релиз Caddy](https://github.com/caddyserver/caddy/releases/tag/v2.11.9)

Из корня репозитория на доверенном хосте с Docker:

```sh
docker compose -p hoptrip-explore-preview -f docker-compose.rehearsal.yml -f docker-compose.explore-preview.yml up -d --build --wait
bash scripts/seed-explore-preview.sh
```

Для удалённого просмотра со своей машины открыть SSH-туннель и перейти на `http://localhost:58080/explore`.

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:58080:127.0.0.1:58080 REVIEW_HOST
```

Скрипт загружает записи пяти направлений из локального справочника и импортирует черновики без внешних API. Два запуска на чистой PostgreSQL 16 дали те же пять ID редакций и контрольные суммы. Подтверждены 25 мест, пять связей с активными направлениями, ноль записей согласования и ноль публикаций. Сверить тексты можно в исходниках [Рима](../apps/api/app/data/explore/it/rome.json), [Барселоны](../apps/api/app/data/explore/es/barcelona.json), [Парижа](../apps/api/app/data/explore/fr/paris.json), [Праги](../apps/api/app/data/explore/cz/prague.json) и [Кракова](../apps/api/app/data/explore/pl/krakow.json).

Веб-страница города отвечает 404, пока владелец отдельно не подтвердит тексты PL и EN. После этого выполнить `review` для каждой локали и `publish` только в базе preview, используя ID и контрольную сумму из результата импорта. Проверить обе языковые версии и переходы к перелётам. Редакционные решения фиксируются отдельно от временной базы, которая очищается при остановке контейнера БД.

Конфигурация проверена через Compose, сценарий загрузки — на изолированной PostgreSQL, прокси — на фактическом Caddy. Тесты штатного deploy-скрипта с заглушками прошли под WSL. Связанный запуск Linux-контейнеров ещё нужен: локальный Docker Desktop остался в `starting`. После контейнерной проверки остаются редакционная приёмка, решение по провайдеру и бюджету карты, CI для выпускаемого SHA и отдельное разрешение на production.

## Редакционная приёмка и выбор картографического слоя · 2026-12-02

Сверены тексты PL и EN для пяти городов и описания 25 мест с первичными источниками в карточках. Уточнены английские формулировки Барселоны, Праги и Кракова. Обновлены ссылки на официальный сайт Park Güell и страницу Барбакана Музея Кракова.

Обе локали приняты и опубликованы в закрытом Docker-предпросмотре. Идентификаторы редакций относятся к его временной базе. При переносе загрузить те же файлы, сверить контрольные суммы и использовать идентификаторы новой базы.

| Гид | Редакция в preview | Контрольная сумма |
| --- | ---: | --- |
| `cz/prague` | 7 | `d2e8854df44140f28aff0e4999bcd8c6db2450f4976ccd8343ee2a4359c27f3d` |
| `es/barcelona` | 8 | `6da44317ef5bb09986e65648817cd910ef8badcbaad1f76d0448a74359a6f098` |
| `fr/paris` | 3 | `03cbe76348031fab03939bef4fb899b0b26ed212a3839a67555b1d5bc9c37790` |
| `it/rome` | 4 | `44a0153782b0e17343c5f1fb8be622d05a5d3cc2347f3fafc00c4cef70c41c35` |
| `pl/krakow` | 9 | `e36861f461267bcaad571b8252ee6ca83a5cfa2c27ff2f2d56707cb0b9474acb` |

Для пилота выбран **Geoapify Free**, растровый слой `osm-carto` (256 px), бюджет **$0**. Тариф допускает коммерческий пилот в пределах лимитов, даёт 3000 кредитов в день и не переходит на платную подписку автоматически. Один стандартный растровый тайл стоит 0,25 кредита, то есть 12 000 тайлов в день, если квота расходуется только на карту. Норму запросов в секунду и статистику проверять отдельно. Провайдер описывает дневную квоту как мягкую и может ограничить доступ при превышении. [Тариф и лимиты](https://www.geoapify.com/pricing/), [кредиты за тайлы](https://www.geoapify.com/map-tiles/), [условия](https://www.geoapify.com/terms-and-conditions/), [поведение Free при превышении](https://www.geoapify.com/get-started-with-maps-api/).

Для закрытого предпросмотра нужен браузерный ключ с ограничением HTTP Referer на `http://localhost:58080/`. Для пилота используется отдельный ключ с ограничением на `https://hoptrip.pl/`. Для слоя и ссылки Geoapify использовать значения ниже. Интерфейс добавляет отдельную ссылку на OpenStreetMap для `osm-carto`. [Растровые тайлы и атрибуция](https://apidocs.geoapify.com/docs/maps/), [настройка ключей](https://myprojects.geoapify.com/help/api-keys/).

```dotenv
EXPLORE_PREVIEW_MAP_ENABLED=true
EXPLORE_PREVIEW_MAP_TILE_URL=https://maps.geoapify.com/v1/tile/osm-carto/{z}/{x}/{y}.png?apiKey=YOUR_RESTRICTED_BROWSER_KEY
EXPLORE_PREVIEW_MAP_ATTRIBUTION=Powered by Geoapify
EXPLORE_PREVIEW_MAP_ATTRIBUTION_URL=https://www.geoapify.com/
```

Живой слой проверить после подключения ключа. При выключенной карте доступны список мест и отдельные ссылки на Google Maps.

### Выпуск пилота · 2026-12-03

Локальный предпросмотр подтвердил загрузку слоя Geoapify, пять маркеров и обе подписи к карте на PL и EN. Отдельный ключ выпуска проверен на запросе с `Referer: https://hoptrip.pl/`. Для свежих тайлов посторонний Referer получил 401. В предпросмотре некоторые кешированные тайлы и запрос без Referer получили 200, поэтому в пилоте нужно наблюдать за использованием квоты Geoapify.

1. После успешного CI для релизного SHA выполнить штатный деплой с `EXPLORE_ENABLED=false`, `EXPLORE_MAP_ENABLED=false` и `EXPLORE_INDEXING_ENABLED=false`. Проверить текущий SHA, ревизию базы `0022_explore_guides`, готовность API и 404 на `/explore` и `/sitemap-explore.xml`.
2. Загрузить пять файлов через `python -m app.jobs.explore load-draft <file> --actor <operator> --apply` в установленном API-образе. Сверить контрольные суммы с таблицей выше. Для каждого фактического ID зарегистрировать `review` отдельно для `pl` и `en`, затем выполнить `publish` с подтверждённым хешем и текущей редакцией в `--expected`. Для первой публикации ожидаемая редакция равна 0. Пример команд находится в разделе E1.
3. В серверной конфигурации задать `EXPLORE_ENABLED=true`, `EXPLORE_MAP_ENABLED=true` и сохранить `EXPLORE_INDEXING_ENABLED=false`. Использовать HTTPS-шаблон `osm-carto` с ключом для `hoptrip.pl` в `EXPLORE_MAP_TILE_URL`, текст `Powered by Geoapify` в `EXPLORE_MAP_ATTRIBUTION` и `https://www.geoapify.com/` в `EXPLORE_MAP_ATTRIBUTION_URL`. Пересоздать API и web из текущего выпуска. Флаги считываются при запуске контейнеров.
4. Проверить в браузере индекс Explore и все пять гидов на обоих языках, ссылки на перелёты, карту, атрибуцию и основной каталог. Включить индексацию отдельным обновлением конфигурации только после публичной проверки. После включения убедиться, что sitemap Explore содержит 14 URL и объявлен в robots.txt.

Сбой картографического сервиса устраняется выключением `EXPLORE_MAP_ENABLED` и пересозданием web. Для снятия всего пилота выключить флаги Explore в API и web. Публикацию отдельного гида можно вернуть на предыдущую редакцию через `rollback` с проверкой ожидаемого текущего указателя. При техническом откате приложения схема базы сохраняется.
