---
name: frontend
description: >-
  Use this skill whenever building or modifying Angular standalone components,
  signals, reactive forms, services, guards, HTTP interceptors, block renderers,
  or SSR routes in frontend/.
---

# Frontend Skill

Follow these rules on every frontend feature in `frontend/`:

1. **Modern Angular**: Use standalone components, signals, typed Reactive Forms, and lazy-loaded feature routes (`loadChildren` / `loadComponent`).
2. **Separation of Concerns**: Keep components small and presentational; put all HTTP calls inside injectable services under `src/app/core/` or feature folders—never call `HttpClient` directly from components.
3. **Single Environment Source & No Secrets**: Read the API base URL only from `src/environments/environment.ts` (`environment.development.ts` in dev). Never store secrets or auth tokens in Angular code or `localStorage`; rely on `httpOnly` cookies (`withCredentials: true`) + CSRF header interceptor.
4. **UI States & Accessibility**: Handle loading, empty, and error states on every screen. Use semantic HTML, responsive layouts, keyboard navigation, and explicit `<label>` elements on every input.
5. **XSS Protection**: Never bypass Angular sanitization (`bypassSecurityTrustHtml`) or bind raw user content to `[innerHTML]`.
6. **Testing**: Write Vitest unit tests for every service, route guard, HTTP interceptor, block registry mapping, and stateful component, plus Playwright smoke tests when configured.
