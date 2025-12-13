/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx,js,jsx}'],
  theme: {
    extend: {
      colors: {
        conduit: {
          bg: '#050816',
          card: '#0f172a',
        },
      },
    },
  },
  plugins: [],
};
