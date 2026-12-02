---
name: Arcon Tools App
description: Internal operations dashboard for Arcon employees, built around clarity, warmth, and efficient task flow.
colors:
  arcon-purple: "#6b1e98"
  arcon-purple-hover: "#5b21b6"
  arcon-purple-bright: "#7c3aed"
  arcon-purple-soft: "#f3e8ff"
  arcon-purple-tint: "#faf5ff"
  workspace-bg: "#f5f5f5"
  surface: "#ffffff"
  surface-subtle: "#f8fafc"
  surface-muted: "#f3f4f6"
  sidebar-bg: "#111111"
  ink: "#111111"
  ink-soft: "#374151"
  text-muted: "#6b7280"
  text-subtle: "#9ca3af"
  border: "#e5e7eb"
  border-soft: "#f3f4f6"
  success-bg: "#dcfce7"
  success-text: "#15803d"
  warning-bg: "#fef3c7"
  warning-text: "#92400e"
  danger-bg: "#fee2e2"
  danger-text: "#dc2626"
  info-bg: "#dbeafe"
  info-text: "#1d4ed8"
typography:
  display:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "0"
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "0"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.05em"
rounded:
  xs: "2px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "10px"
  "2xl": "16px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  "2xl": "28px"
components:
  button-primary:
    backgroundColor: "{colors.arcon-purple}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "8px 16px"
    typography: "{typography.body}"
  button-secondary:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.lg}"
    padding: "8px 16px"
    typography: "{typography.body}"
  button-ghost:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.arcon-purple}"
    rounded: "{rounded.md}"
    padding: "4px 8px"
    typography: "{typography.label}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "6px 10px"
    typography: "{typography.body}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "16px"
  chip-selected:
    backgroundColor: "{colors.arcon-purple-soft}"
    textColor: "{colors.arcon-purple-hover}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
    typography: "{typography.label}"
---

# Design System: Arcon Tools App

<!-- impeccable:design-map -->
Name: Arcon Tools App
Colors: primary: arcon-purple #6b1e98; neutral: workspace-bg #f5f5f5; semantic: danger-text #dc2626; neutral: sidebar-bg #111111; semantic: warning-text #92400e; semantic: success-text #15803d
Fonts: -apple-system (display, headline, title, body, label)
Spacing: xs 4px, sm 8px, md 12px, lg 16px, xl 24px, 2xl 28px
Radius: xs 2px, sm 4px, md 6px, lg 8px, xl 10px, 2xl 16px, pill 999px
North Star: "The Helpful Operations Desk"
Rules:
- The Purple Earns Its Place Rule. Purple is for action, selection, focus, and identity.
- (+7 more)
Elevation:
- Hover Lift: 0 4px 6px rgba(15, 23, 42, 0.10)
- (+2 more)
Don't:
- Do not use `<select>` dropdowns for fixed-option filters — use `FilterPillGroup`
- Do not place search before the fixed filter pills on table pages
- Do not put the table toolbar inside the `DataTable` border or a separate card; it should match the Customers/Suppliers pattern
- Do not build custom CSS classes for filter buttons (`.pto-filter`, `.tab-btn`, `.filter-input`)
- Do not use stat cards as clickable filters — stat cards show data; pills control filters
- Do not use color alone to convey filter state — always keep the label visible
- Do not use `color="amber"` for "all" or neutral states — reserve semantic colors for their meaning
- Do not use `border-left` or `border-right` colored side stripes on rows or cells
- Do not use `bg-slate-50`, `bg-gray-50`, or any non-purple tint for the header background
- Do not render raw `<table>` markup in page files — always use `<DataTable>`
- Do not use `font-medium` on header cells — use `font-semibold`
- Do not make header text non-uppercase or remove `tracking-wide`
- Do not use `divide-slate-*` or `divide-gray-*` row dividers — use `divide-purple-50`
- Do not add decorative shadows to the table container
- Don't create "SaaS generic" beige-cream warm-neutral backgrounds or all-caps eyebrow headers on every section.
- Don't use "dark mode for its own sake"; the product is a light workspace with a dark navigation shell.
- Don't drift into "Enterprise blue-gray corporate" styling.
- Don't let "Flat / gray monoculture" flatten hierarchy.
- Don't build "Cluttered card grids" where every tile has the same weight.
- (+4 more)
Map: src/components/ui/FilterPill.tsx
Map: src/components/ui/DataTable.tsx
Full: .impeccable/design-full.md (read a section when you need its detail)
