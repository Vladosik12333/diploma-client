# diploma-client

Diploma project: the web UI of the travel planner. Users create trips and generate AI sightseeing plans for them.
It only talks to `diploma-gateway` (`VITE_API_BASE_URL`, default `http://localhost:8080/api`).

Sibling repos in `../`: `diploma-gateway`, `diploma-trip-service`, `diploma-plan-service`.

## Commands

- Type-check (the only check to run by default): `npx vue-tsc --build`
- Dev server: `npm run dev` (port 4040). Build: `npm run build`.
- Node `^22.18.0 || >=24.12.0`.

## Working rules

- Do not run tests, start the dev server, or open the app in a browser unless explicitly asked. Type-check only.
- Questions and opinions get an answer or proposal; change code only on an explicit request.
- Prefer minimal, simple code.
- Keep types in `src/services/*.ts` in sync with the backend DTOs (`diploma-trip-service`, `diploma-plan-service`).

## Code conventions

- Vue 3 SFCs with `<script setup lang="ts">`, TypeScript strict (`noUncheckedIndexedAccess`).
- 2-space indent, single quotes, no semicolons. Imports use the `@/` alias with `.ts` extensions.
- `src/services/*.ts`: one file per backend resource. `fetch` calls, typed with `ApiResponse<T>`
  (`{ data, message, success }`), throw `Error` with a user-facing message on failure. Shared constants and limits
  (e.g. `MAX_TRIP_DAYS`, `MAX_TRAVELERS_COUNT`) live next to the API calls and mirror backend limits.
- UI: PrimeVue 4 components with the preset in `src/theme.ts`; forms with `@primevue/forms` + Zod
  (`zodResolver`). Styles are scoped SCSS using tokens from `src/assets/_tokens.scss`; use `:deep()` for PrimeVue
  internals.
- Components live in `src/components/<feature>/<Component>/<Component>.vue`; routed pages in `src/pages`.
- Use British "travellers" in UI text.

## Current state

- Trip side is up to date with `diploma-trip-service`:
  - GeoNames city autocomplete (`geonameId`, `city`, `country`);
  - travel mode (`WALK`, `PUBLIC_TRANSPORT`, `CAR`), travellers 1–10, trips up to 3 days;
  - meals per day 0–3 (`MAX_MEALS_PER_DAY`); no budget.
- Plan side is up to date with `diploma-plan-service`:
  - no provider choice: the backend uses OpenAI only and its configured model; the generate request is
    `{ tripId }`, the plan shows its `model`;
  - each variant carries an optional `review` (1–5 scores; the toolbar shows `overall`);
  - plan items carry `placeId`, `name`, `googlePlaceId`, `importance` and `issues: PlanItemIssueType[]`; the
    backend sorts items by day and start time and computes `durationMinutes` and `travelMinutes` (gap since the previous item of the day); the UI does no
    time maths or sorting;
  - `TripPlan.vue`: plans as scrollable tabs ("Plan N · Provider", spinner while generating), an info line
    (provider · model · date), a progress line of statuses (Ready: all done; Failed: only the last step, shown as
    "Failed" in red, since the backend does not record the failed stage) and each day as a timeline (time range,
    travel row "40 min on foot" between stops, overlap warning).
- Form controls share `line-height: 1.25rem` in `CreateTripDialog.vue` so selects match input heights.
- Missing: GeoNames attribution in the UI (required by CC BY).
- `PlanItemIssueType` mirrors the optimizer's rules (`NOT_FOUND`, `PERMANENTLY_CLOSED`, `DUPLICATE`,
  `CLOSED_AT_VISIT_TIME`, `NOT_ENOUGH_TRAVEL_TIME`), labelled in `TripPlan.vue` (`ISSUE_LABELS`).
- Stale until step 5 of Plans: `PlanReview.budgetFit` (the budget is gone).

## Plans

The project roadmap lives in `../diploma-plan-service/CLAUDE.md` (Plans).
