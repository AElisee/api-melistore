import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Retire du journal les entrées écrites pendant les tests.
    globalSetup: ['./test/journal-global-setup.ts'],
    // Les fichiers e2e partagent la vraie base : un à la fois.
    fileParallelism: false,
  },
});
