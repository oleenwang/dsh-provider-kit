import { defineConfig } from 'tsdown'

/**
 * The kit ships plain ESM: providers bundle its client half into their own
 * Web client bundle and import its Host half as an external peer, so the
 * registry is one instance per process.
 *
 * React stays external — the Web client runtime provides it — and no
 * Harness client package is imported here.
 */
export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'client/index': 'src/client/index.ts',
  },
  format: ['esm'],
  target: 'es2022',
  outDir: 'lib',
  clean: true,
  sourcemap: true,
  dts: true,
  // The sources import each other with explicit `.ts` extensions, which the
  // declaration bundler cannot chase into its own output. Emitting one
  // declaration file per source keeps the published types correct without
  // the bundler rewriting the specifiers.
  dtsOptions: { resolve: false },
  outExtensions: () => ({ js: '.js', dts: '.d.ts' }),
  deps: {
    neverBundle: ['react', 'react/jsx-runtime'],
  },
})
