/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta primaria (placeholder índigo). Reemplázala por la de tu marca.
        primary: {
          50:  '#EEF2FF',
          100: '#E0E7FF',
          200: '#C7D2FE',
          300: '#A5B4FC',
          400: '#818CF8',
          500: '#4F46E5', // Brand main — cámbialo
          600: '#4338CA',
          700: '#3730A3',
          800: '#312E81',
          900: '#1E1B4B',
        },
        brand: {
          main:       '#4F46E5',
          'main-dark':'#4338CA',
          'main-50':  '#EEF2FF',
          flame:      '#4F46E5',
          ink:        '#0B1220',
          slate:      '#475569',
        },
        accent: { 400: '#FFD24C', 500: '#FFC107', 600: '#E0A800' },
        gold:   { 400: '#F5C542', 500: '#E0A800', 600: '#B98900' },
        emerald2: { 500: '#10B981', 600: '#059669' },
        surface: {
          0:   '#FFFFFF',
          50:  '#F8FAFC',
          100: '#F1F5F9',
          150: '#E9EDF3',
          200: '#CBD5E1',
          800: '#1F2937',
          850: '#111827',
          900: '#0B1220',
          950: '#060A14',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'spin-slow': 'spin 14s linear infinite',
      },
    },
  },
  plugins: [],
}
