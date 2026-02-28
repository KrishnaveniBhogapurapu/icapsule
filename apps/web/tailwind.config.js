/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        slatebase: '#0f1720',
        panel: '#111827',
        accent: '#0ea5a4',
      },
    },
  },
  plugins: [],
};
