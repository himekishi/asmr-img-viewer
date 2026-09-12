// ROLE: Bundle source modules into installable debug and production userscripts.
import { context, build } from 'esbuild';
import config from './userscript.config.js';

const watch = process.argv.includes('--watch');
const debug = watch || process.argv.includes('--debug');
const output = debug ? config.debugOutput : config.output;

function header() {
  const lines = [
    '// ==UserScript==',
    `// @name        ${config.meta.name}${debug ? ' (Debug)' : ''}`,
    `// @version     ${config.meta.version}`,
    `// @description ${config.meta.description}`,
    ...config.meta.match.map(value => `// @match       ${value}`),
    ...config.meta.grant.map(value => `// @grant       ${value}`),
    `// @run-at      ${config.meta.runAt}`,
    '// ==/UserScript=='
  ];
  return lines.join('\n');
}

const options = {
  entryPoints: [config.entry],
  outfile: output,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  banner: { js: header() },
  define: { __DEV__: String(debug) },
  drop: debug ? [] : ['console']
};

if (watch) {
  const builder = await context(options);
  await builder.watch();
  console.log(`[build] Watching ${config.entry}`);
} else {
  await build(options);
  console.log(`[build] Built ${output}`);
}
