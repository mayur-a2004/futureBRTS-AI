# Future OS - Universal Learning & Building Platform

A monorepo containing the complete Future OS platform with Education OS (Minerva), Builder OS (Antigravity), Marketing OS, and ERP Integration.

## 🏗️ Architecture

```
future-os/
├── apps/
│   ├── web/          # Next.js 15 Frontend (Port 3000)
│   ├── api/          # Express/TS API Gateway (Port 7001)
│   └── worker/       # Python FastAPI Worker (Port 8000)
├── packages/
│   ├── ui/           # Shared UI Components (Radix + Tailwind)
│   ├── db/           # Database Layer (Prisma + MongoDB + Redis)
│   ├── auth/         # Authentication (JWT + MFA + OIDC)
│   ├── erp/          # ERP Integration (OAuth2/PKCE + HMAC)
│   ├── ml/           # ML Models (IRT, SM-2, Predictions)
│   └── shared/       # Shared Utilities (Logger, Encryption, Utils)
└── worker/           # Python Worker Core Services
```

## 🚀 Quick Start

### Prerequisites

- Node.js 20+
- Python 3.11+
- PostgreSQL 15+
- MongoDB 6+
- Redis 7+
- Tesseract OCR
- pnpm (recommended) or npm

### Installation

```bash
# Clone and install
git clone <repo-url>
cd future-os

# Install dependencies
npm install

# Generate Prisma client
npm run db:generate

# Push database schema
npm run db:push

# Seed database (optional)
npm run db:seed

# Start all services
npm run dev
```

### Services

| Service | URL | Description |
|---------|-----|-------------|
| Frontend | http://localhost:3000 | Next.js 15 App |
| API Gateway | http://localhost:7001 | tRPC + REST API |
| Python Worker | http://localhost:8000 | ML, OCR, Scraping |
| Prisma Studio | http://localhost:5555 | Database GUI |

## 📦 Project Structure

### Apps

#### `apps/web` - Next.js 15 Frontend
- **Framework**: Next.js 15 App Router + React 19
- **Styling**: Tailwind CSS + Radix UI + Tailwind Animate
- **State**: TanStack Query + Zustand + Yjs (CRDT)
- **Auth**: NextAuth.js v5 (OIDC + PKCE + MFA)
- **Real-time**: Socket.io + Yjs CRDT

#### `apps/api` - Express/TS API Gateway
- **Framework**: Express + tRPC v11
- **Database**: Prisma (PostgreSQL) + Mongoose (MongoDB)
- **Auth**: JWT + OIDC/PKCE + MFA + Device Fingerprinting
- **Real-time**: Socket.io + Redis PubSub
- **Queues**: BullMQ + Redis

#### `apps/worker` - Python FastAPI Worker
- **Framework**: FastAPI + Uvicorn
- **ML**: scikit-learn, Prophet, ml-regression
- **OCR**: Tesseract + PaddleOCR + pdf2image
- **Scraping**: aiohttp + BeautifulSoup + yt-dlp + duckduckgo-search
- **Images**: OpenAI DALL-E 3, Replicate (SDXL, Midjourney)
- **Vision**: OpenAI GPT-4o
- **Code Execution**: Sandboxed subprocess with resource limits

### Packages

#### `packages/db` - Database Layer
- **Prisma Client**: PostgreSQL (Billing, Campaigns, Analytics, Audit)
- **Mongoose Models**: MongoDB (Chat, Workspaces, Education, ERP)
- **Redis**: Sessions, Cache, PubSub, BullMQ Queues
- **Vector DB**: Qdrant (Embeddings for RAG)

#### `packages/auth` - Authentication
- JWT Access/Refresh Tokens (HS256)
- OIDC/PKCE + MFA (TOTP) + Backup Codes
- Device Fingerprinting + Session Management
- Persona Detection (5 personas × 4 complexities × 7 languages)
- Impersonation for Admin Support

#### `packages/erp` - ERP Integration
- OAuth2/PKCE + Client Credentials Flow
- HMAC-SHA256 Signed Outbox Events
- School Data Sync (Curriculum, Teachers, Students)
- Homework/Exam/Attendance/Fees/Notices Sync
- Parent Portal + Teacher Tools
- Bulk Provisioning + Audit Logs

#### `packages/ml` - Machine Learning
- **IRT (3PL)**: Adaptive CAT Testing, Ability Estimation
- **SM-2**: Spaced Repetition Scheduling
- **Predictions**: Revenue Forecast, Churn Risk, Funding Probability, Feature Impact
- **Business Scoring**: 6-Component Composite Score

#### `packages/shared` - Shared Utilities
- **Logger**: Winston (Structured + Trace IDs)
- **Encryption**: AES-256-GCM + PBKDF2
- **Utils**: Date/Number/Currency Formatting, Validation, Crypto

## 🔧 Development

### Commands

```bash
# Start all services
npm run dev

# Start specific service
npm run web:dev      # Frontend only
npm run api:dev      # API Gateway only
npm run worker:dev   # Python Worker only

# Database
npm run db:generate  # Generate Prisma Client
npm run db:push      # Push schema changes
npm run db:migrate   # Run migrations
npm run db:studio    # Open Prisma Studio
npm run db:seed      # Seed test data

# Code Quality
npm run lint         # Lint all packages
npm run type-check   # TypeScript check
npm run format       # Prettier format
npm run test         # Run tests
npm run test:watch   # Watch mode

# Build
npm run build        # Build all
npm run build:prod   # Production build

# Clean
npm run clean        # Clean all build artifacts
```

### Environment Variables

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
# Edit .env with your values
```

Key variables:
- `DATABASE_URL` - PostgreSQL connection
- `MONGODB_URI` - MongoDB connection
- `REDIS_URL` - Redis connection
- `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` - JWT secrets
- `ENCRYPTION_KEY` - AES-256 encryption key
- `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` - LLM APIs
- `ERP_*` - ERP integration credentials
- `S3_*` - Object storage credentials

## 🗄️ Database Schema

### PostgreSQL (Prisma)
- **Users & Auth**: Users, Sessions, Referrals, Subscriptions
- **Economy**: Transactions, Token Packages, Referrals
- **Workspaces**: Workspaces, Members, Artifacts, Notes
- **Education**: Learning Paths, Tasks, Study Materials, Concept Mastery, SR Cards, Quiz Battles, Exams
- **Builder**: Projects, Business Profiles, Predictions, Competitors, Campaigns
- **ERP**: School Mappings, Outbox Events, Sync Logs, Submissions
- **Analytics**: Events, Funnels, Dashboards
- **Admin**: Settings, Feature Flags, Audit Logs, Announcements, Schools, Backups

### MongoDB (Mongoose)
- **Users**: Extended profiles, ERP tokens, Learning preferences, Gamification
- **Chat**: Sessions, Messages, Artifacts
- **Workspaces**: Yjs CRDT documents
- **Education**: Learning Paths, Tasks, Study Materials, Concept Mastery, Quiz Battles, Exams
- **ERP**: School Mappings, Outbox Events, Sync Logs, Submissions, Attendance
- **Analytics**: Events, Funnels, Custom Dashboards

## 🔐 Authentication Flow

1. **Registration**: Email/Password or OAuth (Google/GitHub)
2. **Email Verification**: Magic link sent via email
3. **Login**: JWT Access (15m) + Refresh (7d) tokens
4. **MFA**: Optional TOTP + Backup Codes
5. **Session**: Device fingerprinting + Automatic rotation
6. **Persona Detection**: Auto-detect from age/role → 5 personas × 4 complexities

## 🌐 API Endpoints

### tRPC Procedures (Main)
- `auth.*` - Register, Login, MFA, Password Reset
- `chat.*` - Sessions, Messages, Streaming, Feedback
- `workspace.*` - CRUD, Members, Artifacts, Yjs, Notes
- `education.*` - Learning Paths, Tasks, Study Materials, Quiz Battles, Exams, Analytics
- `builder.*` - Projects, Domain Analysis, Code Gen, Preview, Deploy, Roadmap
- `marketing.*` - Business Profile, Scoring, Predictions, Competitors, Campaigns, SEO
- `erp.*` - School Data, Teachers, Students, Parents, Admin, Files
- `analytics.*` - Events, Funnels, Cohorts, Dashboards, Real-time
- `economy.*` - Balance, Tokens, Subscriptions, Rewards, Referrals
- `admin.*` - Users, Settings, Feature Flags, Audit, Schools, Backups

### REST Endpoints
- `GET /health` - Health check
- `POST /execute` - Code execution
- `POST /ocr` - OCR processing
- `POST /document/process` - Document processing
- `POST /scrape` - Web scraping
- `POST /search` - Web search
- `POST /youtube/analyze` - YouTube analysis
- `POST /ml/infer` - ML inference
- `POST /image/generate` - Image generation
- `POST /vision/analyze` - Vision analysis

## 🧪 Testing

```bash
# Unit tests
npm run test

# Watch mode
npm run test:watch

# Coverage
npm run test -- --coverage

# E2E tests (requires running services)
npm run test:e2e
```

### Test Structure
- Unit tests: `*.test.ts` alongside source files
- Integration tests: `__tests__/integration/`
- E2E tests: `__tests__/e2e/`

## 📦 Deployment

### Docker (Production)

```bash
# Build images
docker compose -f docker-compose.prod.yml build

# Deploy
docker compose -f docker-compose.prod.yml up -d
```

### Kubernetes (GKE/EKS)

```bash
# Apply manifests
kubectl apply -f k8s/

# Check status
kubectl get pods -n future-os
```

### Environment-Specific Configs

| Environment | Replicas | Resources | Features |
|-------------|----------|-----------|----------|
| Development | 1 | 1CPU/2GB | All |
| Staging | 2 | 2CPU/4GB | All |
| Production | 3-10 | 4CPU/8GB | All + HA |

## 📊 Monitoring

- **Metrics**: Grafana + Prometheus
- **Logs**: Loki + Grafana
- **Traces**: Tempo + Grafana
- **Errors**: Sentry
- **Uptime**: Grafana Synthetic Monitoring

### Key Dashboards
- API Performance (RED metrics)
- Business KPIs (Revenue, Users, Engagement)
- System Health (CPU, Memory, Disk, Network)
- ERP Sync Health
- ML Model Performance

## 🔒 Security

- **OWASP ASVS Level 2** compliance target
- **SAST**: Semgrep in CI
- **DAST**: OWASP ZAP in staging
- **Dependencies**: npm audit + Snyk
- **Secrets**: HashiCorp Vault / AWS Secrets Manager
- **Encryption**: AES-256-GCM at rest, TLS 1.3 in transit
- **Rate Limiting**: Per-user + Global + IP-based
- **CSP/HSTS**: Strict headers

## 📝 License

Proprietary - Future OS Team

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

### Code Style
- TypeScript strict mode
- ESLint + Prettier
- Conventional Commits
- 100% TypeScript coverage target

## 📞 Support

- **Documentation**: `/docs` folder + `/docs` route
- **Issues**: GitHub Issues
- **Discord**: [Future OS Community](https://discord.gg/future-os)
- **Email**: support@futureos.ai

---

**Future OS** - Universal Learning & Building Platform  
*Empowering learners, builders, and businesses worldwide* 🚀