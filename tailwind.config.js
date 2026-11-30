/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        paper: '#F8F9FA',
        surface: '#FFFFFF',
        ink: '#111827',
        slate: '#4B5563',
        muted: '#6B7280',
        border: '#E5E7EB',
        emerald: {
          DEFAULT: '#116A4B',
          hover: '#0D533A',
          soft: '#ECFDF5',
          ring: '#A7F3D0',
        },
        grace: {
          bg: '#FEFCE8',
          text: '#B45309',
          border: '#FDE68A',
        },
        danger: {
          DEFAULT: '#B91C1C',
          bg: '#FEF2F2',
          border: '#FECACA',
        },
        comp: {
          blue: '#2563EB',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
      },
      borderRadius: {
        card: '12px',
        control: '10px',
        badge: '6px',
      },
    },
  },
  plugins: [],
};
