import { build } from 'esbuild';

await build({
  entryPoints: ['scripts/whisper-worker.mjs'],
  outfile: 'public/voice-runtime/whisper-worker.js',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
});
