# AEGIS Frontend Design System

The AEGIS Web Console adheres strictly to a **Swiss-editorial / Linear** aesthetic designed for high-density enterprise data representation, visual calmness, and maximum typographic legibility.

---

## 1. Design Principles

1. **Information Density over White Space**: Technical operators require rapid data scanning without excessive scrolling.
2. **Visual Calmness**: Dark-mode native palette avoiding harsh saturated primaries. Status indicators use subtle square dots and muted badges rather than neon pills.
3. **Typography-First Hierarchy**: Modern font stack (`Inter`, system monospace for technical codes, IPs, hashes, and commands).
4. **Interactive Responsiveness**: Micro-animations on drawers, smooth transitions, and keyboard-first navigation via `Ctrl+K`.

---

## 2. Semantic Color Palette

All styling utilizes semantic CSS design tokens:

| Token Name | Hex Value (Dark Mode) | Purpose |
| :--- | :--- | :--- |
| `--bg` | `#0a0a0a` / `#0f0f11` | Root application background |
| `--surface` | `#141416` | Cards, tables, drawers, modal containers |
| `--raised` | `#1c1c20` | Hover states, active tabs, header rows |
| `--line` | `#24242a` | Subtle element borders and dividers |
| `--line-strong` | `#32323a` | Focused inputs, primary dividers |
| `--fg` | `#f4f4f6` | Primary high-contrast typography |
| `--muted` | `#888894` | Secondary text, captions, timestamps |
| `--faint` | `#50505c` | Disabled elements, placeholder text |
| `--accent` | `#6366f1` (Indigo) | Brand primary, selected links, primary actions |
| `--critical` | `#f43f5e` (Rose) | Critical severity, failed checks, active drifts |
| `--warning` | `#f59e0b` (Amber) | High severity, pending approvals, warnings |
| `--ok` | `#10b981` (Emerald) | Compliant controls, passing scans, resolved findings |

---

## 3. UI Primitives & Components

- **Sidebar (`Sidebar.tsx`)**: Fixed 220px width left-hand navigation with status dot indicators and live badges.
- **TopBar (`TopBar.tsx`)**: Global header housing breadcrumbs, quick search trigger (`Ctrl+K`), environment badges, and role/persona switcher.
- **Drawer (`Drawer.tsx`)**: High-performance right-side slide-out panel used for deep inspection (e.g. Asset Drift Diff).
- **Badge Components (`Badge.tsx`)**:
  - `SeverityBadge`: Calm square indicator (`critical`, `high`, `medium`, `low`).
  - `StatusBadge`: State indicator (`active`, `fail`, `in_remediation`, `draft`).
  - `TechBadge`: Monospace badge for technology platforms (`linux_ubuntu`, `windows_server`, `postgres_db`, `kubernetes`).
- **Modal (`Modal.tsx`)**: Accessible backdrop and dialog box for high-stakes workflows (e.g. push remediation execution).
