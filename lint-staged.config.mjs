export default {
  '*.{ts,tsx,mjs}': [
    'eslint --fix --max-warnings 0',
    'prettier --write --ignore-unknown',
  ],
  '{app.json,package.json,tsconfig.json,.prettierrc.json,README.md,knip.json}':
    'prettier --write',
};
