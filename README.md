# Multi-Tenant SaaS School Management System (SMS / School ERP)

A production-grade, multi-tenant SaaS School Management System built specifically for **Nursery, Primary, and Middle Schools (Nursery to Class 8)**.

---

## Core Architecture & Stack

- **Language:** JavaScript ES6+ only (strictly no TypeScript)
- **Multi-Tenancy:** Shared MongoDB database with strict logical `tenantId` isolation & subdomain routing (`<school>.yourschoolerp.com`, `admin.yourschoolerp.com`, `api.yourschoolerp.com`)
- **Backend:** Node.js, Express.js, MongoDB + Mongoose, JWT + Refresh Token Rotation, bcryptjs, Zod, Helmet, CORS, Rate Limit, Socket.IO, Swagger/OpenAPI, Vitest + Supertest
- **Frontend:** React.js, Vite, Tailwind CSS, Lucide React, React Router DOM, Redux Toolkit, TanStack Query, Axios, React Hook Form, Zod, Recharts

---

## Local Development Setup

### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npm run seed
npm run dev
```
- API runs at `http://localhost:5000`
- Swagger UI at `http://localhost:5000/api/v1/docs`
- Default Super Admin (seeded): `superadmin@yourschoolerp.com` / `SuperAdmin@123456`
- Run backend tests: `npm test`

### 2. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
- Frontend runs at `http://localhost:5173`
- Subdomain testing in local browser:
  - Apex (School Registration): `http://localhost:5173`
  - Super Admin Console: `http://admin.localhost:5173`
  - School Portal: `http://<subdomain>.localhost:5173` (e.g., `http://sunrise.localhost:5173`)
- Run frontend tests: `npm test`

---

## Documentation Index

1. [Software Requirements Specification](docs/01-software-requirements-specification.md)
2. [System Architecture Document](docs/02-system-architecture.md)
3. [Complete MongoDB Schema Design](docs/03-mongodb-schema-design.md)
4. [API Endpoint Documentation](docs/04-api-endpoint-documentation.md)
5. [Frontend Route Structure](docs/05-frontend-route-structure.md)
6. [RBAC Permission Matrix](docs/06-rbac-permission-matrix.md)
7. [Tenant Isolation Strategy](docs/07-tenant-isolation-strategy.md)
8. [Development Roadmap](docs/08-development-roadmap.md)
9. [Environment Configuration](docs/09-environment-configuration.md)
10. [Testing Strategy](docs/10-testing-strategy.md)
11. [Deployment & Backup Runbook](docs/11-deployment-and-backup-runbook.md)

---

## Development Status

See [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) and [CHANGELOG.md](CHANGELOG.md).
