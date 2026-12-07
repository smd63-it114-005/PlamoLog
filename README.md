# PlamoLog — Full-Stack 3-Tier Scale Model Kit Management Platform

PlamoLog is a three-tier web application designed for scale model builders (Gunpla, MODEROID, Kotobukiya, and custom mecha kits) to catalog model kits with box art, log build sessions, track paint inventories, save custom airbrush paint recipes, and post star-rated model reviews.

---

## 3-Tier System Architecture

| Tier | Node / Host | IP Address | Stack & Responsibilities |
| :--- | :--- | :--- | :--- |
| **Presentation Tier** | `VM1-Frontend` | `192.168.100.10` | **Nginx** serving static HTML5/CSS3/Vanilla JS (`index.html`, `journals.html`, `paints.html`, `profile.html`, `login.html`, `register.html`) and reverse-proxying `/api/*` requests to `VM2`. Client-side HTML5 `<canvas>` compression converts uploaded box art into Base64 JPEG strings. |
| **Application Tier** | `VM2-Backend` | `192.168.100.20` | **Node.js & Express** REST API managed via `systemd` (`plamolog-api.service`). Handles bcrypt password hashing, 6-digit OTP email multi-factor authentication (MFA), JWT session authorization, server-side search/filter/sort queries, and Mongoose ODM validation. |
| **Data Tier** | `VM3-Database` | `192.168.100.30` | **MongoDB** storing `users`, `kits` (including embedded Base64 box-art data URLs), `journalentries`, `paints`, `reviews`, and `recipes` collections. |

---

## Key Features & Milestone 3 Deliverables

1. **Two-Step OTP Multi-Factor Authentication (MFA) & JWT Sessions**
   * Registration and login verify credentials via `bcrypt`, issue a time-limited 6-digit OTP code, and grant a signed 2-hour JWT stored in `localStorage` (`plamolog_token`).
2. **Model Kit Catalog with API Search, Filter, Sort & Box-Art Persistence**
   * Server-side query filtering and sorting (`GET /api/kits?search=...&manufacturer=...&sort=...`) across kit titles, grades, and manufacturers (`newest`, `oldest`, `title_asc`, `title_desc`).
   * Authenticated builders can add kits, update build statuses (`Backlog`, `In Progress`, `Completed`), and upload compressed box-art images directly to MongoDB.
3. **Per-Model Reviews & Rating System**
   * Interactive **Reviews & Comments** modal on every kit card calculating average 1–5 star ratings and storing builder feedback (`GET` / `POST` `/api/kits/:id/reviews`).
4. **Builder Profile, Custom Paint Recipes & Saved Builds**
   * Authenticated **My Profile** dashboard (`profile.html`) aggregating each builder's custom paint mix formulas (with hex color swatches, thinner ratios, and target kits), saved build journal entries, and posted model reviews.
5. **Build Journals & Paint Inventory**
   * Dedicated trackers for logging build milestones/hours spent (`journals.html`) and managing lacquer/acrylic/enamel paint bottles (`paints.html`).

---

## REST API Reference

### Authentication & Profile
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new builder account (`username`, `email`, `password`). |
| `POST` | `/api/auth/login` | Public | Validate credentials and dispatch a 6-digit OTP verification code. |
| `POST` | `/api/auth/verify-mfa` | Public | Verify the 6-digit OTP code and return a signed JWT token. |
| `GET` | `/api/auth/me` | Bearer JWT | Verify active session and return current builder metadata. |
| `GET` | `/api/profile` | Bearer JWT | Fetch the authenticated builder's custom recipes, saved build logs, and reviews. |

### Model Kits & Reviews
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/kits` | Public | List kits with optional `?search=`, `?manufacturer=`, and `?sort=` query params. |
| `POST` | `/api/kits` | Bearer JWT | Create a new model kit entry (with optional Base64 box-art image). |
| `PATCH` | `/api/kits/:id` | Bearer JWT | Update a kit's build status or box-art image. |
| `DELETE` | `/api/kits/:id` | Bearer JWT | Delete a model kit from the catalog. |
| `GET` | `/api/kits/:id/reviews` | Public | Retrieve all star ratings and comments for a specific kit. |
| `POST` | `/api/kits/:id/reviews` | Bearer JWT | Post a 1–5 star rating and review comment for a kit. |
| `DELETE` | `/api/reviews/:id` | Bearer JWT | Delete a review entry. |

### Custom Paint Recipes, Build Journals & Paints
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/recipes` | Bearer JWT | Save a custom paint mix recipe (`title`, `targetKit`, `ingredients`, `thinnerRatio`, `swatchHex`). |
| `DELETE` | `/api/recipes/:id` | Bearer JWT | Remove a custom paint recipe from the user's profile. |
| `GET` / `POST` | `/api/journals` | Public / JWT | Fetch all build logs or create a new build session entry. |
| `DELETE` | `/api/journals/:id` | Bearer JWT | Delete a build journal entry. |
| `GET` / `POST` | `/api/paints` | Public / JWT | Fetch paint inventory or add a new paint bottle. |
| `PATCH` / `DELETE` | `/api/paints/:id` | Bearer JWT | Update stock status or delete a paint entry. |

---

## Repository Structure

```text
plamolog-repo/
├── backend/
│   └── server.js          # Express REST API, Mongoose schemas, OTP MFA & JWT middleware
├── frontend/
│   ├── index.html         # Model kit catalog, API search/filter/sort bar & reviews modal
│   ├── app.js             # Catalog logic, canvas image compression & reviews client
│   ├── profile.html       # Builder profile dashboard & custom paint recipe form
│   ├── profile.js         # Profile aggregation, recipe CRUD & saved build rendering
│   ├── journals.html      # Build journals UI
│   ├── journals.js        # Build journals CRUD client
│   ├── paints.html        # Paint inventory UI
│   ├── paints.js          # Paint inventory CRUD client
│   ├── login.html         # Two-step password + OTP MFA login flow
│   ├── register.html      # Builder registration page
│   └── styles.css         # Shared dark-mode UI theme
└── README.md              # Architecture & API documentation
