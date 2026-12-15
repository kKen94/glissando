import type { LegalSection } from '@models';

import { SPOTIFY_APPS_URL } from './spotify.constants';

/** Where a person asks about their data: the public issues of the repository. */
const ISSUES_URL = 'https://github.com/kKen94/glissando/issues';

/** GitHub's privacy statement: GitHub Pages serves the page. */
const GITHUB_PRIVACY_URL = 'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement';

/** Spotify's privacy policy: its sign-in page sets Spotify's own cookies. */
const SPOTIFY_PRIVACY_URL = 'https://www.spotify.com/legal/privacy-policy/';

/** The licence of MusicBrainz data: the genres of the atlas carry it. */
const MUSICBRAINZ_LICENSE_URL = 'https://musicbrainz.org/doc/About/Data_License';

/**
 * The terms of use and the privacy policy, part by part. Spotify asks every app to show both before the sign-in, with
 * at least the terms and the notices its Developer Terms list (V.11 and V.12).
 */
export const LEGAL_SECTIONS: readonly LegalSection[] = [
  {
    title: 'legal.terms.title',
    paragraphs: [
      { text: 'legal.terms.agree' },
      { text: 'legal.terms.asIs' },
      { text: 'legal.terms.spotifyWarranties' },
      { text: 'legal.terms.noDerivatives' },
      { text: 'legal.terms.noReverse' },
      { text: 'legal.terms.responsible' },
      { text: 'legal.terms.beneficiary' },
    ],
  },
  {
    title: 'legal.privacy.title',
    paragraphs: [
      { text: 'legal.privacy.policy' },
      { text: 'legal.privacy.browser' },
      { text: 'legal.privacy.spotify' },
      { text: 'legal.privacy.open' },
      { text: 'legal.privacy.hosting', link: { label: 'legal.privacy.hostingLink', url: GITHUB_PRIVACY_URL } },
      { text: 'legal.privacy.cookies' },
      { text: 'legal.privacy.otherCookies', link: { label: 'legal.privacy.spotifyLink', url: SPOTIFY_PRIVACY_URL } },
      { text: 'legal.privacy.manage', link: { label: 'settings.revokeLink', url: SPOTIFY_APPS_URL } },
      { text: 'legal.privacy.contact', link: { label: 'legal.privacy.contactLink', url: ISSUES_URL } },
    ],
  },
  {
    title: 'legal.credits.title',
    paragraphs: [
      { text: 'legal.credits.songs', link: { label: 'legal.credits.songsLink', url: MUSICBRAINZ_LICENSE_URL } },
      { text: 'legal.credits.moods' },
    ],
  },
];
