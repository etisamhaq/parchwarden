/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0E352E', // bottle green: text, dark areas, main buttons
        moss: '#1C4F45', // a step lighter, for things on ink
        copy: '#F5C6D0', // the pink sheet of a carbon-copy form
        mist: '#EEF3F1', // page background inside the app
        edge: '#CBD8D3',
        muted: '#4A625B',
        marker: '#FFE45C', // highlighter
        redline: '#B8142F',
      },
      fontFamily: {
        sans: ['"Schibsted Grotesk Variable"', 'system-ui', 'sans-serif'],
        // Only for words that come from a contract.
        contract: ['"STIX Two Text Variable"', 'Georgia', 'serif'],
      },
      fontSize: {
        hero: ['clamp(2.5rem, 1.3rem + 4.4vw, 4.75rem)', { lineHeight: '0.98', letterSpacing: '-0.035em' }],
        title: ['clamp(2rem, 1.4rem + 2.2vw, 3.25rem)', { lineHeight: '1.04', letterSpacing: '-0.028em' }],
        lead: ['clamp(1.0625rem, 1rem + 0.35vw, 1.25rem)', { lineHeight: '1.5' }],
      },
    },
  },
};
