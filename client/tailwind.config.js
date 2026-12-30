const c = (v) => `hsl(var(--${v}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
      colors: {
        background: c('background'),
        foreground: c('foreground'),
        card: c('card'),
        muted: { DEFAULT: c('muted'), foreground: c('muted-foreground') },
        border: c('border'),
        primary: { DEFAULT: c('primary'), foreground: c('primary-foreground') },
        destructive: c('destructive'),
        success: c('success'),
        warning: c('warning'),
        sidebar: c('sidebar'),
      },
      borderRadius: { lg: '0.625rem', md: '0.5rem', sm: '0.375rem' },
      keyframes: { float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-5px)' } }, fadeIn: { from: { opacity: 0, transform: 'translateY(4px)' }, to: { opacity: 1, transform: 'none' } } },
      animation: { fadeIn: 'fadeIn .2s ease-out', float: 'float 3.2s ease-in-out infinite' },
    },
  },
  plugins: [],
};
