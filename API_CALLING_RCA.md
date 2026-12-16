# Root Cause Analysis (RCA): Repeated & Unnecessary API Calls

> **Scope:** `restaurant-management-frontend` (`src/`)
> **Objective:** Identify every root cause of duplicate, cascading, and excessive API calls observed across the application, and provide concrete step-by-step resolutions aligned with [AGENTS.md](./AGENTS.md).

---

## Executive Summary

Repeated API calls in this codebase stem from **7 distinct architectural and React-lifecycle issues** rather than a single bug:

1. **Feedback loop in `TenantContext`** mutating `user` inside an effect that depends on `user` and `tenant`.
2. **Uncoordinated polling (`setInterval`)** on Orders, Bills, and Customers pages that runs even when tabs are hidden or requests are in flight.
3. **No store-level fetch guards (`condition` / TTL)** in Redux slices (`restaurants`, `branches`, `taxes`), causing every page mount to re-fetch master data.
4. **Per-page `LocationHierarchyBar` mounting & cascading `useEffect`s** resetting refs on every route change.
5. **Four separate Axios instances** (`apiClient`, `roleApiClient`, `tenantApiClient`, `userApiClient`) where 3 of them lack `GET` deduplication and each runs its own token-refresh lock.
6. **Missing `AbortController` cleanup** during `React.StrictMode` double-mounts and rapid filter changes.
7. **Redundant full-list re-fetches inside Redux mutation thunks** (`create`/`update`/`delete`) even when the mutation response already returns the updated entity.

---

## Step-by-Step Root Cause Analysis

### RCA 1: `TenantContext` Infinite/Repeated Re-Fetch Loop
- **Where:** `src/context/TenantContext.tsx` (lines 35–190)
- **What Happens Step by Step:**
  1. `loadTenantProfile` is wrapped in `useCallback(..., [user, isAuthenticated, updateCurrentUserProfile])` (line 162).
  2. Inside `loadTenantProfile`, lines 88–93 and 120–125 call `updateCurrentUserProfile({ tenant_id, tenant_name })`.
  3. `updateCurrentUserProfile` updates the `user` object in `AuthContext`.
  4. Updating `user` causes `loadTenantProfile` to get a new function reference.
  5. The `useEffect` at lines 166–190 depends on `[isAuthenticated, user?.id, user?.keycloak_id, user?.tenant_id, tenant, loadTenantProfile]`. Because `loadTenantProfile` and `tenant` changed, the `useEffect` fires **again**.
  6. Furthermore, there is no in-flight promise ref (`inFlightRef`), so `React.StrictMode` double-mounts in development trigger two parallel chains of `GET /users/my-profile` → `GET /tenants?limit=50` → `GET /tenants/{id}`.

#### How to Resolve
1. Remove `user` (the whole object) and `tenant` from `loadTenantProfile` and the `useEffect` dependency array; depend only on stable primitives (`isAuthenticated`, `user?.id`, `user?.tenant_id`).
2. Add an `inFlightTenantPromiseRef = useRef<Promise<TenantItem | null> | null>(null)` so concurrent calls coalesce to the same promise.
3. Only call `updateCurrentUserProfile` if `tenant_id` or `tenant_name` actually changed.

---

### RCA 2: Unconditional `setInterval` Polling Without Visibility or Overlap Guards
- **Where:**
  - `src/pages/admin/AdminOrdersPage.tsx` (lines 198–205) — polls `fetchOrders` every **8 seconds**.
  - `src/pages/admin/AdminCustomersPage.tsx` (lines 163–173) — polls `loadCustomers` every **8 seconds**.
  - `src/pages/admin/AdminBillsPage.tsx` (lines 122–136) — polls `fetchBills` + `fetchOrders` every **20 seconds**.
- **What Happens Step by Step:**
  1. When a user opens Orders, Customers, or Bills, `setInterval` starts firing unconditionally.
  2. Even if the browser tab is in the background (`document.hidden === true`), the window is minimized, or a modal/form is open, the app keeps hitting the backend every 8–20 seconds.
  3. In `AdminOrdersPage.tsx` and `AdminCustomersPage.tsx`, there is no `inFlightRef` guard; if the backend takes >8s to respond, a second identical request overlaps the first.

#### How to Resolve
1. Create a reusable `useVisibilityPolling(callback, intervalMs, enabled)` hook in `src/hooks/`:
   - Check `document.visibilityState === 'visible'` before firing.
   - Listen to `visibilitychange` to resume cleanly when the user returns to the tab.
   - Track an `isInFlightRef` to prevent overlapping requests.
   - Respect `AbortController` on unmount.
2. Increase polling intervals for non-kitchen views (e.g., 30s–60s for Customers and Bills) or replace with manual refresh / WebSocket / SSE when available.

---

### RCA 3: Missing Redux `condition` / Cache Guards (Every Page Re-Fetches Master Data)
- **Where:**
  - `src/store/slices/restaurantSlice.ts` (`fetchRestaurants`)
  - `src/store/slices/branchSlice.ts` (`fetchBranches`)
  - `src/pages/admin/AdminMenuPage.tsx` (lines 74–85)
  - `src/pages/admin/AdminBranchesPage.tsx` (lines 91–94)
  - `src/pages/admin/AdminBillsPage.tsx` (lines 122–130)
  - `src/pages/admin/AdminCustomersPage.tsx` (lines 140–143)
  - `src/components/qr/BranchQRManagerCard.tsx` (lines 40–43)
- **What Happens Step by Step:**
  1. Navigating between Admin pages unmounts the old page and mounts the new page.
  2. Almost every page dispatches `fetchRestaurants(...)` and `fetchBranches(...)` unconditionally in `useEffect(..., [])` on mount.
  3. Because `fetchRestaurants` and `fetchBranches` have no `condition` option in `createAsyncThunk` and no `lastFetchedAt` / `hasLoaded` state, Redux executes a fresh network request on every single route transition—even if the data was fetched 2 seconds ago.

#### How to Resolve
1. Add `hasLoaded: boolean` and `lastFetchedAt: number | null` (plus `force?: boolean` param) to `RestaurantState`, `BranchState`, and `TaxState`.
2. Add a `condition` callback to `createAsyncThunk`:
   ```ts
   {
     condition: (params, { getState }) => {
       if (params?.force) return true;
       const { isLoading, lastFetchedAt } = getState().restaurants;
       if (isLoading) return false;
       if (lastFetchedAt && Date.now() - lastFetchedAt < 60_000) return false;
       return true;
     },
   }
   ```
3. This guarantees that navigating across Admin pages reuses cached Redux data within the TTL window and never fires duplicate concurrent fetches.

---

### RCA 4: `LocationHierarchyBar` Resets Refs on Route Changes & Fires Cascading Effects
- **Where:** `src/components/admin/LocationHierarchyBar.tsx` (lines 41–145)
- **What Happens Step by Step:**
  1. `LocationHierarchyBar` is rendered inside individual pages rather than persisted in `AdminLayout`, so every route change resets `loadedRestaurantForBranches = useRef('')`.
  2. Line 45 checks `if (restaurants.length > 0) return;` — if a tenant has `0` restaurants or `loadingRestaurants` is already `true`, it dispatches `fetchRestaurants` again.
  3. Line 76 checks `if (loadedRestaurantForBranches.current === selectedRestaurantId && branches.length > 0) return;` — if `branches.length === 0`, the guard fails and re-fetches on re-renders.
  4. Line 144 includes `onChange` in `useEffect` dependencies. Any parent passing an inline `onChange={(loc) => ...}` re-triggers `onChange` on every parent render.

#### How to Resolve
1. Guard fetches using Redux `isLoading` / `hasLoaded` (see RCA 3) instead of `items.length > 0`.
2. Store `onChange` in a `useRef` (`onChangeRef.current = onChange`) so it does not trigger the `useEffect` when a parent passes an unmemoized callback.
3. Track `loadedRestaurantForBranches` without requiring `branches.length > 0` (an empty branch list for a valid restaurant is still a completed fetch).

---

### RCA 5: Isolated Axios Clients Bypass `GET` Deduplication & Duplicate `/auth/refresh`
- **Where:**
  - `src/services/api.ts` (has `inFlightGetRequests` deduplication)
  - `src/services/roleApiClient.ts` (no `GET` deduplication, separate refresh lock)
  - `src/services/tenantApiClient.ts` (no `GET` deduplication, separate refresh lock)
  - `src/services/userApiClient.ts` (no `GET` deduplication, separate refresh lock)
- **What Happens Step by Step:**
  1. `roleApiClient`, `tenantApiClient`, and `userApiClient` each call `axios.create(...)` independently without wrapping `.get()` in `inFlightGetRequests`.
  2. Any concurrent identical `GET` requests to `/roles`, `/tenants`, or `/users` (e.g., StrictMode double-mounts or `TenantContext` + `AdminUsersPage` mounting together) hit the network twice.
  3. Each client maintains its own `isRefreshing` boolean and queue (`failedQueue`, `roleRefreshQueue`, `tenantRefreshQueue`, `userRefreshQueue`). When an access token expires while multiple microservices are called at once, up to **4 parallel `POST /auth/refresh` requests** can fire simultaneously.

#### How to Resolve
1. Extract `attachGetDeduplication(axiosInstance)` into a shared utility (e.g., `src/services/httpDedupe.ts`) and apply it to `apiClient`, `roleApiClient`, `tenantApiClient`, and `userApiClient`.
2. Centralize all 401 token refresh queueing into a single shared mutex in `src/lib/jwt.ts` (`refreshTokenSingleFlight`) so at most **one** `/auth/refresh` request runs across the entire app regardless of which microservice returned 401.

---

### RCA 6: Cascading Mount Effects & Missing `AbortController` in Pages
- **Where:**
  - `src/pages/admin/AdminOrdersPage.tsx` (lines 117–174): `useEffect` 1 fetches restaurants + all branches (`limit: 100`); `useEffect` 2 (`[selectedRestaurantId]`) immediately fetches branches *again* on mount (`selectedRestaurantId = ''`).
  - `src/pages/admin/AdminMenuPage.tsx` (lines 74–116): `useEffect` 1 fetches restaurants, updates `selectedRestaurantId`, which triggers `useEffect` 2 (`fetchBranches`), which triggers `fetchMenusByBranch`.
  - `src/pages/admin/AdminRolesPage.tsx` (lines 216–226) & `src/pages/admin/AdminUsersPage.tsx` (lines 339–352): `loadRoles` / `loadEmployees` depend on `[resolvedTenantId, tenantLoading]`. As `TenantContext` transitions `tenantLoading: false -> true -> false` and resolves `tenantId`, these effects fire 2–3 times in a row.
- **What Happens Step by Step:**
  1. Effects fire before `TenantContext` finishes resolving (`tenantLoading === true` or `!resolvedTenantId`), then fire **again** once `resolvedTenantId` arrives.
  2. In `React.StrictMode` (`src/main.tsx`), mount → unmount → remount fires raw service calls twice because `AbortController` signals are not passed to `apiClient` / `roleApiClient` / `userApiClient`.

#### How to Resolve
1. Wait for tenant readiness before firing tenant-scoped requests:
   ```ts
   if (tenantLoading || !resolvedTenantId) return;
   ```
2. Pass `AbortController.signal` into service `GET` calls and call `controller.abort()` in `useEffect` cleanup; ignore `ERR_CANCELED` in `catch` blocks.
3. In `AdminOrdersPage.tsx`, do not run both `initData` (`branchService.getBranches`) and the `[selectedRestaurantId]` branch fetch on initial mount when `selectedRestaurantId` is empty.

---

### RCA 7: Redundant Full-List Re-Fetches After Mutations
- **Where:**
  - `src/store/slices/restaurantSlice.ts` (lines 63, 79, 90)
  - `src/store/slices/branchSlice.ts` (lines 53, 69, 85)
- **What Happens Step by Step:**
  1. `createRestaurant`, `updateRestaurant`, `createBranch`, `updateBranch`, and `deleteBranch` each call `dispatch(fetchRestaurants(...))` or `dispatch(fetchBranches(...))` immediately after the mutation succeeds.
  2. Even though the `POST`/`PUT` response already returns the created/updated entity (and `DELETE` knows the deleted `id`), the app fires an extra `GET` for the entire list.

#### How to Resolve
1. Update `state.items` directly inside `extraReducers` on `fulfilled` (prepend on create, replace by ID on update, filter out by ID on delete).
2. Remove the redundant `dispatch(fetchRestaurants(...))` / `dispatch(fetchBranches(...))` calls from mutation thunks.

---

## Prioritized Action Plan

| Priority | Fix | Impact | Files |
| :--- | :--- | :--- | :--- |
| **P0** | Fix `TenantContext` dependency loop + add `inFlightRef` | Stops cascading `/users/my-profile` & `/tenants` loops on every session | `src/context/TenantContext.tsx` |
| **P0** | Add `condition` + TTL cache to `restaurantSlice` & `branchSlice` | Eliminates duplicate `GET /restaurants` & `GET /branches` on every route switch | `src/store/slices/restaurantSlice.ts`, `src/store/slices/branchSlice.ts` |
| **P1** | Share `GET` deduplication & single-flight token refresh across all 4 Axios clients | Stops duplicate `/roles`, `/users`, `/tenants` calls and parallel `/auth/refresh` | `src/services/api.ts`, `roleApiClient.ts`, `tenantApiClient.ts`, `userApiClient.ts`, `src/lib/jwt.ts` |
| **P1** | Gate `setInterval` polling on `document.visibilityState === 'visible'` + in-flight ref | Stops background tab API spam every 8s–20s | `AdminOrdersPage.tsx`, `AdminCustomersPage.tsx`, `AdminBillsPage.tsx` |
| **P2** | Stabilize `LocationHierarchyBar` `onChange` ref & guard `AdminRolesPage`/`AdminUsersPage` on `tenantLoading` | Eliminates mount-time double/triple fetches | `LocationHierarchyBar.tsx`, `AdminRolesPage.tsx`, `AdminUsersPage.tsx`, `AdminOrdersPage.tsx` |
| **P2** | Pass `AbortController.signal` in `useEffect` service calls | Cancels stale requests on StrictMode remount & rapid filter switches | `src/services/*.service.ts`, Admin pages |
| **P3** | Update Redux state in `extraReducers` instead of re-fetching after mutations | Removes redundant `GET` after `POST`/`PUT`/`DELETE` | `restaurantSlice.ts`, `branchSlice.ts` |
