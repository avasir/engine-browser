import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // 桌面打包版用 file:// 加载，资源必须是相对路径（否则 /assets 会被解析到磁盘根目录）
  base: './',
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
});
