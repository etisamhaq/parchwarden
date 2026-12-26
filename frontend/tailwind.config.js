/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { ink: '#1e2a44', parch: '#faf6ec', edge: '#ddd3bd', seal: '#9a3b2e', muted: '#5d6475' },
      fontFamily: { display: ['Georgia', 'Cambria', 'serif'] },
    },
  },
};
