/**
 * Design tokens — the single source of truth for the frontend palette.
 *
 * THEME SOURCE: OpenGMB (https://github.com/synectus/OpenGMB), public repo.
 * Every value below is copied verbatim from OpenGMB's LIGHT theme
 * (apps/web/lib/theme/tokens.ts, `LIGHT`) and its shell/table styles
 * (apps/web/app/globals.css, apps/web/components/app-shell.tsx,
 * apps/web/components/page-parts.tsx, apps/web/components/table-wrap.tsx).
 * Per the user's explicit instruction this REPLACES the earlier palette
 * (dark sidebar #0f172a, indigo primary #4f46e5, grey page #f1f5f9).
 * Only theme values were taken — no OpenGMB code or features were copied.
 *
 * The same values are mirrored in two other places (kept in sync by hand
 * until Phase 3, when pages migrate to the typed components):
 *   - frontend/src/styles.css  `:root` variables (legacy pages)
 *   - frontend/src/tailwind.css `@theme` block (Tailwind utilities)
 *
 * Do not invent new colours for new components — pick from here.
 */

export const TOKENS = {
  colors: {
    /** Page background — OpenGMB `background` (LIGHT) */
    pageBg: '#ffffff',
    /** Card / sidebar / topbar background — OpenGMB `card` (LIGHT) */
    card: '#ffffff',
    /** Sidebar background — OpenGMB shell is `bg-card` (app-shell.tsx:153) */
    sidebar: '#ffffff',
    /** Sidebar item hover — OpenGMB inactive nav `hover:bg-muted` (app-shell.tsx:176) */
    sidebarHover: '#f6f6f7',
    /** Primary action — OpenGMB `primary` (LIGHT) */
    primary: '#c2410c',
    /** Primary hover — OpenGMB `primary-hover` (LIGHT) */
    primaryDark: '#9a3412',
    /** Primary soft tint — OpenGMB `brand-tint` (LIGHT); active nav + soft fills */
    primarySoft: '#fff1eb',
    /** Brand orange — OpenGMB `brand` (LIGHT); logo mark, chart-1 */
    brand: '#f96535',
    /** Brand text on tint — OpenGMB `brand-text` (LIGHT) */
    brandText: '#c2410c',
    /** Brand tint background — OpenGMB `brand-tint` (LIGHT) */
    brandTint: '#fff1eb',
    /** Borders — OpenGMB `border` (LIGHT) */
    border: '#e6e4e1',
    borderStrong: '#8b8e94',
    /** Headings / body text — OpenGMB `foreground` (LIGHT) */
    text: '#1a1a1a',
    /** Secondary text — OpenGMB `secondary-foreground` (LIGHT) */
    textSecondary: '#1a1a1a',
    /** Muted text — OpenGMB `muted-foreground` (LIGHT) */
    muted: '#5c5f66',
    /** Muted surface (table header, hover) — OpenGMB `muted` (LIGHT) */
    mutedBg: '#f6f6f7',
    /** Neutral surface — OpenGMB `secondary` (LIGHT) */
    secondary: '#f1f1f2',
    /** Focus ring — OpenGMB `ring` (LIGHT) */
    ring: '#e0501f',
    /** Modal/sidebar overlay — OpenGMB `overlay` (LIGHT) */
    overlay: '#1a2b47',
    /** Status colours — OpenGMB good/warn/info/bad (LIGHT) */
    green: '#166534',
    greenSoft: '#e8f6ee',
    greenBorder: '#b6e2c6',
    amber: '#8a5a00',
    amberSoft: '#fff6db',
    amberBorder: '#f1d98c',
    red: '#b42318',
    redSoft: '#fdeeed',
    redBorder: '#f5c2bd',
    blue: '#1e4fd8',
    blueSoft: '#ecf2ff',
    blueBorder: '#c9d6f5',
    purple: '#1e3a8a',
    purpleSoft: '#f3f6fd',
    purpleBorder: '#c9d6f5',
    /** Destructive — OpenGMB `destructive` (LIGHT) */
    destructive: '#b42318',
    /** Rank bands — OpenGMB `band-1..5` (LIGHT, identical in both themes) */
    band1: '#166534',
    band2: '#4d7c0f',
    band3: '#a16207',
    band4: '#c2410c',
    band5: '#3d4047',
  },
  radius: {
    /** Cards, panels, modals — OpenGMB `--radius-panel: 16px` (globals.css) */
    card: 16,
    /** Buttons, inputs, small elements — OpenGMB `--radius-control: 10px` */
    sm: 10,
  },
  shadow: {
    /** OpenGMB `--shadow-card: 0 1px 2px rgb(26 43 71 / 0.06)` (globals.css) */
    card: '0 1px 2px rgb(26 43 71 / 0.06)',
    /** OpenGMB `--shadow-popover` (globals.css) */
    md: '0 20px 48px rgb(26 43 71 / 0.16), 0 4px 12px rgb(26 43 71 / 0.08)',
  },
} as const

export type TokenColor = keyof typeof TOKENS.colors
