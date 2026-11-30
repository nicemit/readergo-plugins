import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      {
        find: '@readergo/plugin-contracts',
        replacement: path.resolve(root, '../readergo/packages/plugin-contracts/src/index.ts'),
      },
      {
        find: '@readergo/plugin-sdk',
        replacement: path.resolve(root, '../readergo/packages/plugin-sdk/src/index.ts'),
      },
      {
        find: '@',
        replacement: path.resolve(root, '../readergo/src'),
      },
    ],
  },
  test: {
    include: ['plugins/**/*.test.ts'],
  },
});
