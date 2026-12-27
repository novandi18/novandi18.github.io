import type { ArtWork } from './types';

const BASE = '/assets/images/portofolio';

/**
 * Order and titles follow the previous site, without its portraits of public figures (owner
 * decision, docs/DECISIONS.md, ADR 025). Dimensions are those of the untouched originals.
 */
export const ARTWORKS: readonly ArtWork[] = [
  {
    id: 'the-coast-of-tears',
    title: 'The Coast Of Tears',
    alt: 'A dark-haired figure in a white dress runs along a grassy sea wall under a wide blue sky, beside two columns of white Japanese lettering.',
    signature: 'Signed @novan_r18',
    src: `${BASE}/thecoastoftears.png`,
    width: 1920,
    height: 1378,
    thumb: {
      src: `${BASE}/thumbs/thecoastoftears-900.webp`,
      width: 900,
      height: 646,
      wide: { src: `${BASE}/thumbs/thecoastoftears-1600.webp`, width: 1600 },
    },
  },
  {
    id: 'the-quiet-girl',
    title: 'The Quiet Girl',
    alt: 'Seen from behind, a girl with a black bob and a loose pale pink shirt looks down at her phone by a railing while green leaves drift past; Japanese lettering across the top.',
    signature: 'Signed @novan_r18',
    src: `${BASE}/quietgirl.png`,
    width: 1083,
    height: 1622,
    thumb: { src: `${BASE}/thumbs/quietgirl-900.webp`, width: 900, height: 1348 },
  },
  {
    id: 'hijab',
    title: 'Hijab',
    alt: 'A smiling young woman in a hijab that shifts from green to blue rests her cheek on her hand, wearing a grey and red sweater against a peach and pink background.',
    signature: 'Signed novan_r18',
    src: `${BASE}/hijab.jpg`,
    width: 1637,
    height: 2048,
    thumb: { src: `${BASE}/thumbs/hijab-900.webp`, width: 900, height: 1126 },
  },
];

export const ART_CREDIT = 'Every piece is drawn by Novandi Ramadhan.';
