import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../dist/index.html', import.meta.url);
const html = await readFile(file, 'utf8');
if (!html.includes('</head>'))
  throw new Error('Expo export did not include an HTML head.');

await writeFile(
  file,
  html.replace(
    '</head>',
    [
      '  <link rel="manifest" href="./manifest.webmanifest" />',
      '  <link rel="apple-touch-icon" href="./icons/diary-192.png" />',
      '  <meta name="theme-color" content="#E3E7DE" />',
      '  </head>',
    ].join('\n'),
  ),
);
