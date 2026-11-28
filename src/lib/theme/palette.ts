/**
 * Standardized color palette for chefsito-web.
 * Keep in sync with `src/app.css`.
 */
export const PALETTE = {
	cream: '#F9F5EB',
	coral: '#EA5455',
	orange: '#F07B3F',
	slate: '#2D4059',
	navy: '#002B5B'
} as const;

export type PaletteKey = keyof typeof PALETTE;
export type PaletteHex = (typeof PALETTE)[PaletteKey];

/**
 * Semantic role mapping for TypeScript / Canvas / SVG / inline styles.
 */
export const THEME_COLORS = {
	bg: PALETTE.cream,
	surfaceDark: PALETTE.navy,
	surfaceDarkSoft: PALETTE.slate,
	textPrimary: PALETTE.navy,
	textSecondary: PALETTE.slate,
	textOnAccent: PALETTE.cream,
	textOnDark: PALETTE.cream,
	primary: PALETTE.coral,
	secondary: PALETTE.orange,
	focusRing: PALETTE.orange
} as const;

/**
 * CSS custom property references for dynamic inline styles.
 */
export const CSS_VARS = {
	bg: 'var(--color-bg)',
	surface: 'var(--color-surface)',
	surfaceSubtle: 'var(--color-surface-subtle)',
	surfaceDark: 'var(--color-surface-dark)',
	surfaceDarkSoft: 'var(--color-surface-dark-soft)',
	textPrimary: 'var(--color-text-primary)',
	textSecondary: 'var(--color-text-secondary)',
	textMuted: 'var(--color-text-muted)',
	textOnAccent: 'var(--color-text-on-accent)',
	textOnDark: 'var(--color-text-on-dark)',
	primary: 'var(--color-primary)',
	primaryHover: 'var(--color-primary-hover)',
	secondary: 'var(--color-secondary)',
	secondaryHover: 'var(--color-secondary-hover)',
	border: 'var(--color-border)',
	borderStrong: 'var(--color-border-strong)',
	focusRing: 'var(--color-focus-ring)'
} as const;
