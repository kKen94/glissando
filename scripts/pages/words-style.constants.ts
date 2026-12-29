import { WORDS_CLASS } from './words-class.constants';

/**
 * How the words of a page look before the app starts. Who runs the page never sees them, or they would show for a
 * moment; for everybody else the title of the section is larger than those under it, as in the app.
 */
export const WORDS_STYLE =
  `@media (scripting:enabled){.${WORDS_CLASS}{display:none}}` + `.${WORDS_CLASS} h2{font:600 28px/1.1 var(--serif)}`;
