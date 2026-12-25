/**
 * What the pre-commit hook checks, on the staged files only. It reports and changes nothing: the fix is the author's to
 * make and to stage.
 */
export default {
  '*': ['prettier --check --ignore-unknown', 'secretlint --maskSecrets'],
  '*.{js,json,mjs,ts,mts,html}': 'eslint --max-warnings 0 --no-warn-ignored',
  '*.scss': 'stylelint --max-warnings 0',
};
