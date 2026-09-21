# AEGIS Frontend Architecture

The **AEGIS Web Console** is an enterprise single-page application built with **React 18**, **TypeScript**, and **Vite**, adhering to a Swiss-editorial / Linear design system. It interfaces directly with the AEGIS Core API Server.

---

## 1. Technical Stack

| Component | Choice | Rationale |
| :--- | :--- | :--- |
| **Framework** | React 18 + Vite | Lightning-fast hot module reloading, fast production builds (~7s for 2,285 modules). |
| **Language** | TypeScript (Strict) | Compile-time type safety across all domain models, API payloads, and component props. |
| **Styling** | Semantic Design Tokens + TailwindCSS | Dark-mode native palette, token-based design system (`--bg`, `--surface`, `--line`, `--accent`, `--critical`, `--ok`). Zero generic colors. |
| **Data Visualization** | Recharts | Smooth area curves, gradient fills, responsive containers for compliance scores and drift velocity. |
| **Icons** | Lucide React | Lightweight, consistent editorial iconography. |
| **Routing & Auth** | Context-driven with RBAC | Instantaneous page switching with permission checks and automatic role fallback. |

---

## 2. Directory Layout

The frontend codebase is organized inside `Aegis_Frontend/src`:

```
Aegis_Frontend/src/
├── components/
│   ├── common/             # Reusable UI primitives (Badge, Drawer, Modal, CommandPalette, StatCard)
│   ├── layout/             # TopBar, Sidebar, PersonaSwitcher, Breadcrumbs
│   └── pages/              # Application pages:
│       ├── DashboardPage.tsx
│       ├── ComplianceMatrixPage.tsx    # [ARCON Clone Pillar]
│       ├── DriftMonitoringPage.tsx     # [ARCON Clone Pillar]
│       ├── FindingsPage.tsx            # [ARCON Clone Pillar - Auto-Remediate]
│       ├── AssetsPage.tsx
│       ├── AssetGroupsPage.tsx
│       ├── PoliciesPage.tsx
│       ├── ScansPage.tsx
│       ├── ExceptionsPage.tsx
│       ├── ReportsPage.tsx
│       ├── AuditLogPage.tsx
│       └── LoginPage.tsx
├── context/                # React contexts: AuthContext, ThemeContext, ToastContext
├── services/               # API service client (api.ts) with real fetch and fallback simulation
└── types/                  # Domain TypeScript interfaces (index.ts)
```

---

## 3. Application Lifecycle & RBAC Routing

1. **Initialization**: On boot, `AuthContext` checks `localStorage` for an existing session token. If missing, the user is presented with `LoginPage`.
2. **Permission Guarding**: Each navigation route is governed by `pagePermissions` in `App.tsx`:
   - `dashboard`: Open to all authenticated roles
   - `assets` & `asset-groups`: `asset.read`
   - `policies`: `policy.read`
   - `scans`: `scan.read`
   - `findings`: `finding.read`
   - `drift`: `asset.read`, `finding.read`
   - `compliance-matrix`: `report.read`, `policy.read`
   - `exceptions`: `exception.read`
   - `reports`: `report.read`
   - `audit-log`: `audit.read`
3. **Role Switching**: The top-bar persona switcher allows instantaneous simulation of `Security Admin`, `Asset Owner`, `Risk Approver`, or `Auditor`, testing real-time authorization bounds and menu visibility.
