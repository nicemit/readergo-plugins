/**
 * Tailwind theme for plugin UI CSS.
 *
 * Catalog plugins ship as remote bundles, so the host app's Tailwind build never
 * scans them and their utility classes are missing from the app CSS. Each plugin
 * therefore compiles its own utility CSS (scripts/build-plugin-css.mjs) with this
 * preset, and the host injects it when the plugin is installed or hydrated.
 *
 * This preset must match the host theme in ../readergo/tailwind.config.js.
 * scripts/check-tailwind-theme.mjs compares the two and fails on drift whenever
 * the host repo sits next to this one. Keep the host repo as the source of truth
 * and copy changes here.
 */
import tailwindcssAnimate from 'tailwindcss-animate';

export const darkMode = ['class'];

export const theme = {
  container: {
    center: true,
    padding: '2rem',
    screens: {
      '2xl': '1400px',
    },
  },
  extend: {
    colors: {
      border: 'hsl(var(--border))',
      input: 'hsl(var(--input))',
      ring: 'hsl(var(--ring))',
      background: 'hsl(var(--background))',
      foreground: 'hsl(var(--foreground))',
      primary: {
        DEFAULT: 'hsl(var(--primary))',
        foreground: 'hsl(var(--primary-foreground))',
      },
      secondary: {
        DEFAULT: 'hsl(var(--secondary))',
        foreground: 'hsl(var(--secondary-foreground))',
      },
      destructive: {
        DEFAULT: 'hsl(var(--destructive))',
        foreground: 'hsl(var(--destructive-foreground))',
      },
      muted: {
        DEFAULT: 'hsl(var(--muted))',
        foreground: 'hsl(var(--muted-foreground))',
      },
      accent: {
        DEFAULT: 'hsl(var(--accent))',
        foreground: 'hsl(var(--accent-foreground))',
      },
      popover: {
        DEFAULT: 'hsl(var(--popover))',
        foreground: 'hsl(var(--popover-foreground))',
      },
      card: {
        DEFAULT: 'hsl(var(--card))',
        foreground: 'hsl(var(--card-foreground))',
      },
    },
    borderRadius: {
      sm: 'var(--radius-sm, calc(var(--radius) - 4px))',
      md: 'var(--radius-md, calc(var(--radius) - 2px))',
      lg: 'var(--radius-lg, var(--radius))',
      xl: 'var(--radius-xl, var(--app-radius, 1rem))',
      '2xl': 'var(--radius-2xl, var(--app-radius, 1rem))',
    },
    boxShadow: {
      sm: 'var(--shadow-sm)',
      DEFAULT: 'var(--shadow-md)',
      md: 'var(--shadow-md)',
      lg: 'var(--shadow-lg)',
      xl: 'var(--shadow-xl)',
      '2xl': 'var(--shadow-xl)',
    },
    keyframes: {
      'accordion-down': {
        from: { height: '0' },
        to: { height: 'var(--radix-accordion-content-height)' },
      },
      'accordion-up': {
        from: { height: 'var(--radix-accordion-content-height)' },
        to: { height: '0' },
      },
    },
    animation: {
      'accordion-down': 'accordion-down 0.2s ease-out',
      'accordion-up': 'accordion-up 0.2s ease-out',
    },
  },
};

export const plugins = [tailwindcssAnimate];
