/** @type {import('tailwindcss').Config} */
export default {
    // `dark:` follows the theme the person chose (Light / Dark / System → .theme-dark on <html>),
    // not only the computer's setting
    darkMode: ['selector', '.theme-dark'],
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'system-ui', 'sans-serif'],
            },
            colors: {
                background: "var(--background)",
                foreground: "var(--foreground)",
            },
            backdropBlur: {
                xs: '2px',
            }
        },
    },
    plugins: [],
}

