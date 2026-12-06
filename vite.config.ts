import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => {
  const isCrazyGames = mode === 'crazygames';

  return {
    base: './',
    define: {
      __CRAZYGAMES_BUILD__: JSON.stringify(isCrazyGames),
    },
    plugins: isCrazyGames
      ? [
          {
            name: 'crazygames-sdk-head-sync',
            transformIndexHtml(html) {
              // CrazyGames QA spec: load crazygames-sdk-v3.js synchronously in <head>
              // so window.CrazyGames.SDK is guaranteed ready before game scripts run.
              return html.replace(
                '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js" async></script>',
                '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>'
              );
            },
          },
        ]
      : [],
    build: {
      outDir: isCrazyGames ? 'dist-crazygames' : 'dist',
      target: 'es2020',
      assetsInlineLimit: 8192,
      sourcemap: false,
      minify: 'esbuild',
    },
    server: {
      port: 5173,
      host: true,
    },
  };
});
