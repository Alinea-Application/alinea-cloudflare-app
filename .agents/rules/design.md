---
trigger: always_on
description: Cyber Slate design system rules and visual token guidelines for Alinea
---

# Design System Rules (Cyber Slate)

1. **Color Tokens & Aesthetic**:
   - **Primary Accent**: Emerald (`#4edea3` in dark mode, `#059669` in light mode).
   - **Canvas & Surface Tokens**: Use defined Tailwind surface variables (`bg-surface`, `bg-surface-low`, `bg-surface-high`, `border-border-subtle`, `text-foreground`, `text-muted-foreground`).
   - **Typography**: Inter for primary copy and headers, JetBrains Mono (`font-mono`) for technical labels, IDs, commit hashes, and telemetry.
   - **Corner Radius**: Standard 8px radius (`rounded-lg`).

2. **Component Discipline**:
   - Every interactive button MUST be a Radix/Shadcn `<Button>` from `@/components/ui/button`.
   - Modals and dialogs MUST use Radix `<Dialog>` primitives.
   - Dropdown menus MUST use Radix `<DropdownMenu>` primitives.
   - Mobile navigation MUST use Radix `<Sheet>` components.
   - Design must maintain dark/light theme switching compatibility.

3. **Responsive Layouts**:
   - Do not restrict page content with hardcoded `max-w-*` on high-level layout containers. Allow content to use full screen width naturally.
   - Use `flex-wrap` where applicable to ensure UI items wrap elegantly on mobile rather than squashing or clipping horizontally.
