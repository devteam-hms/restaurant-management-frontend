# API Calling Fix Report

> **Reference:** [API_CALLING_RCA.md](./API_CALLING_RCA.md) (preserved read-only and unmodified)
> **Scope:** `restaurant-management-frontend` (`src/`)

---

## 1. Original RCA Findings Summary

`API_CALLING_RCA.md` identified 7 root causes of repeated, duplicate, cascading, and unnecessary API calls:
1. **RCA 1 (P0):** `TenantContext` feedback loop mutating `user` inside an effect depending on `user` and `tenant`.
2. **RCA 2 (P1):** Unconditional `setInterval` polling in Orders, Customers, and Bills pages without visibility or overlap guards.
3. **RCA 3 (P0):** Missing Redux `condition` and TTL cache guards in `restaurantSlice`, `branchSlice`, and `taxSlice`.
4. **RCA 4 (P2):** `LocationHierarchyBar` resetting refs on route changes, checking `items.length > 0`, and including `onChange` in `useEffect` dependencies.
5. **RCA 5 (P1):** Four isolated Axios clients (`apiClient`, `roleApiClient`, `tenantApiClient`, `userApiClient`) with duplicate/missing `GET` deduplication and separate `/auth/refresh` locks.
6. **RCA 6 (P2):** Cascading mount effects firing before `TenantContext` settles, duplicate initial branch fetch in `AdminOrdersPage`, and missing `AbortController` cancellation.
7. **RCA 7 (P3):** Redundant full-list `GET` dispatches after `create`, `update`, and `delete` mutations in `restaurantSlice` and `branchSlice`.

---

## 2. Root Causes Confirmed

All **7 root causes** were confirmed against the live codebase:
- **RCA 1:** Confirmed in `src/context/TenantContext.tsx` (`loadTenantProfile` depended on `user` and called `updateCurrentUserProfile`; `useEffect` depended on `tenant` and `loadTenantProfile`; no in-flight promise lock).
- **RCA 2:** Confirmed in `AdminOrdersPage.tsx` (8s raw `setInterval`), `AdminCustomersPage.tsx` (8s raw `setInterval` firing 4 calls per tick without in-flight guard), and `AdminBillsPage.tsx` (20s raw `setInterval` without `visibilitychange` resume).
- **RCA 3:** Confirmed in `restaurantSlice.ts`, `branchSlice.ts`, and `taxSlice.ts` (no `condition` callback, no `hasLoaded`/`lastFetchedAt`).
- **RCA 4:** Confirmed in `LocationHierarchyBar.tsx` (`restaurants.length > 0`, `branches.length > 0`, and `onChange` in `useEffect` deps).
- **RCA 5:** Confirmed in `roleApiClient.ts`, `tenantApiClient.ts`, and `userApiClient.ts` (each had separate `is*Refreshing` locks and lacked `GET` coalescing).
- **RCA 6:** Confirmed in `AdminOrdersPage.tsx` (both `initData` and `[selectedRestaurantId]` fetched `getBranches` on mount without `AbortController`), `AdminRolesPage.tsx`, and `AdminUsersPage.tsx` (`tenantLoading` in `useCallback` deps and missing `if (tenantLoading || !resolvedTenantId) return;` guards).
- **RCA 7:** Confirmed in `restaurantSlice.ts` and `branchSlice.ts` (every mutation thunk dispatched `fetchRestaurants` or `fetchBranches`).

---

## 3. Partially Confirmed or Nuanced Findings

- **RCA 2 (`AdminBillsPage.tsx`):** Already had `pollInFlightRef` and a `document.hidden` check inside `loadData`, though it still used a raw `setInterval` without `visibilitychange` catch-up.
- **RCA 3 (`branchSlice.ts` & `restaurantSlice.ts`):** A global `lastFetchedAt` alone would have broken restaurant switching (`fetchBranches({ restaurant_id: 'r2' })` after `'r1'`). Cache TTL was therefore scoped by `lastQueryKey` (serialized query params).
- **RCA 6 (`AdminMenuPage.tsx`):** Already uses Redux `fetchRestaurants` and `fetchBranches`, so adding `condition` + `lastQueryKey` caching in RCA 3 resolves its route-mount duplication without needing extra page-level hacks.

---

## 4. Files Created & Modified

### Created
- `src/hooks/useVisibilityPolling.ts`
- `src/services/httpDedupe.ts`
- `src/__tests__/tenantContextSingleFlight.test.tsx`
- `src/__tests__/useVisibilityPolling.test.ts`
- `src/__tests__/masterDataCacheAndMutations.test.ts`
- `src/__tests__/httpDedupeAndRefresh.test.ts`
- `API_CALLING_FIX_REPORT.md`

### Modified
- `src/context/TenantContext.tsx` (RCA 1)
- `src/context/AuthContext.tsx` (RCA 1)
- `src/store/slices/restaurantSlice.ts` (RCA 3, RCA 7)
- `src/store/slices/branchSlice.ts` (RCA 3, RCA 7)
- `src/store/slices/taxSlice.ts` (RCA 3)
- `src/lib/jwt.ts` (RCA 5)
- `src/services/api.ts` (RCA 5)
- `src/services/roleApiClient.ts` (RCA 5)
- `src/services/tenantApiClient.ts` (RCA 5)
- `src/services/userApiClient.ts` (RCA 5)
- `src/services/branch.service.ts` (RCA 6)
- `src/services/restaurant.service.ts` (RCA 6)
- `src/components/admin/LocationHierarchyBar.tsx` (RCA 4)
- `src/pages/admin/AdminOrdersPage.tsx` (RCA 2, RCA 6)
- `src/pages/admin/AdminCustomersPage.tsx` (RCA 2)
- `src/pages/admin/AdminBillsPage.tsx` (RCA 2)
- `src/pages/admin/AdminRolesPage.tsx` (RCA 6)
- `src/pages/admin/AdminUsersPage.tsx` (RCA 6)

---

## 5. Changes Implemented for Each RCA & Technical Explanation

- **RCA 1 (`TenantContext.tsx`, `AuthContext.tsx`):** Replaced `user` and `tenant` effect dependencies with `userRef` / `tenantRef`, added `inFlightLoadRef` promise coalescing, and made `updateCurrentUserProfile` a no-op when values are unchanged.
- **RCA 2 (`useVisibilityPolling.ts`, `AdminOrdersPage.tsx`, `AdminCustomersPage.tsx`, `AdminBillsPage.tsx`):** Centralized polling into `useVisibilityPolling`, which skips ticks when `document.visibilityState === 'hidden'`, blocks overlapping in-flight polls, resumes via `visibilitychange` when elapsed, and lowers Customers polling from 8s to 30s.
- **RCA 3 (`restaurantSlice.ts`, `branchSlice.ts`, `taxSlice.ts`):** Added `hasLoaded`, `lastFetchedAt`, `lastQueryKey`, `force?: boolean`, and `createAsyncThunk` `condition` guards with a 60s TTL. Failed requests leave `hasLoaded` unchanged for retry; empty `[]` responses mark `hasLoaded = true`.
- **RCA 4 (`LocationHierarchyBar.tsx`):** Replaced `restaurants.length > 0` / `branches.length > 0` guards with `restaurantsLoaded` / `loadingRestaurants` and `loadedRestaurantForBranches` ref tracking; stabilized `onChange` via `onChangeRef`.
- **RCA 5 (`httpDedupe.ts`, `jwt.ts`, `api.ts`, `roleApiClient.ts`, `tenantApiClient.ts`, `userApiClient.ts`):** Extracted `attachGetDeduplication` and applied it to all 4 Axios clients; centralized 401 refresh into `refreshAccessTokenSingleFlight` in `jwt.ts` so concurrent 401s across any client share one `POST /auth/refresh`.
- **RCA 6 (`branch.service.ts`, `restaurant.service.ts`, `AdminOrdersPage.tsx`, `AdminRolesPage.tsx`, `AdminUsersPage.tsx`):** Added `{ signal?: AbortSignal }` support + `ERR_CANCELED` passthrough; eliminated the duplicate initial `getBranches` call on `AdminOrdersPage` mount; guarded `AdminRolesPage` and `AdminUsersPage` effects on `if (tenantLoading || !resolvedTenantId) return;` and removed `tenantLoading` from `useCallback` dependencies.
- **RCA 7 (`restaurantSlice.ts`, `branchSlice.ts`):** Removed post-mutation `dispatch(fetchRestaurants(...))` and `dispatch(fetchBranches(...))` calls and updated `state.items` / `state.total` / selected entities directly in `extraReducers` `.fulfilled` handlers.

---

## 6. Verification & Test Results

### Executed & Verified (Prior to Folder Move)
- **RCA 1 Regression (`npm test` + `npm run build`):**
  - Executed after RCA 1 changes while the workspace path was active: **5 test files, 15 tests passed** (including `src/__tests__/tenantContextSingleFlight.test.tsx`), and `tsc -b && vite build` passed with exit code `0`.

### Pending Local Execution (Not Yet Run After RCA 2–7 Edits)
- **Why not executed in this session:** The project directory was moved on disk from `d:\rms new\restaurant-management-newfrontend (3)` to `d:\rms new\rms new final\restaurant-management-newfrontend (3)`, so the session's shell tool working directory no longer exists.
- **Commands to run in `d:\rms new\rms new final\restaurant-management-newfrontend (3)`:**
  - `npm test` (runs all Vitest suites including `useVisibilityPolling.test.ts`, `masterDataCacheAndMutations.test.ts`, and `httpDedupeAndRefresh.test.ts`)
  - `npm run build` (`tsc -b && vite build`)
- **Live Browser / Playwright E2E Verification:** Not executed in this session (no running backend/frontend server or browser session attached).

---

## 7. Remaining Issues & Recommended Future Improvements

1. **Page-level direct service calls (`AdminOrdersPage.tsx`, `AdminCustomersPage.tsx`):** `AdminOrdersPage` still stores local `restaurants`/`branches` state via `restaurantService`/`branchService` instead of reading from the cached Redux `restaurants`/`branches` slices; migrating it to Redux selectors would further share cache across routes.
2. **Real-time Kitchen/Billing Updates:** Polling (`useVisibilityPolling`) is now visibility-safe and non-overlapping, but replacing 8s–20s polling with Server-Sent Events (SSE) or WebSockets would eliminate periodic `GET` traffic entirely.
3. **Verify `API_CALLING_RCA.md` Integrity:** `API_CALLING_RCA.md` was not modified at any point.
