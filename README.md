<div align="center">

![SupportSphere AI Banner](docs/images/banner.jpg)

# SupportSphere AI

**AI-Powered Complaint & Ticket Management Platform**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![CI](https://img.shields.io/github/actions/workflow/status/Shsrma/SupportSphere-AI/ci.yml?label=CI)](.github/workflows/ci.yml)

[Features](#-features) • [Architecture](#-architecture) • [Quick Start](#-quick-start) • [API Reference](#-api-reference) • [RBAC](#-role-based-access-control-rbac) • [Testing & CI](#-testing--ci)

</div>

---

## Overview

**SupportSphere AI** is a full-stack MERN complaint and ticket management platform built for educational institutions, universities, IT help desks, and support teams. It combines **Google Gemini AI** ticket triage (with deterministic keyword fallback) with multi-factor authentication (**JWT**, **Email/SMS OTP 2FA**, **Firebase social & phone sign-in**, and **WebAuthn passkeys**), **10-tier RBAC**, collaborative resolution threads, attachments, notifications, and analytics exports.

---

## ✨ Features

![AI-Powered Ticket Triage Workflow](docs/images/ai-workflow.jpg)

### 🤖 AI-Powered Ticket Analysis
When a ticket is created, [geminiService.js](server/services/geminiService.js) analyzes its title and description using Google Gemini (`gemini-1.5-flash`) — falling back cleanly to local keyword heuristics when `GEMINI_API_KEY` is unset or unavailable — to automatically populate:
- **Category:** `technical` · `hostel` · `academic` · `administrative` · `security` · `other`
- **Priority:** `low` · `medium` · `high` · `critical`
- **AI Summary:** Concise one-sentence overview of the issue
- **Suggested Action:** Step-by-step resolution guidance for support staff

*(Users can also explicitly override category and priority during creation.)*

### 🎫 Ticket Lifecycle & Collaboration
- Full CRUD, pagination, filtering (`status`, `category`, `priority`), and regex-safe literal search across titles and descriptions.
- **Statuses:** `pending` → `in_progress` → `resolved` → `closed` (support replies automatically move `pending` tickets to `in_progress`).
- **Collaborators:** Creators and authorized staff can add/remove collaborators by email; collaborators gain view and comment access.
- **Attachments:** Upload up to 5 files on tickets (2 on comments, 5 MB each) via Multer — stored in **Cloudinary** when configured, or local `/uploads` fallback.
- **In-App Notifications:** Automatic alerts for new tickets, status changes, assignments, comments, and collaborator additions.

### 📊 Analytics & Reporting
- KPI summary cards (total, resolved, pending/in-progress, closed, average resolution time).
- Category distribution and monthly trend charts powered by **Chart.js** (`react-chartjs-2`).
- Exportable reports using **jsPDF** and **html2canvas**.

---

## 🔐 Security & Multi-Factor Authentication

![Multi-Factor Security and RBAC](docs/images/security-rbac.jpg)

- **Email OTP Signup & 2FA Login:** 6-digit OTP verification codes (5-minute TTL in MongoDB) delivered via SMTP/Gmail or Twilio SMS, with console output fallback outside production.
- **Password Recovery:** OTP-verified forgot/reset password flow.
- **Firebase Sign-In:** Google, GitHub, Microsoft, and phone authentication — the server verifies Firebase ID tokens with the Admin SDK before trusting identity claims.
- **WebAuthn Passkeys:** Biometric / device-key authentication endpoints built with `@simplewebauthn/browser` and `@simplewebauthn/server`.
- **Hardening Middleware:** `helmet`, `express-rate-limit` (global + stricter `/api/auth` limiter), `express-validator`, bcrypt password hashing, JWT route guards, and Morgan HTTP logs streamed through Winston.

---

## 🛡️ Role-Based Access Control (RBAC)

SupportSphere AI enforces a 10-level symbolic role hierarchy across routes, controllers, and UI panels:

| Rank | Role | Scope / Description |
| :---: | :--- | :--- |
| 0 | `⚡ god_admin` | Full system access; bypasses role hierarchy restrictions |
| 1 | `👑 super_admin` | Complete administrative control (strictly below rank 0) |
| 2 | `🛡️ admin` | User, role, ticket, and analytics management |
| 3 | `⚜️ support_manager` | Team assignment, queue management, and ticket resolution |
| 4 | `⚙️ support_agent` | Respond to, update, and resolve tickets |
| 5 | `🤖 ai_reviewer` | Review AI suggestions (own/collaborating tickets only) |
| 6 | `📊 analytics_manager` | Analytics dashboard and report exports |
| 7 | `📁 organization_manager` | Organization-level management |
| 8 | `📁 verified_user` | Create, track, and collaborate on own tickets |
| 9 | `🔹 guest_user` | Minimal guest role |

**Hierarchy Rules**
- Non-god admins can only view and modify users strictly below their own rank.
- Users cannot promote anyone to their own rank or higher, or accidentally demote themselves out of admin roles.
- Ticket queue visibility is scoped by the `respond_to_complaints` permission (`support_agent` and above, plus `god_admin`).

---

## 🏗 Architecture

```mermaid
flowchart LR
    Client["React 19 + Vite 8\n(Tailwind CSS v4, Chart.js)"] -->|REST + JWT Bearer| API["Express 5 API\n(Helmet, Rate Limit, Winston)"]
    API --> DB[("MongoDB\n(Mongoose 9)")]
    API --> Gemini["Google Gemini API\n(+ Heuristic Fallback)"]
    API --> Firebase["Firebase Admin SDK\n(ID Token Verification)"]
    API --> Cloud["Cloudinary\n(or local /uploads)"]
    API --> Comms["Nodemailer (SMTP/Gmail)\n& Twilio SMS"]
```

### Ticket Workflow

```mermaid
stateDiagram-v2
    [*] --> pending: Ticket created + AI analysis
    pending --> in_progress: Support replies / updates status
    pending --> resolved: Creator or staff resolves
    in_progress --> resolved: Issue resolved
    resolved --> closed: Ticket closed
    closed --> [*]
```

---

## 🧰 Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, React Router 7, Axios, Framer Motion, Chart.js, Lucide Icons, jsPDF, html2canvas, React Hot Toast, Firebase JS SDK, `@simplewebauthn/browser` |
| **Backend** | Node.js, Express 5, Mongoose 9, JWT, bcryptjs, express-validator, Helmet, express-rate-limit, Multer, Nodemailer, Twilio, Cloudinary, Winston, Morgan, Firebase Admin SDK, `@simplewebauthn/server` |
| **Database** | MongoDB (local or Atlas) |
| **Testing & QA** | Jest 29, Supertest 7, ESLint (client & server), GitHub Actions |

---

## 📁 Project Structure

```text
SupportSphere-AI/
├── .github/workflows/ci.yml   # GitHub Actions (MongoDB 6, lint, test)
├── client/                    # React + Vite frontend
│   └── src/
│       ├── context/           # AuthContext & shared context
│       ├── layouts/           # MainLayout & DashboardLayout
│       ├── pages/             # Landing, Auth, Dashboard, Tickets, Admin, Settings
│       ├── routes/            # AppRoutes & ProtectedRoute
│       ├── services/          # Axios API instance & interceptors
│       ├── utils/             # Country codes & helpers
│       └── firebase.js        # Firebase client config & providers
├── docs/images/               # README visual assets
├── server/                    # Express + Mongoose backend
│   ├── config/                # MongoDB connection
│   ├── controllers/           # auth, ticket, admin, passkey, notification
│   ├── middleware/            # auth, role, upload, validate, error
│   ├── models/                # User, Ticket, Comment, Notification, Otp, Passkey
│   ├── routes/                # Express routers
│   ├── services/              # Gemini, Firebase Auth, Cloudinary, Email, SMS
│   ├── tests/                 # Jest + Supertest integration tests
│   ├── utils/                 # Logger, response/error helpers, seed scripts
│   └── validators/            # express-validator schemas
├── LICENSE                    # MIT License
└── package.json               # Root npm workspace scripts
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** 18+ (CI uses Node 20)
- **MongoDB** running locally (`mongodb://127.0.0.1:27017`) or a MongoDB Atlas URI

### 1. Clone & Install

```bash
git clone https://github.com/Shsrma/SupportSphere-AI.git
cd SupportSphere-AI
npm run install-all
```

### 2. Configure Environment Variables

Create `server/.env`:

```env
# Core (Required)
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/support_sphere
JWT_SECRET=replace_with_a_strong_random_secret

# WebAuthn / Frontend Origin
# Exact origin the frontend is served from (defaults to http://localhost:5173)
CLIENT_URL=http://localhost:5173

# AI Analysis (Optional — falls back to local heuristics when unset)
GEMINI_API_KEY=

# Firebase Auth Token Verification (Required for Google / GitHub / Microsoft / Phone sign-in)
FIREBASE_PROJECT_ID=

# Email Delivery (Optional in dev — prints to server console if unset; required in production)
# Option A: Gmail (use a Google App Password)
GMAIL_USER=
GMAIL_PASS=
# Option B: Any SMTP provider
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
MAIL_FROM=

# SMS OTP via Twilio (Optional — secondary channel alongside email)
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_PHONE_NUMBER=

# Cloudinary File Storage (Optional — falls back to local server/uploads/)
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

Optionally create `client/.env` if overriding the API URL (defaults to `http://localhost:5000/api`):

```env
VITE_API_URL=http://localhost:5000/api
```

### 3. Run the App

Start the backend (`http://localhost:5000`):

```bash
cd server
npm run dev
```

Start the frontend (`http://localhost:5173`):

```bash
cd client
npm run dev
```

### 4. Seed Sample Users *(Optional)*

Run from inside `server/utils` so `../.env` resolves to `server/.env`:

```bash
cd server/utils
node seedUsers.js
```

To promote an existing account to another role:

```bash
node promoteAdmin.js user@example.com "👑 super_admin"
```

---

## 🔌 API Reference

### Authentication — `/api/auth`
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/send-otp` | Public | Send 6-digit signup verification OTP |
| `POST` | `/api/auth/register` | Public | Register user with verified OTP |
| `POST` | `/api/auth/login` | Public | Verify password and send 2FA OTP |
| `POST` | `/api/auth/verify-2fa` | Public | Complete login with 2FA OTP and issue JWT |
| `POST` | `/api/auth/firebase` | Public | Sign in with a verified Firebase ID token |
| `POST` | `/api/auth/forgot-password` | Public | Send password-reset OTP |
| `POST` | `/api/auth/reset-password` | Public | Reset password with OTP |
| `GET` | `/api/auth/profile` | Private | Fetch authenticated user's profile |

### Passkeys — `/api/passkey`
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/passkey/register-options` | Private | Generate WebAuthn registration options |
| `POST` | `/api/passkey/register-verify` | Private | Verify and save passkey credential |
| `POST` | `/api/passkey/login-options` | Public | Generate WebAuthn login challenge |
| `POST` | `/api/passkey/login-verify` | Public | Verify passkey assertion and issue JWT |

### Tickets — `/api/tickets`
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/tickets` | Private | Create ticket (up to 5 attachments + AI analysis) |
| `GET` | `/api/tickets` | Private | List tickets (`status`, `category`, `priority`, `search`, `page`, `limit`) |
| `GET` | `/api/tickets/:id` | Private | Get ticket details (owner, collaborator, or staff) |
| `PUT` | `/api/tickets/:id` | Private | Update ticket fields, status, or assignment |
| `DELETE` | `/api/tickets/:id` | Admin | Hard-delete ticket and its comments |
| `POST` | `/api/tickets/:id/comments` | Private | Add comment (up to 2 attachments) |
| `GET` | `/api/tickets/:id/comments` | Private | Fetch chronological comment thread |
| `POST` | `/api/tickets/:id/collaborators` | Private | Add collaborator by email |
| `DELETE` | `/api/tickets/:id/collaborators/:userId` | Private | Remove collaborator |

### Admin — `/api/admin`
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/staff` | Staff | Retrieve active staff members |
| `GET` | `/api/admin/analytics` | Admin / Analytics | KPI metrics, category stats, and monthly trends |
| `GET` | `/api/admin/users` | Admin | List users at or below requester's rank |
| `PUT` | `/api/admin/users/:id/role` | Admin | Promote/demote user within hierarchy rules |

### Notifications — `/api/notifications`
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/notifications` | Private | Fetch latest 50 notifications |
| `PUT` | `/api/notifications/read-all` | Private | Mark all notifications as read |
| `PUT` | `/api/notifications/:id/read` | Private | Mark a single notification as read |

---

## 🧪 Testing & CI

From the repository root:

```bash
npm run lint     # Run ESLint across client and server
npm test         # Run Jest + Supertest suite (requires MongoDB on 127.0.0.1:27017)
npm run build    # Build production frontend bundle (client/dist)
```

[GitHub Actions CI](.github/workflows/ci.yml) runs on pushes and pull requests to `main` and `develop` using Node.js 20 and MongoDB 6.0, executing `npm run install-all`, `npm run lint`, and `npm test`.

---

## 🗺 Roadmap

- Align WebAuthn passkey controller with `@simplewebauthn/server` v13 API and add passkey/admin/notification tests
- Real-time notifications (WebSockets / Socket.IO)
- AI chat assistant & smarter ticket routing
- SLA monitoring & predictive analytics
- Multi-tenant organization support
- OCR & voice complaint submission

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m "Add your feature"`
4. Run checks (`npm run lint`, `npm test`, `npm run build`)
5. Push and open a Pull Request

---

## 👤 Author

**Ankur Sharma** — B.Tech Computer Science & Engineering

- GitHub: [@Shsrma](https://github.com/Shsrma)
- LinkedIn: [linkedin.com/in/ankur-s-52686427b](https://linkedin.com/in/ankur-s-52686427b)
- Portfolio: [ankursharma-20.netlify.app](https://ankursharma-20.netlify.app)

---

## 📄 License

This project is licensed under the **MIT License** — see [LICENSE](LICENSE) for details.

<div align="center">
  <sub>If you found SupportSphere AI useful, consider starring the repository ⭐</sub>
</div>
