import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';

import { devkit, localData } from './chatgpt-location.mjs';

const revision = '0a36fefeb913055c8c7a1a29b63d82b96b2e841a';
const run = (file, args, cwd) =>
  execFileSync(file, args, { cwd, stdio: 'inherit' });

mkdirSync(localData, { recursive: true, mode: 0o700 });
if (!existsSync(devkit)) {
  run(
    'git',
    [
      'clone',
      'https://github.com/openai/sign-in-with-chatgpt-devkit.git',
      devkit,
    ],
    localData,
  );
}
run('git', ['checkout', '--detach', revision], devkit);
run(
  'npm',
  [
    'ci',
    '--workspace',
    '@siwc/local',
    '--include-workspace-root',
    '--ignore-scripts',
  ],
  devkit,
);
run('npm', ['run', 'build', '--workspace', '@siwc/local'], devkit);
