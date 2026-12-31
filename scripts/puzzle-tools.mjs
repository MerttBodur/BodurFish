// Load the offline TypeScript tools using the same module resolution as the app.
import { createServer } from 'vite';

const server = await createServer({
  configFile: false, appType: 'custom',
  server: { middlewareMode: true, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const { run } = await server.ssrLoadModule('/scripts/puzzles/cli.ts');
  await run(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await server.close();
}
