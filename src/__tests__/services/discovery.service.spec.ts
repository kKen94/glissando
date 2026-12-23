import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, type TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DISCOVERY, LISTENBRAINZ_API_URL, MUSICBRAINZ_API_URL, OPEN_TIMEOUT_MS, RECCOBEATS_API_URL } from '@constants';
import type {
  Discovery,
  DiscoverySeeds,
  FeaturesRow,
  GenreRadio,
  MusicBrainzArtistSearch,
  RecordingMetadata,
} from '@models';
import { AtlasService, DiscoveryService } from '@services';

import { FakeAtlas } from '../_atlas';

const ARTIST_RADIO = `${LISTENBRAINZ_API_URL}/lb-radio/artist/`;
const TAG_RADIO = `${LISTENBRAINZ_API_URL}/lb-radio/tags?`;
const METADATA = `${LISTENBRAINZ_API_URL}/metadata/recording/`;
const SEARCH = `${MUSICBRAINZ_API_URL}/artist?`;
const SOUND = `${RECCOBEATS_API_URL}/audio-features?`;

const SONGWRITERS: GenreRadio = { tags: ["canzone d'autore"], family: 'songwriters', style: 'italianSongwriters' };
const ROCK: GenreRadio = { tags: ['rock'], family: 'rock', style: null };

const details = (title: string, isrcs: string[], change: Partial<RecordingMetadata> = {}): RecordingMetadata => ({
  artist: { name: 'Lucio Dalla', artists: [{ artist_mbid: 'a-dalla', name: 'Lucio Dalla', area: 'Italy' }] },
  recording: { name: title, length: 240_000, isrcs },
  release: { year: 1986 },
  ...change,
});

/** A MusicBrainz search that found these artists, best first. */
const searchOf = (...artists: NonNullable<MusicBrainzArtistSearch['artists']>): MusicBrainzArtistSearch => ({
  artists,
});

const sound = (isrc: string | null, valence = 0.3): FeaturesRow => ({
  isrc,
  valence,
  energy: 0.4,
  danceability: 0.5,
  acousticness: 0.6,
  instrumentalness: 0,
  speechiness: 0.04,
  mode: 1,
});

describe('Given the search for new songs in the open services', () => {
  let atlas: FakeAtlas;
  let http: HttpTestingController;
  let discovery: DiscoveryService;

  /** Lets the answers given so far reach the service, so its next requests are sent. */
  const settle = async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(0);
  };

  /** The one request waiting at an address that starts this way. */
  const next = async (start: string): Promise<TestRequest> => {
    await settle();
    return http.expectOne(request => request.url.startsWith(start));
  };

  /** Takes every request sent so far to an address that starts this way, leaving out those given up on. */
  const take = (start: string): TestRequest[] =>
    http.match(request => request.url.startsWith(start)).filter(request => !request.cancelled);

  /** Answers the details and the sound of the recordings, the way the open services do. */
  const answerSongs = async (
    metadata: Readonly<Record<string, RecordingMetadata | null>>,
    rows: readonly FeaturesRow[],
  ): Promise<void> => {
    (await next(METADATA)).flush(metadata);
    (await next(SOUND)).flush({ content: rows });
  };

  const run = (seeds: Partial<DiscoverySeeds>): Promise<Discovery> =>
    discovery.discover({ artists: [], radios: [], ...seeds });

  beforeEach(() => {
    vi.useFakeTimers();
    atlas = new FakeAtlas();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AtlasService, useValue: atlas }],
    });
    http = TestBed.inject(HttpTestingController);
    discovery = TestBed.inject(DiscoveryService);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  describe('When an artist of the atlas is typed', () => {
    it('Then its radio brings the songs of its own and of the artists near it, with their sound', async () => {
      expect.assertions(6);

      atlas.artistIdOf.mockResolvedValue('a-dalla');
      const found = run({ artists: ['Lucio Dalla'] });
      const radio = await next(ARTIST_RADIO);
      expect(radio.request.url).toBe(
        `${ARTIST_RADIO}a-dalla?mode=easy&max_similar_artists=8&max_recordings_per_artist=4&pop_begin=0&pop_end=100`,
      );
      radio.flush({
        'a-dalla': [
          { recording_mbid: 'r1' },
          { recording_mbid: 'r2' },
          { recording_mbid: 'r4' },
          { recording_mbid: 'r5' },
        ],
        'a-degregori': [
          { recording_mbid: 'r3', similar_artist_name: 'Francesco De Gregori' },
          { recording_mbid: 'r1', similar_artist_name: 'Francesco De Gregori' },
          { similar_artist_name: 'Ron' },
        ],
      });
      const metadata = await next(METADATA);
      expect(metadata.request.url).toBe(`${METADATA}?recording_mbids=r1,r2,r4,r5,r3&inc=artist%20release`);
      metadata.flush({
        r1: details('Caruso', ['ITB008600001', 'ITB008600002', 'ITB008600003']),
        r2: details('Caruso (Live)', ['ITB008600009']),
        r4: details('[encore break 1]', ['ITB008600010']),
        r5: details('Suicide Song', ['ITB008600011']),
        r3: details('Intro', ['ITB007900001'], {
          recording: { name: 'Intro', length: 30_000, isrcs: ['ITB007900001'] },
        }),
      });
      const features = await next(SOUND);
      expect(features.request.url).toBe(`${SOUND}ids=ITB008600001,ITB008600002`);
      features.flush({ content: [sound('ITB008600001', 0.2), sound('ITB008600002', 0.4), sound(null)] });

      const result = await found;
      expect(result.songs.map(song => [song.title, song.origin, song.isrc, song.lyrics, song.families])).toEqual([
        ['Caruso', 'live', 'ITB008600001', 'it', []],
      ]);
      expect(result.near).toEqual(['francescodegregori', 'ron']);
      expect(result.failed).toEqual([]);
    });

    it('Then a recording with no code, or no sound on ReccoBeats, is left out, and what is not found brings nothing', async () => {
      expect.assertions(4);

      atlas.artistIdOf.mockImplementation(name => Promise.resolve(`a-${name}`));
      const found = run({ artists: ['Dalla'] });
      (await next(ARTIST_RADIO)).flush({ 'a-Dalla': [{ recording_mbid: 'r1' }, { recording_mbid: 'r2' }] });
      (await next(METADATA)).flush({ r1: details('Caruso', []), r2: details('Anna e Marco', ['ITB007900002']) });
      (await next(SOUND)).flush({});
      expect((await found).songs).toEqual([]);

      const noRadio = run({ artists: ['Ron'] });
      (await next(ARTIST_RADIO)).flush('', { status: 404, statusText: 'Not Found' });
      expect(await noRadio).toEqual({ songs: [], near: [], failed: [] });

      const noDetails = run({ artists: ['Mina'] });
      (await next(ARTIST_RADIO)).flush({ 'a-Mina': [{ recording_mbid: 'r5' }] });
      (await next(METADATA)).flush('', { status: 404, statusText: 'Not Found' });
      expect((await noDetails).songs).toEqual([]);

      const noSound = run({ artists: ['Battiato'] });
      (await next(ARTIST_RADIO)).flush({ 'a-Battiato': [{ recording_mbid: 'r6' }] });
      (await next(METADATA)).flush({ r6: details('La cura', ['ITB009600001']) });
      (await next(SOUND)).flush('', { status: 404, statusText: 'Not Found' });
      expect((await noSound).songs).toEqual([]);
    });
  });

  describe('When an artist the atlas lacks is typed', () => {
    it('Then MusicBrainz is asked for it, and only an artist it is sure of is taken', async () => {
      expect.assertions(4);

      const unsure = run({ artists: ['Le "Vibrazioni"'] });
      const search = await next(SEARCH);
      expect(search.request.url).toBe(`${SEARCH}query=artist%3A%22Le%20Vibrazioni%22&fmt=json&limit=3`);
      search.flush(searchOf({ id: 'm1', name: 'Le Vibrazioni', score: 80 }, { id: 'm2' }));
      expect(await unsure).toEqual({ songs: [], near: [], failed: [] });

      // MusicBrainz takes the next search a second after its last answer.
      await vi.advanceTimersByTimeAsync(DISCOVERY.musicBrainzGapMs);
      const sure = run({ artists: ['Subsonica'] });
      // A namesake that MusicBrainz scores far lower does not stand in the way.
      (await next(SEARCH)).flush(
        searchOf({ id: 'm3', name: 'Subsonica', score: 100 }, { id: 'm4', name: 'Subsonica', score: 60 }),
      );
      const radio = await next(ARTIST_RADIO);
      expect(radio.request.url).toContain(`${ARTIST_RADIO}m3?`);
      // An empty radio has no recordings to ask the details of.
      radio.flush({});
      expect((await sure).songs).toEqual([]);
    });

    it('Then a search with no answer of MusicBrainz brings nothing', async () => {
      expect.assertions(1);

      const found = run({ artists: ['Nobody'] });
      (await next(SEARCH)).flush({});

      expect(await found).toEqual({ songs: [], near: [], failed: [] });
    });

    it('Then namesakes that MusicBrainz is as sure of bring no radio, rather than the wrong one', async () => {
      expect.assertions(2);

      const found = run({ artists: ['Mina'] });
      (await next(SEARCH)).flush(
        searchOf({ id: 'm1', name: 'Mina', score: 100 }, { id: 'm2', name: 'MINA', score: 97 }),
      );
      await settle();

      expect(take(ARTIST_RADIO)).toEqual([]);
      expect(await found).toEqual({ songs: [], near: [], failed: [] });
    });

    it('Then the artist that bears the typed name, or has it as another name, is taken before a better known one', async () => {
      expect.assertions(2);

      // MusicBrainz ranks Kate Bush first for "Bush", and the band Bush second: its answer of 15 December 2026.
      const band = run({ artists: ['Bush'] });
      (await next(SEARCH)).flush(
        searchOf(
          { id: 'kate', name: 'Kate Bush', score: 100, aliases: [{ name: 'Catherine Bush' }, {}] },
          { id: 'band', name: 'Bush', score: 95 },
        ),
      );
      const radio = await next(ARTIST_RADIO);
      expect(radio.request.url).toContain(`${ARTIST_RADIO}band?`);
      radio.flush({});
      await band;

      await vi.advanceTimersByTimeAsync(DISCOVERY.musicBrainzGapMs);
      const alias = run({ artists: ['PFM'] });
      (await next(SEARCH)).flush(
        searchOf({ id: 'pfm', name: 'Premiata Forneria Marconi', score: 100, aliases: [{ name: 'P.F.M.' }] }),
      );
      const other = await next(ARTIST_RADIO);
      expect(other.request.url).toContain(`${ARTIST_RADIO}pfm?`);
      other.flush({});
      await alias;
    });
  });

  describe('When the atlas is still on its way', () => {
    it('Then a typed artist waits for it, and takes the id the atlas has without a search', async () => {
      expect.assertions(2);

      let load = (): void => undefined;
      atlas.artistIdOf.mockReturnValue(new Promise(resolve => (load = (): void => resolve('a-dalla'))));
      const found = run({ artists: ['Lucio Dalla'] });
      await settle();
      expect(take(SEARCH)).toEqual([]);

      load();
      const radio = await next(ARTIST_RADIO);
      expect(radio.request.url).toContain(`${ARTIST_RADIO}a-dalla?`);
      radio.flush({});
      await found;
    });

    it('Then an artist looked for while the atlas failed is looked for again the next time', async () => {
      expect.assertions(2);

      atlas.artistIdOf.mockRejectedValueOnce(new Error('No atlas'));
      const first = run({ artists: ['Mina'] });
      (await next(SEARCH)).flush(searchOf({ id: 'm-mina', name: 'Mina', score: 100 }));
      const searched = await next(ARTIST_RADIO);
      expect(searched.request.url).toContain(`${ARTIST_RADIO}m-mina?`);
      searched.flush({});
      await first;

      // The atlas loads for the next playlist, and has the artist.
      atlas.artistIdOf.mockResolvedValue('a-mina');
      const second = run({ artists: ['Mina'] });
      const known = await next(ARTIST_RADIO);
      expect(known.request.url).toContain(`${ARTIST_RADIO}a-mina?`);
      known.flush({});
      await second;
    });
  });

  describe('When genres are picked', () => {
    it('Then each radio asks for songs with all its tags, and its songs take its family and its genre', async () => {
      expect.assertions(3);

      const found = run({ radios: [SONGWRITERS] });
      const radio = await next(TAG_RADIO);
      expect(radio.request.url).toBe(
        `${TAG_RADIO}tag=canzone%20d'autore&operator=AND&pop_begin=0&pop_end=100&count=${DISCOVERY.perRadio}`,
      );
      radio.flush([{ recording_mbid: 'r1' }, { percent: 3 }]);
      await answerSongs({ r1: details('Futura', ['ITB008000001']) }, [sound('ITB008000001')]);

      const [song] = (await found).songs;
      expect(song?.families).toEqual(['songwriters']);
      expect(song?.styles).toEqual(['italianSongwriters']);
    });

    it('Then a whole family takes no genre, and an answer that is not a list brings nothing', async () => {
      expect.assertions(2);

      const family = run({ radios: [ROCK] });
      (await next(TAG_RADIO)).flush([{ recording_mbid: 'r1' }]);
      await answerSongs({ r1: details('Albachiara', ['ITB007900003']) }, [sound('ITB007900003')]);
      expect((await family).songs.map(song => [song.families, song.styles])).toEqual([[['rock'], []]]);

      const odd = run({ radios: [{ tags: ['jazz'], family: 'jazz', style: null }] });
      (await next(TAG_RADIO)).flush({ message: 'odd' });
      expect((await odd).songs).toEqual([]);
    });

    it('Then six radios at most are asked, and two genres with the same tags share one radio', async () => {
      expect.assertions(1);

      const radios = Array.from({ length: 8 }, (_, index) => ({ ...ROCK, tags: [`tag ${index}`] }));
      const found = run({ radios: [ROCK, { ...ROCK, family: 'pop' }, ...radios] });
      const answered: string[] = [];
      // Two at a time: three rounds answer the six radios, and a fourth finds none left.
      for (let round = 0; round < 4; round += 1) {
        await settle();
        take(TAG_RADIO).forEach(request => {
          answered.push(request.request.url);
          request.flush([]);
        });
      }
      await found;

      expect([answered.length, answered.filter(url => url.includes('tag=rock&')).length]).toEqual([
        DISCOVERY.radios,
        1,
      ]);
    });
  });

  describe('When the same artist or radio is asked again in the visit', () => {
    it('Then what it brought is kept, and a failure is asked again', async () => {
      expect.assertions(3);

      const first = run({ radios: [ROCK] });
      (await next(TAG_RADIO)).flush('', { status: 500, statusText: 'Server Error' });
      expect((await first).failed).toEqual(['ListenBrainz']);

      const second = run({ radios: [ROCK] });
      (await next(TAG_RADIO)).flush([{ recording_mbid: 'r1' }]);
      await answerSongs({ r1: details('Albachiara', ['ITB007900003']) }, [sound('ITB007900003')]);
      expect((await second).songs).toHaveLength(1);

      const third = await run({ radios: [ROCK] });
      expect(third.songs).toHaveLength(1);
    });
  });

  describe('When a service fails', () => {
    it('Then a refusal stops the page asking that service, and anything that needs it, and the playlist names it', async () => {
      expect.assertions(3);

      const first = run({ radios: [ROCK] });
      (await next(TAG_RADIO)).flush([{ recording_mbid: 'r1' }]);
      (await next(METADATA)).flush({ r1: details('Albachiara', ['ITB007900003']) });
      (await next(SOUND)).flush('', { status: 403, statusText: 'Forbidden' });
      expect((await first).failed).toEqual(['ReccoBeats']);

      // Without ReccoBeats no song found would have its sound: neither the radios nor the artists are asked.
      atlas.artistIdOf.mockImplementation(name => Promise.resolve(name === 'Lucio Dalla' ? 'a-dalla' : undefined));
      const second = run({ artists: ['Lucio Dalla', 'Verdena'], radios: [SONGWRITERS] });
      await settle();
      expect(take('https://')).toEqual([]);
      expect((await second).failed).toEqual(['ReccoBeats']);
    });

    it('Then a busy MusicBrainz is not asked again in the visit, not even by the searches waiting their turn', async () => {
      expect.assertions(3);

      const first = run({ artists: ['Subsonica', 'Verdena'] });
      (await next(SEARCH)).flush('', { status: 503, statusText: 'Service Unavailable' });
      await vi.advanceTimersByTimeAsync(DISCOVERY.musicBrainzGapMs);
      expect(take(SEARCH)).toEqual([]);
      expect((await first).failed).toEqual(['MusicBrainz']);

      const second = await run({ artists: ['Marlene Kuntz'] });
      expect(second.failed).toEqual(['MusicBrainz']);
    });

    it('Then an answer that makes no sense fails as ListenBrainz', async () => {
      expect.assertions(1);

      const found = run({ radios: [ROCK] });
      (await next(TAG_RADIO)).flush([{ recording_mbid: 'r1' }]);
      (await next(METADATA)).flush({ r1: null });

      expect((await found).failed).toEqual(['ListenBrainz']);
    });

    it('Then a request past its own time fails as its service', async () => {
      expect.assertions(1);

      const found = run({ radios: [ROCK] });
      await next(TAG_RADIO);
      await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS.ListenBrainz);

      expect((await found).failed).toEqual(['ListenBrainz']);
    });
  });

  describe('When the services answer slowly', () => {
    it('Then MusicBrainz is asked one request at a time, and the others two at a time', async () => {
      expect.assertions(4);

      const artists = run({ artists: ['A', 'B'] });
      await settle();
      const [first, ...moreSearches] = take(SEARCH);
      expect(moreSearches).toHaveLength(0);
      first?.flush({});
      await vi.advanceTimersByTimeAsync(DISCOVERY.musicBrainzGapMs);
      const second = take(SEARCH);
      expect(second).toHaveLength(1);
      second[0]?.flush({});
      await artists;

      const radios = run({ radios: [ROCK, SONGWRITERS, { ...ROCK, tags: ['metal'] }] });
      await settle();
      const [one, two, ...others] = take(TAG_RADIO);
      expect([one !== undefined, two !== undefined, others.length]).toEqual([true, true, 0]);
      one?.flush([]);
      await settle();
      const third = take(TAG_RADIO);
      expect(third).toHaveLength(1);
      two?.flush([]);
      third[0]?.flush([]);
      await radios;
    });

    it('Then MusicBrainz is asked again a second after its last answer, at the soonest', async () => {
      expect.assertions(3);

      const found = run({ artists: ['A', 'B'] });
      const first = await next(SEARCH);
      // The answer takes a while: the next search waits from the answer, not from when the first one left.
      await vi.advanceTimersByTimeAsync(700);
      first.flush({});
      await vi.advanceTimersByTimeAsync(DISCOVERY.musicBrainzGapMs - 1);
      expect(take(SEARCH)).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      const second = take(SEARCH);
      expect(second).toHaveLength(1);
      second[0]?.flush({});

      expect(await found).toEqual({ songs: [], near: [], failed: [] });
    });

    it('Then the search stops at its time budget, and names the service it was still waiting for', async () => {
      expect.assertions(2);

      // Each search on MusicBrainz waits its turn: the second one starts a second after the first runs out of time.
      const found = run({ artists: ['A', 'B'] });
      await settle();
      const late = OPEN_TIMEOUT_MS.MusicBrainz + DISCOVERY.musicBrainzGapMs;
      await vi.advanceTimersByTimeAsync(late);
      const waiting = take(SEARCH);
      expect(waiting).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(DISCOVERY.budgetMs - late);

      expect((await found).failed).toEqual(['MusicBrainz']);
      // The search the budget cut ends on its own, later.
      waiting[0]?.flush({});
    });
  });
});
