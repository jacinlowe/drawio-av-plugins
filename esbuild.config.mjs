import * as esbuild from 'esbuild';

await esbuild.build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  outfile: 'drawio-av.js',
  format: 'iife',
  target: ['es2020'],
  charset: 'utf8',
  banner: {
    js: '/** DrawIO AV Suite v1.0.0 — Unified Equipment, Cabling, Lighting DMX & Schedules Plugin */'
  }
});

console.log('Built drawio-av.js successfully.');
