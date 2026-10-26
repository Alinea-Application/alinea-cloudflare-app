---
trigger: model_decision
description: Cyber Slate WCAG 2.2 AAA color token palette, contrast requirements, and UI component rules. Load when building or styling frontend UI components.
---

# Design System Rules (Cyber Slate — WCAG 2.2 AAA)

Every interface implementation must satisfy **WCAG 2.2 Level AAA** contrast standards:
- **Normal Text (< 18pt / 24px)**: Minimum **7:1** contrast (SC 1.4.6).
- **Large Text (≥ 18pt / 24px or ≥ 14pt bold)**: Minimum **4.5:1** contrast (SC 1.4.6).
- **Interactive Controls & Focus Rings**: Minimum **3:1** contrast (SC 1.4.11).

## 1. Verified Token Palette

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
| **Text Primary** | `#f3f4f6` (`text-foreground`) | `#0f172a` (`text-foreground`) | Headings, key figures (13:1+) |
| **Text Secondary** | `#cbd5e1` (`text-secondary-foreground`)| `#334155` (`text-secondary-foreground`)| Body copy, metadata (7.8:1+) |
| **Text Muted / Hint**| `#a1b0cb` (`text-muted-foreground`)| `#526071` (`text-muted-foreground`)| Secondary hints, captions (7:1+) |
| **Status: Active** | `#4edea3` on `rgba(78,222,163,0.15)` | `#022c22` on `#d1fae5` | Approved, active states (10:1+) |
| **Status: Warning** | `#fbbf24` on `rgba(251,191,36,0.12)` | `#451a03` on `#fef3c7` | Triage, in-progress (8:1+) |
| **Status: Danger** | `#fca5a5` on `rgba(252,165,165,0.15)`| `#991b1b` on `#fee2e2` | Errors, destructive actions (7:1+) |
| **Status: Info** | `#a5b4fc` on `rgba(165,180,252,0.15)`| `#1e1b4b` on `#e0e7ff` | Jira/PR links, commits (7.8:1+) |

## 2. Component & Layout Rules
- **Buttons**: Always use `<Button variant="default" | "secondary" | "ghost" | "destructive">` from `@/components/ui/button`.
- **Overlays**: Use `@/components/ui/dialog`, `@/components/ui/dropdown-menu`, and `@/components/ui/sheet` (mandatory for mobile nav).
- **Focus Rings**: Never strip outlines without `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`.
- **Touch Targets**: Minimum `24×24px` bounding box (`44×44px` recommended on mobile).
- **Typography & Spacing**: Inter (`font-sans`), JetBrains Mono (`font-mono`), `rounded-lg` (8px), `flex-wrap` on toolbars, no `max-w-*` caps on page containers.
