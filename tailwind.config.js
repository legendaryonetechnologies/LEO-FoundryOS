/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        copper: {
          50: '#FDF6F0',
          100: '#FAE8D8',
          200: '#F4CEAE',
          300: '#EBAE7E',
          400: '#DF8B4C',
          500: '#C86D2D',
          600: '#B05720',
          700: '#8E431B',
          800: '#72361A',
          900: '#5C2D18',
        },
        foundry: {
          canvas: '#F4F2EE',
          surface: '#FFFFFF',
          elevated: '#FAF9F6',
          border: '#E2DDD5',
          'border-strong': '#CFC8BC',
          ink: '#1C1917',
          'ink-secondary': '#44403C',
          muted: '#78716C',
          charcoal: '#181615',
          graphite: '#221F1D',
          'graphite-elevated': '#2B2724',
          'graphite-border': '#3B3632',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'monospace'],
      },
      boxShadow: {
        ledger: '0 1px 2px 0 rgba(28, 25, 23, 0.05), 0 1px 3px 0 rgba(28, 25, 23, 0.04)',
        'ledger-lg': '0 10px 25px -5px rgba(28, 25, 23, 0.08), 0 4px 10px -2px rgba(28, 25, 23, 0.04)',
      },
    },
  },
  plugins: [],
};
