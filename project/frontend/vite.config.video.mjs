// A temporary vite config for the video run: the same app, but the API proxy points at the local
// test gateway on 7301 instead of the owner's server on 7001. It is deleted after the run.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

const TARGET = process.env.BRTS_VIDEO_API || 'http://127.0.0.1:7301'

export default defineConfig({
    define: { global: 'window' },
    plugins: [react()],
    resolve: { alias: { '@': path.resolve(process.cwd(), './src') } },
    server: {
        proxy: {
            '/api': {
                target: TARGET, changeOrigin: true, ws: true,
                configure: (proxy) => { proxy.on('proxyReq', (proxyReq) => { proxyReq.removeHeader('accept-encoding') }) },
            },
            '/socket.io': { target: TARGET, changeOrigin: true, ws: true },
            '/downloads': { target: TARGET, changeOrigin: true },
            '/uploads': { target: TARGET, changeOrigin: true },
        },
    },
    optimizeDeps: { include: ['mermaid', 'prismjs', 'framer-motion', 'lucide-react'] },
})
