# SyntaxArena

SyntaxArena is a coding practice and learning platform. You solve problems in an in-browser editor, compete in real-time 1v1 matches, take AI-generated aptitude tests, and use AI tools that explain how code runs.

**Live demo:** https://syntaxarena-frontend-2bpfjpcstq-uc.a.run.app/

---

## Features

| Area | What it does |
| --- | --- |
| **Practice** | AI-generated problems in Java, Python or JavaScript, a Monaco editor, a server-side code runner and AI solution validation. If generation fails, a built-in problem is used instead. |
| **Arena** | Real-time 1v1 matchmaking over WebSockets. Both players get the same problem, see each other's progress, and the first validated solution wins. |
| **Battle / Assessment** | Timed, camera-proctored sessions (face detection runs locally in the browser) against a simulated practice opponent. |
| **Aptitude** | AI-generated multiple-choice quizzes by topic, with explanations. |
| **Visualizer** | Step-by-step execution traces, code "stories", concept explanations at different levels and languages, and API flow diagrams. Results can be saved as documents. |
| **Docs** | A local document workspace with an AI assistant that can answer questions about a document or draft new ones. |
| **Resume Builder** | Upload a resume (PDF or image) for AI extraction, or fill in a form. Then enhance it with AI and export it to PDF. |
| **AI assistant** | A chat panel available on every screen. |
| **Dashboard** | Checklist, scheduled sessions and progress overview. |

Sign-in uses Firebase Authentication (Google or email/password). Every `/api` call is authenticated with the user's Firebase ID token.

## Tech stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Monaco Editor, Recharts, STOMP over SockJS, TensorFlow.js (BlazeFace), Firebase Auth
- **Backend:** Spring Boot 3.4 (Java 17), Spring Security with Firebase Admin token verification, STOMP WebSockets, Bean Validation
- **AI:** NVIDIA chat-completions API (problems, quizzes, chat, visualizer, validation) and Google Gemini (resume parsing; client-side hints)
- **Infrastructure:** Docker, nginx, Google Cloud Run

## Architecture

```text
Browser (React SPA)
  │  Firebase Auth → ID token
  │
  ├── /api/**  (REST, Bearer token) ─┐
  └── /ws/arena (STOMP over SockJS) ─┤
                                     ▼
                          Spring Boot backend
                            ├─ FirebaseAuthFilter  → verifies tokens
                            ├─ AI services         → NVIDIA / Gemini
                            ├─ ExecutionService    → runs Java / Python / JS with time, memory and output limits
                            └─ ArenaService        → in-memory matchmaking and sessions
```

In development, Vite proxies `/api` and `/ws` to `localhost:8080`. In production, nginx does the same (see `nginx.conf`).

## Getting started

### Prerequisites

- Node.js 20+
- Java 17 and Maven 3.9+. Alternatively, build and run the backend with Docker only.
- `python3` and `node` on the backend's `PATH`, for the code runner
- A Firebase project
- An NVIDIA API key (and a Gemini API key for resume parsing)

### 1. Firebase setup

1. In the Firebase console, open **Authentication → Sign-in method** and enable **Email/Password** and **Google**.
2. Under **Authentication → Settings → Authorized domains**, make sure `localhost` and your deployed domain are listed.
3. Under **Project settings → General → Your apps**, copy the web app config for the frontend.
4. Under **Project settings → Service accounts**, generate a private key for the backend. Never commit this file.

### 2. Frontend

Create a `.env` file in the project root (it is git-ignored):

```bash
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
# Optional: enables in-editor hints, problem variants and API diagrams
VITE_GEMINI_API_KEY=...
```

Then:

```bash
npm install
npm run dev        # http://localhost:3000
```

### 3. Backend

```bash
cd backend
export NVIDIA_API_KEY=...
export GEMINI_API_KEY=...
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
mvn spring-boot:run   # http://localhost:8080
```

Without `GOOGLE_APPLICATION_CREDENTIALS`, the backend starts but rejects every `/api` request with `401`.

#### Backend configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | HTTP port |
| `NVIDIA_API_KEY` | — | NVIDIA API key (required for AI features) |
| `NVIDIA_MODEL` | `nvidia/nemotron-3-nano-30b-a3b` | Chat model |
| `NVIDIA_BASE_URL` | `https://integrate.api.nvidia.com/v1` | API endpoint |
| `AI_TIMEOUT_SECONDS` | `90` | Upstream AI request timeout |
| `GEMINI_API_KEY` | — | Gemini API key (resume parsing) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model |
| `CORS_ALLOWED_ORIGINS` | `*` | Comma-separated allowed origins for HTTP and WebSocket |
| `EXECUTION_TIMEOUT_SECONDS` | `5` | Run time limit per submission |
| `EXECUTION_MAX_CONCURRENT` | `4` | Code runs allowed at the same time |

### Docker

```bash
# Frontend (nginx on :80) + backend (:8080)
NVIDIA_API_KEY=... GEMINI_API_KEY=... docker compose up --build
```

The backend image includes a JDK, Python and Node for the code runner. To verify logins, mount a service-account key and set `GOOGLE_APPLICATION_CREDENTIALS` on the `backend` service.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | TypeScript type check |
| `cd backend && mvn test` | Backend tests (security, validation, code runner, matchmaking) |

## Deployment

`deploy.sh` builds both images with Cloud Build and deploys them to Cloud Run. Set `PROJECT_ID` in the script, export `NVIDIA_API_KEY`, `GEMINI_API_KEY` and the `VITE_FIREBASE_*` variables, then run:

```bash
./deploy.sh
```

The frontend service proxies `/api` and `/ws` to the backend URL through nginx.

## Project structure

```text
├── App.tsx               # App shell and view switching
├── index.css             # Tailwind v4 theme and shared component styles
├── components/           # Navbar, editor, AI assistant, proctoring, error boundary
├── views/                # One file per screen (Practice/Battle, Arena, Visualizer, ...)
├── services/             # apiService (backend client), Firebase, client-side Gemini
├── hooks/                # Arena WebSocket and proctoring hooks
├── utils/storage.ts      # localStorage helpers
├── types.ts, constants.ts
└── backend/
    └── src/main/java/com/syntaxarena/backend/
        ├── config/       # Security, CORS, WebSocket, Firebase
        ├── controller/   # REST and STOMP endpoints
        ├── service/      # AI clients, code execution, arena matchmaking
        ├── model/        # Request/response models with validation
        ├── security/     # Firebase token filter
        └── web/          # Global error handling
```

## Known limitations

- There is no database. Arena sessions live in memory, and the leaderboard, profile, XP and streak figures come from sample data in `constants.ts`. Documents, settings and checklists are stored in the browser.
- The code runner enforces time, memory and output limits but is not a full sandbox. Run the backend in an isolated container.
- The Battle mode opponent is simulated. Real opponents are in the Arena.
- `VITE_GEMINI_API_KEY` is shipped to the browser. Restrict it in Google Cloud or leave it unset.

## License

MIT
