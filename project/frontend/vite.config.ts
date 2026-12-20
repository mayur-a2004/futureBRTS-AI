import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
    define: {
        global: 'window',
    },
    plugins: [react()],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
    server: {
        proxy: {
            '/api': {
                // the gateway the proxy talks to; VITE_GATEWAY_URL moves it when 7001 is taken
                target: process.env.VITE_GATEWAY_URL || 'http://127.0.0.1:7001',
                changeOrigin: true,
                ws: true,
                configure: (proxy) => {
                    proxy.on('proxyReq', (proxyReq) => {
                        proxyReq.removeHeader('accept-encoding'); // prevent gzip buffering
                    });
                },
            },
            // the live connection (quiz battle, notices, build progress) goes to the same gateway
            '/socket.io': {
                target: 'http://127.0.0.1:7001',
                changeOrigin: true,
                ws: true,
            },
            '/downloads': {
                target: 'http://127.0.0.1:7001',
                changeOrigin: true,
            },
            '/uploads': {
                target: 'http://127.0.0.1:7001',
                changeOrigin: true,
            }
        }
    },
    optimizeDeps: {
        include: ['mermaid', 'prismjs', 'framer-motion', 'lucide-react']
    },
    build: {
        target: 'esnext',
        minify: 'esbuild',
        cssMinify: true,
        rollupOptions: {
            output: {
                manualChunks: {
                    'vendor-react': ['react', 'react-dom', 'react-router-dom'],
                    'vendor-icons': ['lucide-react'],
                    'vendor-motion': ['framer-motion'],
                    'vendor-utils': ['axios', 'clsx', 'tailwind-merge']
                }
            }
        }
    }
})
