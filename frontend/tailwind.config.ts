import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}'
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#0f2537',
          teal: '#0d6e63',
          tealLight: '#e9f4f2',
          slate: '#475569'
        }
      }
    }
  },
  plugins: []
};

export default config;
