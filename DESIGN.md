# DESIGN SYSTEM: Cyber Slate (Dark & Light)

A modern, highly focused technical design system engineered for developer and product management tooling, analytics dashboards, and data-dense SaaS interfaces. Built around crisp typography, high legibility, modular slate surfaces, and vibrant emerald accents.

---

## 1. System Foundations

- **Typography**: Inter (System sans-serif fallback: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`)
  - **Monospace Accent / Telemetry / Code**: JetBrains Mono, Fira Code, ui-monospace
- **Border Radius**: Round 8 (`--radius-sm: 4px`, `--radius-md: 8px`, `--radius-lg: 12px`, `--radius-xl: 16px`, `--radius-full: 9999px`)
- **Grid & Spacing Scale**: 4px baseline (`4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`, `40px`, `48px`, `64px`)
- **Elevation / Shadows**:
  - Dark: Subtle border glow and deep ambient drops (`0 4px 20px -2px rgba(0, 0, 0, 0.5)`)
  - Light: Soft diffused ambient shadows (`0 4px 20px -2px rgba(15, 23, 42, 0.06)`)

---

## 2. Color Palettes

### A. Cyber Slate Dark (Default / Production Theme)

Designed for low eye-strain in prolonged operational sessions, code reviews, and roadmap planning.

| Token | Hex Value | Usage / Description |
| :--- | :--- | :--- |
| **Primary (Emerald)** | `#4edea3` | Key CTAs, active status, completion indicators, interactive highlights |
| **Primary Hover / Active** | `#34d399` / `#10b981` | Hover and active pressed states for emerald elements |
| **Primary Container** | `rgba(78, 222, 163, 0.12)` | Subtle emerald badge backgrounds, active row fills |
| **On Primary** | `#052e1c` | High-contrast dark text rendered on primary emerald badges & buttons |
| **Surface (Canvas / Root)** | `#0f131c` | Darkest base canvas background for the application viewport |
| **Surface Dim** | `#0a0e17` | Deprioritized or deeply recessed backgrounds |
| **Surface Container Low** | `#141824` | Secondary panel backgrounds, sidebars, low-contrast containers |
| **Surface Container** | `#181b25` | Standard card background, table container fill, modal backdrop |
| **Surface Container High** | `#1e2230` | Elevated cards, flyout drawers, active table row hovers |
| **Surface Container Highest** | `#262c3a` | Tooltips, popovers, dropdown menus, focused input surfaces |
| **Outline / Border Subtle** | `#222838` | Card dividers, subtle table gridlines, layout separators |
| **Outline / Border Focus** | `#2e384d` | Active borders, hover outlines, unselected tab boundaries |
| **Text Primary (High Emphasis)** | `#f3f4f6` | Headings, card titles, key metric numbers, user story text |
| **Text Secondary (Medium Emphasis)** | `#94a3b8` | Supporting body copy, metadata labels, table headers, descriptions |
| **Text Tertiary / Muted** | `#64748b` | Disabled labels, secondary hints, keyboard shortcut keys |
| **Accent Indigo / Info** | `#818cf8` | Developer commit tags, PR links, traceability connectors |
| **Accent Amber / Warning** | `#fbbf24` | In-progress tags, triage review states, cautionary alerts |
| **Accent Rose / Destructive** | `#f87171` | Rejection buttons, archive actions, failed webhook badges |

---

### B. Cyber Slate Light (Clean High-Contrast Variant)

Tailored for day-lit environments, executive reports, exported deliverables, and customer-facing feedback boards.

| Token | Hex Value | Usage / Description |
| :--- | :--- | :--- |
| **Primary (Emerald Deep)** | `#059669` | Primary action buttons, active tabs, confirmed state badges |
| **Primary Hover / Active** | `#047857` / `#065f46` | Button hover and pressed feedback states |
| **Primary Container** | `#d1fae5` | Pill backgrounds, positive metric chips, lightweight accents |
| **On Primary** | `#ffffff` | Crisp white text over dark emerald buttons |
| **Surface (Canvas / Root)** | `#faf8ff` / `#f8fafc` | Clean, crisp, neutral cool-canvas background |
| **Surface Dim** | `#edf0f7` | Recessed backgrounds, muted sidebars, track backgrounds |
| **Surface Container Low** | `#f1f4f9` | Header bars, grouped content boxes, secondary panels |
| **Surface Container** | `#ffffff` | Pure white primary card faces, modal panels, table wrappers |
| **Surface Container High** | `#f8fafc` | Elevated card tiers, list item hover states |
| **Surface Container Highest** | `#e2e8f0` | Bordered dropdowns, input backgrounds, active toggle states |
| **Outline / Border Subtle** | `#e2e8f0` | Card borders, table dividers, tab strip dividers |
| **Outline / Border Focus** | `#cbd5e1` | Input focus rings, prominent structural borders |
| **Text Primary (High Emphasis)** | `#0f172a` | Main headings, feature titles, high-priority counts |
| **Text Secondary (Medium Emphasis)** | `#475569` | Subtext, persona metadata, criteria lists |
| **Text Tertiary / Muted** | `#94a3b8` | Inactive pagination, helper tips, non-interactive tags |
| **Accent Indigo / Info** | `#4f46e5` | Development branches, technical specifications, Jira ticket links |
| **Accent Amber / Warning** | `#d97706` | Pending triage flags, review status indicators |
| **Accent Rose / Destructive** | `#dc2626` | Destructive CTAs, dismissal badges, error notifications |

---

## 3. Typography Scale & Hierarchy

| Role | Font Family | Size | Weight | Line Height | Letter Spacing |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Display / Page Title** | Inter | 24px (1.5rem) | 700 / Bold | 1.25 | -0.02em |
| **Section Header** | Inter | 18px (1.125rem) | 600 / Semi-Bold | 1.35 | -0.01em |
| **Card Header / Subtitle** | Inter | 15px (0.9375rem) | 600 / Semi-Bold | 1.4 | 0 |
| **Body Primary** | Inter | 14px (0.875rem) | 400 / Normal | 1.5 | 0 |
| **Body Small / Meta** | Inter | 12px (0.75rem) | 500 / Medium | 1.4 | +0.01em |
| **Micro / Status Badge** | Inter / Mono | 11px (0.6875rem) | 600 / Semi-Bold | 1.2 | +0.03em (Caps) |
| **Code / AST / Telemetry** | JetBrains Mono | 12px (0.75rem) | 400 / Normal | 1.6 | 0 |

---

## 4. UI Components & Tokens Spec

### Buttons & CTAs
- **Primary CTA**:
  - Dark: Background `#4edea3`, text `#052e1c`, font-weight `600`, radius `8px`, subtle shadow.
  - Light: Background `#059669`, text `#ffffff`, font-weight `600`, radius `8px`.
- **Secondary / Ghost Action**:
  - Dark: Background `transparent`, border `1px solid #2e384d`, text `#f3f4f6`, hover `rgba(255,255,255,0.05)`.
  - Light: Background `transparent`, border `1px solid #cbd5e1`, text `#0f172a`, hover `rgba(0,0,0,0.04)`.
- **Destructive Action**:
  - Dark: Border `1px solid rgba(248, 113, 113, 0.3)`, text `#f87171`, hover `rgba(248, 113, 113, 0.1)`.
  - Light: Border `1px solid rgba(220, 38, 38, 0.3)`, text `#dc2626`, hover `rgba(220, 38, 38, 0.06)`.

### Cards & Containers
- **Corner Curvature**: 8px standard card corners (`rounded-lg`).
- **Inner Padding**: Standard `16px` to `24px`.
- **Card Framing**:
  - Dark: `border: 1px solid #222838; background: #181b25;`
  - Light: `border: 1px solid #e2e8f0; background: #ffffff; box-shadow: 0 1px 3px rgba(0,0,0,0.05);`

### Status Indicators & Badges
- **Active / Approved**:
  - Dark: Background `rgba(78, 222, 163, 0.15)`, text `#4edea3`, border `1px solid rgba(78, 222, 163, 0.3)`.
  - Light: Background `#d1fae5`, text `#065f46`, border `1px solid #a7f3d0`.
- **In Triage / In Progress**:
  - Dark: Background `rgba(251, 191, 36, 0.12)`, text `#fbbf24`, border `1px solid rgba(251, 191, 36, 0.25)`.
  - Light: Background `#fef3c7`, text `#92400e`, border `1px solid #fde68a`.
- **Technical Link (Jira / PR / Git Branch)**:
  - Dark: Background `rgba(129, 140, 248, 0.12)`, text `#818cf8`, border `1px solid rgba(129, 140, 248, 0.25)`.
  - Light: Background `#e0e7ff`, text `#3730a3`, border `1px solid #c7d2fe`.

---

## 5. CSS Custom Properties / Variable Mapping

```css
/* Base / Shared Variables */
:root {
  --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: 'JetBrains Mono', 'Fira Code', monospace;
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --radius-full: 9999px;
}

/* Theme: Cyber Slate Dark */
[data-theme="dark"], .theme-cyber-dark {
  --color-primary: #4edea3;
  --color-primary-hover: #34d399;
  --color-primary-container: rgba(78, 222, 163, 0.12);
  --color-on-primary: #052e1c;
  
  --color-surface-canvas: #0f131c;
  --color-surface-dim: #0a0e17;
  --color-surface-container-low: #141824;
  --color-surface-container: #181b25;
  --color-surface-container-high: #1e2230;
  --color-surface-container-highest: #262c3a;

  --color-border-subtle: #222838;
  --color-border-focus: #2e384d;

  --color-text-primary: #f3f4f6;
  --color-text-secondary: #94a3b8;
  --color-text-tertiary: #64748b;

  --color-accent-info: #818cf8;
  --color-accent-warning: #fbbf24;
  --color-accent-danger: #f87171;
}

/* Theme: Cyber Slate Light */
[data-theme="light"], .theme-cyber-light {
  --color-primary: #059669;
  --color-primary-hover: #047857;
  --color-primary-container: #d1fae5;
  --color-on-primary: #ffffff;
  
  --color-surface-canvas: #faf8ff;
  --color-surface-dim: #edf0f7;
  --color-surface-container-low: #f1f4f9;
  --color-surface-container: #ffffff;
  --color-surface-container-high: #f8fafc;
  --color-surface-container-highest: #e2e8f0;

  --color-border-subtle: #e2e8f0;
  --color-border-focus: #cbd5e1;

  --color-text-primary: #0f172a;
  --color-text-secondary: #475569;
  --color-text-tertiary: #94a3b8;

  --color-accent-info: #4f46e5;
  --color-accent-warning: #d97706;
  --color-accent-danger: #dc2626;
}
```
