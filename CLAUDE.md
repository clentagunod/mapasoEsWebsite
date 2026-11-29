# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

| Command | Purpose |
|---|---|
| `npm ci` | Install exact locked versions (Node >= 20.19) |
| `npm run dev` | Vite dev server on port 5173 (bound to 0.0.0.0) |
| `npm run typecheck` | `tsc --noEmit`, also type-checks `src/config/config.js` via JSDoc |
| `npm run build` | Typecheck, then production build to `dist/` |
| `npm run preview` | Serve the built `dist/` |
| `npx firebase-tools deploy --only firestore:rules` | Publish `firestore.rules` |

There is **no test runner and no linter** configured. `npm run typecheck` (strict, with `noUnusedLocals`/`noUnusedParameters`) is the main automated check, so run it after every change. Do not run `npm audit fix --force`: it downgrades Firebase (the `@grpc/grpc-js` warning only affects server-side Node use).

## Architecture

React 19 + Vite + TypeScript SPA using `react-router` v7 data routers. There are two halves: a public school website and a staff portal at `/portal`. All styling is in one file, `src/styles/global.css`. Theme colors are CSS variables (`--primary`, `--primary-dark`, `--accent`) that `src/main.tsx` sets from config.

### School data lives in `src/config/config.js`
- This is plain JS with `@type {import('../types/school').SchoolConfig}`, checked by `allowJs`/`checkJs`. When you add a config field, update `src/types/school.ts` too.
- The site is meant to be reusable for other schools by editing only this file and `public/assets/`. Keep school-specific content out of components.
- Asset paths in config are relative to `public/`. Resolve them with `asset()` from `src/lib/asset.ts` so a non-root `BASE_URL` still works.
- `aboutPages` in config generates both the About dropdown links and the `about/:slug` pages. A specific route in `router.tsx` takes priority over the slug route.

### Routing and code-splitting (`src/routes/router.tsx`)
- Public routes are bundled eagerly and **must not import Firebase**.
- `/login` and `/portal` sit under a lazy `AuthShell` (which wraps them in `AuthProvider`), so Firebase only downloads on those routes. Keep new portal code behind `lazy` imports.
- Portal pages are defined once in `src/config/portal.ts` (path, label, icon, allowed `roles`). That single list drives both the sidebar and the protected routes. `portalRoute()` maps special paths (`school-reports`, `school-materials`, `hr-matters`, `settings`, `feedback`) to real page components. Any other path falls back to the placeholder `PortalPage` through `createPortalPage`.

### Auth and roles
- Firebase Auth handles identity. The Firestore `users/{uid}` document holds the `role`: `school_admin`, `teacher` or `developer` (see `src/features/auth/types.ts`). `AuthProvider` signs out any user whose profile is missing or whose role is not allowed.
- `ProtectedRoute` only gates the UI. **Real enforcement is in `firestore.rules`**. "Admin" in the rules means `school_admin` or `developer`. Any data-access change needs a matching rules change, and the user must then publish the rules.
- `src/lib/firebase.ts` exports `auth`/`db` as `null` when the `VITE_FIREBASE_*` env vars are missing. The public site must keep working without Firebase, so guard every use with the `firestore()`/`store()` helper pattern.

### Documents: Firestore metadata + Google Drive content
- School Reports, School Materials and HR Matters share one implementation, keyed by `DocumentKind`: `SchoolDocumentsPage` / `HrMattersPage`, `pages/portal/documents/*` and `useFolderWorkspace`.
- Firestore collections: `documentSections`, `documentFolders` (each folder links to a Drive folder ID), and `documentSubmissions` (an upload/deletion activity log that feeds the dashboard `SubmissionTracker`). Data access is in `src/lib/documentStore.ts` and uses real-time `onSnapshot`.
- HR folders belong to a single staff member through `staffUid` instead of a section. Only that staff member and admins can read them.
- File bytes never touch Firebase. `src/lib/googleDrive.ts` loads Google Identity Services on demand and calls the Drive REST API with an in-memory OAuth token (the `drive` scope). The token is lost on reload and is refreshed only after a user action.
- Filename patterns (`{token}` parts) and accepted types are validated client-side only, in `src/lib/documentNaming.ts`. Drive itself does not enforce them.
- Deleting a file removes it from Drive but keeps the submission record, which gets `deletedAt/By/ByName`. The rules allow only that one-time update.

### Google Apps Script backends (`gscripts/`)
- `AuditLog.gs` and `Feedbacks.gs` are deployed separately as Apps Script web apps. Their URLs are `VITE_AUDIT_SCRIPT_URL` and `VITE_FEEDBACK_SCRIPT_URL`. They are not part of the Vite build, so changes must be redeployed manually in Apps Script.
- `AuditLog.gs` holds a service-account credential. It **creates, updates and deletes Firebase Auth users and their `users/{uid}` docs**, because the rules forbid clients from creating users, deleting users or changing roles. It also writes the audit sheet. Developer-role events are not written to the audit sheet.
- The client reaches these services through `callAppsScript()` in `src/lib/gasTransport.ts`: a hidden form POST to an iframe, then JSONP polling by nonce, because Apps Script responses are opaque to `fetch`. Requests include the user's Firebase ID token. `recordAuditEvent` swallows errors on purpose.
- Full setup (script properties, OAuth client, sheets) is in `GOOGLE-SETUP.md`.

### Hosting
`firebase.json` and `vercel.json` both do the SPA rewrite to `index.html` and set the security headers. `Cross-Origin-Opener-Policy: same-origin-allow-popups` is required for the Google OAuth popup, and `vite.config.ts` sets it for dev too. Keep the three files in sync.
