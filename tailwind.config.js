/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        violet: {
          300: '#C4B5FD',
          400: '#A78BFA',
          500: '#818CF8',
          600: '#6366F1',
          700: '#4F46E5',
        },
        ok:   '#22C55E',
        warn: '#F59E0B',
        fail: '#EF4444',
        info: '#60A5FA',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
    },
  },
  plugins: [],
}
