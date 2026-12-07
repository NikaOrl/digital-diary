import { homedir } from 'node:os';
import { join } from 'node:path';

export const localData = join(
  homedir(),
  'Library',
  'Application Support',
  'Tikhiy Den',
);
export const devkit = join(localData, 'chatgpt-devkit');
