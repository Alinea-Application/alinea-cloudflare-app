---
trigger: always_on
description: Cyber Slate design system rules and visual token guidelines for Alinea
---

# Design System Rules (Cyber Slate — WCAG 2.2 AAA)

A high-density technical design system engineered for developer tooling and analytics. Every interface implementation must strictly satisfy **WCAG 2.2 Level AAA** contrast standards.

---

## 1. Color System & Contrast Standards

### Contrast Requirements
- **Normal Text (< 18pt / 24px)**: Minimum **7:1** contrast against adjacent surfaces (SC 1.4.6).
- **Large Text (≥ 18pt / 24px or ≥ 14pt bold)**: Minimum **4.5:1** contrast (SC 1.4.6).
- **Interactive Controls & Focus Rings**: Minimum **3:1** against adjacent canvas (SC 1.4.11).

### Verified Token Palette

| Token Role | Dark Theme (AAA) | Light Theme (AAA) | Semantic Usage |
| :--- | :--- | :--- | :--- |
| **Canvas Background** | `#0f131c` (`bg-surface-canvas`) | `#f8fafc` (`bg-surface-canvas`) | Root viewport background |
| **Card Surface** | `#181b25` (`bg-surface`) | `#ffffff` (`bg-surface`) | Standard cards, panels, modals |
| **Elevated Surface** | `#1e2230` (`bg-surface-high`) | `#f8fafc` (`bg-surface-high`) | Drawers, hovering rows |
| **Highest Surface** | `#262c3a` (`bg-surface-highest`)| `#e2e8f0` (`bg-surface-highest`)| Tooltips, popovers, active inputs |
| **Border Subtle** | `#222838` (`border-border`) | `#e2e8f0` (`border-border`) | Structural dividers, card borders |
| **Border Interactive**| `#45536e` | `#64748b` | Input borders, interactive dividers |
| **Primary Accent** | `#4edea3` (`text-primary`) | `#046c4e` (`text-primary`) | Action CTAs, focus indicators |
| **Primary Button Text**| `#052e1c` | `#ffffff` | Text on solid primary buttons |
| **Text Primary** | `#f3f4f6` (`text-foreground`) | `#0f172a` (`text-foreground`) | Headings, key figures (13:1+ contrast) |
| **Text Secondary** | `#cbd5e1` (`text-secondary-foreground`)| `#334155` (`text-secondary-foreground`)| Body copy, metadata (7.8:1+ contrast) |
| **Text Muted / Hint**| `#a1b0cb` (`text-muted-foreground`)| `#526071` (`text-muted-foreground`)| Secondary hints, captions (7:1+ contrast) |
| **Status: Active** | Pill: `#4edea3` on `rgba(78,222,163,0.15)` | Pill: `#022c22` on `#d1fae5` | Approved, active states (10:1+ contrast) |
| **Status: Warning** | Pill: `#fbbf24` on `rgba(251,191,36,0.12)` | Pill: `#451a03` on `#fef3c7` | Triage, in-progress (8:1+ contrast) |
| **Status: Danger** | Pill: `#fca5a5` on `rgba(252,165,165,0.15)`| Pill: `#991b1b` on `#fee2e2` | Errors, destructive actions (7:1+ contrast) |
| **Status: Info** | Pill: `#a5b4fc` on `rgba(165,180,252,0.15)`| Pill: `#1e1b4b` on `#e0e7ff` | Jira/PR links, commits (7.8:1+ contrast) |

---

## 2. Component Discipline & Anti-Patterns

### Anti-Patterns (STRICTLY FORBIDDEN)
- ❌ **DO NOT** use raw `<button>` elements. Use `<Button>` from `@/components/ui/button`.
- ❌ **DO NOT** hardcode arbitrary Tailwind colors like `text-green-500`, `bg-slate-900`, or `text-gray-400`. Always use design tokens (`bg-surface`, `text-foreground`, `text-secondary-foreground`, `text-muted-foreground`).
- ❌ **DO NOT** hide focus outlines (`outline-none` without replacement is forbidden). Focus outlines must be `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`.
- ❌ **DO NOT** constrain high-level page views with hardcoded `max-w-*` wrappers. Allow dashboards to expand fluidly across wide screens.

### Required Primitives
- **Buttons**: `<Button "destructive" "ghost" "secondary" variant="default" |>`
- **Dialogs & Modals**: Radix `@/components/ui/dialog`
- **Dropdowns**: Radix `@/components/ui/dropdown-menu`
- **Drawers / Mobile Menus**: Radix `@/components/ui/sheet`
- **Touch / Target Dimensions**: Minimum bounding size of `24×24px` (SC 2.5.8), recommended `44×44px` for touch targets (SC 2.5.5).

---

## 3. Typography & Spacing Hierarchy

- **Font Sans**: Inter (`font-sans`)
- **Font Mono**: JetBrains Mono (`font-mono`) for IDs, Git commit hashes, API keys, JSON telemetry.
- **Corners**: `rounded-lg` (8px standard).
- **Responsive Flexing**: Always apply `flex-wrap` and gap utilities on responsive navigation/toolbars so elements wrap without clipping or overlapping on mobile screens.