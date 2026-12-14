/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        monitor: {
          bg: '#070a0f',
          card: '#12181f',
          elevated: '#18212b',
          border: '#1e2630',
          text: '#e8eef5',
          muted: '#9aa8b7',
          accent: '#34d399',
          warning: '#fbbf24',
          danger: '#fb7185',
        },
        dark: {
          950: '#070a0f',
          900: '#0b1016',
          850: '#12181f',
          800: '#18212b',
          700: '#1e2630',
          600: '#2a3543',
        }
      }
    },
  },
  plugins: [],
}
