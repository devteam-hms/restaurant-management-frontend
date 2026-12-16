# AGENTS.md — Frontend Architecture, Design & API Integration Governance

> **Role:** Senior Frontend Architect Governance Guide
> **Scope:** All UI, state, routing, mapping, animation, and API integration work in `restaurant-management-frontend`.
> **Primary Directive:** **Performance first.** Every architectural, styling, animation, and data-fetching decision must minimize bundle size, prevent unnecessary re-renders, avoid layout thrashing, and keep Time-to-Interactive (TTI) fast.

---

## 1. Tech Stack & Verified Versions

| Layer | Library | Governing Notes |
| :--- | :--- | :--- |
| **Core** | `react` (`^18.3.1`), `react-dom` (`^18.3.1`), `typescript` (`^5.7.3`) | Strict TypeScript (`"strict": true`). Always use `@/*` path aliases (`src/*`). |
| **Build & Test** | `vite` (`^6.1.0`), `vitest` (`^3.2.7`), `@testing-library/react` | Run `npm run build` (`tsc -b && vite build`) and `npm test` (`vitest run`) before handoff. |
| **Styling** | `tailwindcss` (`^3.4.17`), `clsx`, `tailwind-merge` | Use semantic CSS-variable tokens from `src/index.css` & `tailwind.config.js`. Compose classes with `cn()` from `@/lib/utils`. |
| **Icons** | `lucide-react` (`^0.475.0`) | Import individual named icons only (tree-shakable). Never import `* as Icons`. |
| **Animation** | `motion` (`^12.4.7`) | Import from `'motion/react'`. GPU-composited properties only (`transform`, `opacity`). |
| **Maps** | `leaflet` (`^1.9.4`), `react-leaflet` (`^4.2.1`) | Heavy dependency — **must** be lazy-loaded and cleaned up on unmount. |
| **State** | `@reduxjs/toolkit` (`^2.15.0`), `react-redux` (`^9.3.1`) | Use typed hooks (`useAppDispatch`, `useAppSelector`) from `@/store/hooks`. |
| **Routing** | `react-router-dom` (`^6.28.0`) | Nested routes with `ProtectedRoute` and route-level `React.lazy` + `Suspense`. |
| **Notifications** | `sonner` (`^2.0.8`) | **Never** import `sonner` directly in features; use `@/utils/toast` (deduplicated) and `GlobalToaster`. |
| **HTTP Client** | `axios` (`^1.7.9`) | **Never** call `axios` or `fetch` directly in components/pages; use `apiClient` (`@/services/api`) via `src/services/*.service.ts`. |

---

## 2. Directory & Module Architecture

Respect the established separation of concerns:

```text
src/
├── components/
│   ├── common/          # Reusable design-system primitives (Button, Card, Modal, Table, Input, etc.)
│   ├── layout/          # Shell chrome (AdminSidebar, AdminTopbar)
│   ├── location/        # Leaflet map subcomponents (LocationMap, DraggableMarker, LocationSearch)
│   ├── notifications/   # GlobalToaster (Sonner host)
│   └── <domain>/        # Feature-scoped components (admin, customer, qr, roles, tenant, users)
├── context/             # Cross-cutting UI contexts (e.g. ThemeContext)
├── hooks/               # Reusable custom hooks
├── layouts/             # Route-level layouts (AdminLayout)
├── lib/                 # Low-level utilities (cn, jwt, token-storage)
├── pages/               # Route entrypoints (auth/, admin/)
├── routes/              # AppRoutes.tsx, ProtectedRoute.tsx
├── services/            # Axios instance (api.ts) & domain *.service.ts modules
├── store/               # Redux store (index.ts, hooks.ts, slices/*Slice.ts)
├── types/               # Domain TypeScript interfaces (*.ts)
└── utils/               # Cross-cutting helpers (apiError.ts, toast.ts)
```

### Dependency Direction Rules
1. `components/common` **must not** import from `pages/`, `store/`, or `services/`. Keep primitives pure and prop-driven.
2. `pages/` orchestrate `store/` thunks/selectors, `services/`, and `components/`.
3. `services/` **must not** import from `store/` or `components/`. Services return typed data and throw normalized errors; callers or interceptors handle UI feedback.
4. `types/` **must** remain dependency-free (type-only imports if cross-referencing).

---

## 3. Performance-First Mandate (Non-Negotiable)

### 3.1 Bundle & Code Splitting
- **Route-Level Splitting:** All non-critical pages (especially `src/pages/admin/*` and `TenantRegistrationPage`) **must** be loaded via `React.lazy(() => import(...))` wrapped in a `<Suspense fallback={<LoadingSkeleton />}>` boundary inside `AppRoutes.tsx`.
- **Heavy Library Isolation:** `leaflet` / `react-leaflet` and `LocationPickerMap` / `LocationMap` **must** be dynamically imported (`React.lazy`) so pages without maps never download Leaflet JS/CSS on initial load.
- **Vendor Chunking:** In `vite.config.ts`, configure `build.rollupOptions.output.manualChunks` to isolate stable vendor chunks (`react-vendor`, `redux-vendor`, `motion-vendor`, `leaflet-vendor`, `lucide-vendor`) for optimal browser caching.
- **Tree-Shaking Discipline:**
  - `lucide-react`: Always `import { Search, Plus } from 'lucide-react'`.
  - `motion`: Always `import { motion, AnimatePresence } from 'motion/react'` (and prefer `LazyMotion` + `domAnimation` for bundles with high animation usage).

### 3.2 React Rendering & Memoization
- **No Unstable Inline Objects/Functions in Hot Paths:** Do not pass freshly created object literals (`style={{ ... }}`), arrays, or inline callbacks into memoized children, large `<Table>` rows, or `motion.*` props inside lists.
- **Targeted Memoization:**
  - Wrap expensive list rows, table cells, and map markers (`DraggableMarker`) in `React.memo`.
  - Use `useMemo` for derived filtering/sorting/aggregation of `menus`, `orders`, `bills`, and `customers`.
  - Use `useCallback` for handlers passed to memoized children or `useEffect` dependencies.
- **Virtualization / Pagination:** Never render unbounded lists (>50–100 rows) in the DOM at once. Enforce server-side pagination (`page`, `limit`) or windowing for orders, bills, customers, and audit tables.

### 3.3 Media & Assets
- `BackgroundVideo.tsx` and images must use `loading="lazy"`, explicit `width`/`height` (or aspect-ratio containers) to prevent Cumulative Layout Shift (CLS = 0), and pause/unload off-screen media.

---

## 4. Design System & UI Governance

### 4.1 Semantic Tokens & Theming (Tailwind CSS)
The app supports **Dark** (default, warm near-black `#0c0b0a` + champagne gold `#d4a853`) and **Light** (warm ivory `#fbf9f5` + antique gold `#b88a36`) themes via CSS custom properties in `src/index.css` and `tailwind.config.js`.
- **Forbidden:** Hardcoded hex/rgb colors in JSX (e.g., `bg-[#151310]`, `text-white`, `border-gray-800`).
- **Required:** Always use semantic theme tokens:
  - Surfaces: `bg-background`, `bg-surface`, `bg-surface-secondary`, `bg-surface-tertiary`
  - Text: `text-foreground`, `text-muted`, `text-muted-dark`
  - Brand/Accent: `bg-primary`, `hover:bg-primary-hover`, `text-primary-foreground`
  - Borders & Elevation: `border-border`, `border-border-subtle`, `border-border-gold`, `shadow-luxury`, `shadow-luxury-hover`
  - Status: `text-success`, `text-danger`, `text-warning` (and `/10` or `/20` opacity modifiers for badges)
- **Class Merging:** Always use `cn(...)` (`@/lib/utils`) when accepting `className` overrides on reusable components.
- **Reuse First:** Before creating any new UI primitive, check `src/components/common/` (`Button`, `Card`, `Badge`, `Input`, `CustomSelect`, `Modal`, `ConfirmDialog`, `Table`, `LoadingSkeleton`).

### 4.2 Motion & Animation (`motion/react`)
- **GPU-Only Properties:** Animate **only** `opacity`, `x`, `y`, `scale`, and `rotate`. **Never** animate `width`, `height`, `top`, `left`, `margin`, `padding`, or `box-shadow` continuously (causes main-thread layout/paint thrashing).
- **AnimatePresence:** Wrap conditional mounts (like `Modal`, drawers, dropdowns) in `<AnimatePresence>` with explicit `initial`, `animate`, and `exit` states.
- **Reduced Motion & Restraint:**
  - Respect `prefers-reduced-motion` (configure `<MotionConfig reducedMotion="user">` at the app root or use `useReducedMotion()`).
  - Keep micro-interaction durations snappy (`150ms–250ms`, ease-out). Avoid staggered entrance animations on large data tables (>10 items) as they delay perceived interactivity.

### 4.3 Icons (`lucide-react`)
- Standardize stroke/sizing via Tailwind classes (`w-4 h-4` inside buttons/inputs, `w-5 h-5` in nav/toasts, `shrink-0` in flex containers).
- Always include `aria-hidden="true"` on decorative icons and `aria-label` on icon-only buttons.

### 4.4 Notifications (`sonner` + `@/utils/toast`)
- **Single Source of Truth:** Always call `toast.success()`, `toast.error()`, `toast.warning()`, `toast.info()` from `@/utils/toast` (which provides 2,000ms deduplication) or `showApiErrorToast(error, title)` from `@/utils/apiError`.
- **Never** mount a second `<Toaster />`; `GlobalToaster` is already configured with theme awareness and luxury styling.

### 4.5 Maps (`leaflet` + `react-leaflet`)
- Import `'leaflet/dist/leaflet.css'` only inside the lazy-loaded map module (`LocationMap.tsx`).
- Guard `map.flyTo(...)` with coordinate delta checks (avoid redundant camera animations) and call `map.invalidateSize()` when maps mount inside animated `Modal`s or tabs.
- Throttle/debounce reverse-geocoding requests on `dragend` / map click to prevent API spam.
- Always clean up timers, event listeners, and custom Leaflet controls on unmount.

---

## 5. API Integration & Networking Governance

### 5.1 Centralized Client & Service Layer
- **All HTTP calls** go through `apiClient` (`@/services/api`), which configures:
  - `baseURL` from `import.meta.env.VITE_API_BASE_URL` (default `http://localhost:8000/api/v1`) and a `25000ms` timeout.
  - **In-flight `GET` deduplication:** Identical concurrent `GET` requests (without a custom `AbortSignal`) are automatically coalesced.
  - **Proactive Token Refresh & 401 Queue:** Request interceptor calls `ensureFreshAccessToken`; response interceptor queues concurrent 401s behind a single `/auth/refresh` call.
- **Service Modules (`src/services/*.service.ts`):**
  - Export cohesive, strictly-typed functions per domain (e.g., `orderService`, `menuService`, `branchService`).
  - Every service function must declare explicit TypeScript request/response types from `src/types/`. Never use `any` for API payloads.

### 5.2 Cancellation, Debouncing & Caching
- **AbortController Support:** Search, autocomplete (`LocationSearch`), and filterable list requests triggered by typing or route/tab switches **must** accept and forward `{ signal?: AbortSignal }` to `apiClient.get(url, { params, signal })` and abort stale requests in `useEffect` cleanup.
  - *Note:* Passing `signal` bypasses `apiClient`'s `GET` deduplication intentionally so per-caller cancellation works cleanly.
- **Debounce User Input:** Debounce search/geocoding inputs (`250ms–400ms`) before firing API calls.
- **No Waterfall Requests:** Fetch independent resources in parallel (`Promise.all` or parallel thunk dispatches) rather than sequentially awaiting one before starting the next.

### 5.3 Error Handling (FastAPI + Pydantic Contract)
- Always parse errors with `extractErrorMessage(error, fallback)` or `showApiErrorToast(error, title)` from `@/utils/apiError`.
- `extractErrorMessage` handles FastAPI `422` validation arrays (`detail[].loc` + `msg`), string/object `detail`, standard HTTP status codes (`400`, `401`, `403`, `404`, `409`, `500`, `502`), and `ERR_NETWORK` / `ECONNABORTED`.
- **Silent Cancellations:** Always ignore `axios.isCancel(error)` / `error.code === 'ERR_CANCELED'` in `catch` blocks so aborted requests never trigger error toasts.

---

## 6. State Management Governance (`@reduxjs/toolkit` + `react-redux`)

### 6.1 Global vs. Local State Boundary
- **Redux Store (`src/store/slices/*`):** Use **only** for shared, cross-route, or persistent domain state (`restaurants`, `branches`, `menus`, `orders`, `bills`, `customers`, `taxes`).
- **Local Component State (`useState` / `useReducer`):** Use for ephemeral UI state (modal open/close, form drafts, active tab, search input text, hover/selection state). Never pollute Redux with transient UI flags.

### 6.2 Slices, Thunks & Selectors
- **Typed Hooks:** Always use `useAppDispatch` and `useAppSelector` from `@/store/hooks`. Never import raw `useDispatch`/`useSelector`.
- **Granular Selectors:** Select the smallest slice of state needed (e.g., `useAppSelector((s) => s.orders.items)` rather than `useAppSelector((s) => s.orders)`).
- **Memoized Selectors:** Use `createSelector` from `@reduxjs/toolkit` for any selector that filters, maps, or derives new object/array references to prevent cascading re-renders.
- **Loading & Error States:** Track per-operation status (`idle | loading | succeeded | failed`) and `error: string | null` cleanly; avoid clearing existing list data during background refreshes unless intentional (prefer stale-while-revalidate UX with subtle loading indicators).
- **Non-Serializable Payloads:** Keep Redux state strictly serializable. Only ignore explicit upload paths (e.g., `payload.file`) in `serializableCheck` if unavoidable.

---

## 7. Routing & Security Governance (`react-router-dom`)

- **Portal Isolation:** Wrap all authenticated admin routes in `<ProtectedRoute requiredPortal="admin">` inside `AppRoutes.tsx`.
- **RBAC Enforcement:** Enforce permission checks at both route and action-button levels using types from `@/types/permissions`.
- **Token Hygiene:** Never log JWTs, refresh tokens, or PII to `console`. Manage tokens exclusively through `@/lib/token-storage`.
- **Navigation:** Use `<Link>` or `useNavigate()` for internal navigation; never use `window.location.href` for in-app routes (except hard auth-expiry resets if required).

---

## 8. Agent Verification Checklist

Before considering any task complete, verify:
1. **Type-Safety & Build:** `npm run build` (`tsc -b && vite build`) passes with zero errors.
2. **Tests:** `npm test` (`vitest run`) passes; new business logic, slices, or critical UI flows have unit/integration tests in `src/__tests__/`.
3. **Performance Check:**
   - Are new heavy components/routes lazy-loaded (`React.lazy` + `Suspense`)?
   - Are `AbortController` signals wired for cancellable `GET` requests?
   - Are `motion` animations restricted to `transform` / `opacity`?
   - Are Redux selectors granular/memoized?
4. **Design Compliance:** Zero hardcoded colors, `cn()` used for class composition, `@/utils/toast` used instead of raw `sonner`.
