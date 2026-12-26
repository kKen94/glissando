/**
 * What the pre-commit hook does, on the staged files only. Prettier comes first and rewrites what is out of place: its
 * changes go into the commit. The other tools only report, and what they find is the author's to fix and to stage. The
 * hook runs one task at a time (`--concurrent false`), so none reads a file that Prettier is still writing.
 */
export default {
  '*': ['prettier --write --ignore-unknown', 'secretlint --maskSecrets'],
  '*.{js,mjs,ts,mts,html}': 'eslint --max-warnings 0 --no-warn-ignored',
  '*.scss': 'stylelint --max-warnings 0',
};
