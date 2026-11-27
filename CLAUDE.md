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
  - budget in the destination's local currency (no currency picker).
- Plan side is up to date with `diploma-plan-service`:
  - the provider select is filled from `GET /plan/v1/providers` (`{ provider, model }`); the user picks only the
    provider, the model is shown next to it;
  - plan items carry `placeId`, `importance` and `issues: PlanItemIssueType[]`; the backend sorts items by day and start time
    and computes `durationMinutes` and `travelMinutes` (gap since the previous item of the day); the UI does no
    time maths or sorting;
  - `TripPlan.vue`: plans as scrollable tabs ("Plan N · Provider", spinner while generating), an info line
    (provider · model · date), a progress line of statuses (Ready: all done; Failed: only the last step, shown as
    "Failed" in red, since the backend does not record the failed stage) and each day as a timeline (time range,
    travel row "40 min on foot" between stops, overlap warning).
- Form controls share `line-height: 1.25rem` in `CreateTripDialog.vue` so selects match input heights.
- Missing: GeoNames attribution in the UI (required by CC BY).

## Plans

1. Done: plans UI adapted to the current plan-service response (see "Current state").
2. Redesign the plans UI again once every stage in `diploma-plan-service` is ready (grounding, optimizer, review
   and regeneration loop), e.g. comparing INITIAL and OPTIMIZED, showing issues and review scores.
3. Add the auth UI once the auth service is ready (see `../diploma-gateway/CLAUDE.md` plans).
