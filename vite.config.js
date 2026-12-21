import { defineConfig } from 'vite'
export default defineConfig({
  define: {
    __DOWNLOADS__: JSON.stringify(
      JSON.parse(process.env.RELAY_DOWNLOADS || '{}'),
    ),
  },
})
