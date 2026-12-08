# Mapaso Elementary School Website

Public website and staff portal for Mapaso Elementary School. The site is built to be reusable: school-specific content is kept in a single configuration file and the `public/assets/` folder.

## Features

- Public school website with a publication banner, About pages, and a directory of related websites
- Homepage "Latest news" that updates automatically from the school's Facebook page ([FACEBOOK-SETUP.md](FACEBOOK-SETUP.md))
- Staff portal with Firebase Authentication and three roles: `school_admin`, `teacher`, `developer`
- School Reports, Learning Materials, and HR Matters document workspaces backed by Google Drive
- Upload tracking dashboard fed by real-time Firestore data
- Account management, audit logging, and a feedback form, served by Google Apps Script backends
- Firebase is loaded only on the login and portal routes

## Tech stack

React 19, TypeScript, Vite 7, React Router 7, Firebase (Authentication and Firestore), Google Drive API, Google Apps Script.

## Getting started

### Prerequisites

- Node.js 20.19 or later
- A Firebase project, required only for the staff portal

### Installation

```bash
npm ci
npm run dev
```

The development server runs at http://localhost:5173. The public pages work without any environment configuration.

### Environment variables

Copy `.env.example` to `.env.local` and fill in the values. Do not commit `.env.local`.

| Variable | Description |
|---|---|
| `VITE_FIREBASE_*` | Firebase web app configuration (six values) |
| `VITE_GOOGLE_CLIENT_ID` | OAuth client ID used for Google Drive access |
| `VITE_AUDIT_SCRIPT_URL` | Deployed URL of `gscripts/AuditLog.gs` |
| `VITE_FEEDBACK_SCRIPT_URL` | Deployed URL of `gscripts/Feedbacks.gs` |
| `VITE_FACEBOOK_FEED_URL` | Deployed URL of `gscripts/FacebookFeed.gs`. Optional: without it the homepage shows a link to the Facebook page instead of posts. |

The values are embedded at build time, so rebuild after you change them.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run typecheck` | Run the TypeScript compiler without emitting files |
| `npm run build` | Type-check and build for production into `dist/` |
| `npm run preview` | Serve the production build locally |

## Configuration

School data is defined in `src/config/config.js`. This includes the school name, motto, theme colors, school head, About pages, related websites, and footer logos. Asset paths in this file are relative to `public/`.

| Asset | Location |
|---|---|
| School logo | `public/assets/logo/school-logo.png` |
| Footer logos | `public/assets/logo/` |
| School head photo (5:6) | `public/assets/school-head.png` |
| Welcome banner logos | Listed in `school.bannerLogos` |
| Publication banner images (up to 4, 1600 × 700) | Listed in `school.heroImages`, each with `src` and `alt` |
| Website snapshots (16:9) | `public/assets/websites/` |

File names are case-sensitive on most hosts.

To use the site for another school, edit `config.js`, replace the assets, and create a separate Firebase project with its own `.env.local`.

## Staff portal setup

Setup for Firebase, Firestore rules, the first administrator account, the Google Drive OAuth client, and the Apps Script services is documented in [GOOGLE-SETUP.md](GOOGLE-SETUP.md).

Access control is enforced by `firestore.rules`. Role checks in the client only hide routes and controls. Publish the rules again whenever they change:

```bash
npx firebase-tools deploy --only firestore:rules
```

### Document workspaces

Administrators create sections and link each folder to a Google Drive folder by its URL. Staff need edit access to a Drive folder to upload to it.

A folder can restrict uploads to a filename pattern, such as `{schoolName}_{teacherName}`, and to a set of file types. These checks run in the browser only. Google Drive does not enforce them.

Deleting a file removes it from Drive. Its submission record is kept and marked as deleted. Removing a folder record from the portal does not delete the Drive folder.

## Project structure

```
src/
  components/   Layout and shared UI components
  config/       School data, navigation, and portal page definitions
  features/     Authentication, roles, and route guards
  lib/          Firebase, Google Drive, and Apps Script clients
  pages/        Public and portal pages
  routes/       Router configuration
  styles/       Global stylesheet
  types/        Configuration types
gscripts/       Google Apps Script backends, deployed separately
```

## Extending the site

| Task | Steps |
|---|---|
| Add an About page | Add an entry to `aboutPages` in `config.js`. To give the page custom content, add a route such as `about/school-history` in `src/routes/router.tsx`. It takes priority over `about/:slug`. |
| Add a public page | Create the page component, register its route in `router.tsx`, and add a link in `src/config/navigation.ts`. |
| Add a portal page | Add an entry to `src/config/portal.ts`. It generates both the sidebar link and the protected route. |

## Deployment

### Firebase Hosting

```bash
npm run build
npx firebase-tools login
npx firebase-tools use --add
npx firebase-tools deploy
```

This deploys both the site and `firestore.rules`.

### Vercel

Import the repository and add the variables from `.env.example` to the project settings. Then add the deployed domain to both:

- the authorized domains in Firebase Authentication
- the JavaScript origins of the OAuth client

`firebase.json`, `vercel.json`, and `vite.config.ts` share the same SPA rewrite and security headers. Keep them in sync.

## Troubleshooting

| Problem | Solution |
|---|---|
| "Sign-in is temporarily unavailable" | `.env.local` is missing or incomplete. Add it to the project root and restart the server. |
| "This account has no access to the portal" | The `users/{uid}` document must exist, its ID must match the user's UID, and it must have a valid `role`. |
| "Could not load your account" or permission errors | Publish the current `firestore.rules` and check that the Firestore database exists. |
| OAuth "invalid origin" | Add the exact origin, without a trailing slash, to the OAuth client. |
| Homepage "We couldn't load the latest news" | See the troubleshooting table in [FACEBOOK-SETUP.md](FACEBOOK-SETUP.md). |
| Drive folder cannot be opened or uploaded to | Enable the Drive API and confirm that the user's Google account can edit the folder. Apps in testing mode only allow listed test users. |

`npm audit` reports an advisory in `@grpc/grpc-js`. That package is used only by Firestore on Node.js servers, not in the browser. Do not run `npm audit fix --force`, as it downgrades Firebase.
