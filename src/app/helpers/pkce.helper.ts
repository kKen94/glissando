/**
 * Bytes in base64url, the alphabet of the PKCE challenge: no padding, and `-` and `_` instead of `+` and `/`.
 *
 * @param bytes The bytes.
 * @returns Their base64url text.
 */
export const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
