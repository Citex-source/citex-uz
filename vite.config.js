import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-icons': ['lucide-react'],
          'vendor-motion': ['framer-motion'],
          'vendor-ui': ['react-hot-toast'],
          'vendor-utils': ['axios'],
          'lib-api': ['./src/lib/api'],
          'vendor-sanitize': ['dompurify'],
          'pages-admin': [
            './src/pages/admin/DashboardPage',
            './src/pages/admin/ArticlesListPage',
            './src/pages/admin/ArticleEditPage',
            './src/pages/admin/JournalsListPage',
            './src/pages/admin/AuthorsListPage',
            './src/pages/admin/UsersListPage',
            './src/pages/admin/BlogListPage',
            './src/pages/admin/BlogEditPage',
          ],
          'pages-ai': [
            './src/pages/AiChatPage',
            './src/components/ai/AiChat',
          ],
        }
      }
    }
  },
})
