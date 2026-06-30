# NexisERP

AI-Driven Enterprise Resource Planning platform for a smartphone manufacturer — manages the full cycle from demand forecasting through production, procurement, and delivery.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, proxied at `/api`)
- `pnpm --filter @workspace/nexis-erp run dev` — run the frontend (port 23187, proxied at `/`)
- `pnpm --filter @workspace/scripts run seed` — seed database with demo data
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL`, `SESSION_SECRET`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + express-session
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- Frontend: React + Vite, TailwindCSS, shadcn/ui, Recharts, Framer Motion, wouter

## Where things live

- `lib/api-spec/openapi.yaml` — OpenAPI spec (source of truth for all API contracts)
- `lib/api-client-react/src/generated/` — generated React Query hooks
- `lib/api-zod/src/generated/` — generated Zod schemas
- `lib/db/src/schema/` — Drizzle ORM table definitions (one file per domain)
- `artifacts/api-server/src/routes/` — Express route handlers (auth, orchestrator, sales, production, inventory, supplier, finance, hr, llm)
- `artifacts/nexis-erp/src/pages/` — React page components for all 8 modules
- `artifacts/nexis-erp/src/components/AppShell.tsx` — sidebar nav + top bar shell
- `scripts/src/seed.ts` — database seeder

## Architecture decisions

- Session-based auth via express-session (SESSION_SECRET env var)
- Passwords stored as plaintext for demo purposes (not for production)
- All workflow state is stored in a single `workflow_state` row (single active cycle model)
- Forecasting is simulated — XGBoost/LSTM/Prophet/etc are mock model entries with stored accuracy metrics
- LLM module uses rule-based logic (no external AI API required) — generates contextual explanations from DB state
- The orchestrator acts as the single source of truth for workflow stage transitions

## Product

NexisERP has 8 modules:
1. **Orchestrator** — Central workflow control center, event log, module health, approval gates, workflow stage pipeline
2. **Sales Intelligence** — AI demand forecasting engine with AutoML leaderboard, historical chart, forecast sync, actual sales submission and model retraining
3. **Production Planning** — BOM viewer, material requirements calculator, production plan lifecycle (plan → start → complete)
4. **Inventory Management** — Raw materials ledger, finished goods, shortage detection, material receipt, movement log, reconciliation
5. **Supplier & Procurement** — Supplier directory, PO creation, PO approval submission, delivery confirmation
6. **Finance** — Budget management, PO financial approval/rejection, transaction ledger, utilization gauge
7. **HR** — Employee directory, workforce allocation to production runs
8. **LLM Intelligence** — AI-generated executive summaries and Q&A about current ERP state

## Demo Accounts

| Username     | Password  | Role         |
|-------------|-----------|--------------|
| admin        | admin123  | Administrator |
| sales        | sales123  | Sales Analyst |
| production   | prod123   | Production Planner |
| inventory    | inv123    | Inventory Manager |
| procurement  | proc123   | Procurement Officer |
| finance      | fin123    | Finance Manager |
| hr           | hr123     | HR Coordinator |

## Workflow Stages

Awaiting Forecast → Forecast Generated → Production Planning Active → Inventory Validation → Shortage Detected → Procurement Pending → PO Pending Approval → Budget Approved → Awaiting Delivery → Ready for Production → Production In Progress → Production Completed → Awaiting Actual Sales

## User preferences

- No emojis in the UI
- Dense, information-rich command-center aesthetic (dark navy/slate + electric teal accent)
- All modules connected through a central orchestrator workflow state machine

## Gotchas

- The DB must be seeded before using the app (`pnpm --filter @workspace/scripts run seed`)
- After modifying `lib/db/src/schema/`, always run `pnpm run typecheck:libs` to rebuild the composite packages, then `pnpm --filter @workspace/db run push` to apply migrations
- After modifying `lib/api-spec/openapi.yaml`, always run `pnpm --filter @workspace/api-spec run codegen`
- Never run `pnpm dev` at the workspace root

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details


lsof -ti :8080 -ti :23187 2>/dev/null | xargs kill -9 2>/dev/null; sleep 1; echo "Ports cleared" && pnpm --filter @workspace/scripts reset-seed 2>&1 | tail -13