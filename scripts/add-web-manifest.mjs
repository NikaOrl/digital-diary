import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';

const version =
  process.env.GITHUB_SHA ??
  execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (!/^[a-f0-9]{40}$/.test(version)) throw new Error('Invalid release commit.');

const file = new URL('../dist/index.html', import.meta.url);
const html = await readFile(file, 'utf8');
if (!html.includes('</head>'))
  throw new Error('Expo export did not include an HTML head.');

await writeFile(
  file,
  html.replace(
    '</head>',
    [
      `  <meta name="diary-version" content="${version}" />`,
      '  <link rel="manifest" href="./manifest.webmanifest" />',
      '  <link rel="apple-touch-icon" href="./icons/diary-192.png" />',
      '  <meta name="theme-color" content="#E3E7DE" />',
      '  </head>',
    ].join('\n'),
  ),
);
await writeFile(
  new URL('./version.json', file),
  JSON.stringify({ version }) + '\n',
);
