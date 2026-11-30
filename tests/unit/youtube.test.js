import { describe, it, expect } from 'vitest';
import { parseYoutubeId, youtubeWatchUrl } from '../../src/services/youtube.js';

const ID = 'GGaEEvzGUEg';

describe('youtube', () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}?si=x`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://music.youtube.com/watch?v=${ID}`,
    `m.youtube.com/watch?v=${ID}`,
    ID,
  ])('acepta %s', (u) => expect(parseYoutubeId(u)).toBe(ID));

  it.each([
    'javascript:alert(1)',
    `https://evil.com/watch?v=${ID}`,
    `https://youtube.com.evil.com/watch?v=${ID}`,
    'https://www.youtube.com/watch?v=corto',
    'hola',
    '',
    null,
  ])('rechaza %p', (u) => expect(parseYoutubeId(u)).toBeNull());

  it('arma el enlace de YouTube desde el ID', () => {
    expect(youtubeWatchUrl(ID)).toBe(`https://www.youtube.com/watch?v=${ID}`);
  });
});
