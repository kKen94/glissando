/**
 * The permissions a token was given, from the `scope` of Spotify's answer. Spotify documents the field; when an answer
 * lacks it, what the page already knew stands: the permissions it asked for after a sign-in, since Spotify's consent
 * gives all of them or none, and the session's own after a refresh. An empty field means none.
 *
 * @param scope The permissions separated by spaces, as Spotify sends them.
 * @param otherwise What stands when the answer has no `scope`.
 * @returns The permissions.
 */
export const scopesOf = (scope: string | undefined, otherwise: readonly string[]): readonly string[] =>
  scope === undefined ? otherwise : scope.split(' ').filter(part => part !== '');
