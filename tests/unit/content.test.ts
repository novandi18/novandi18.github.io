import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ARTWORKS } from '../../src/content/artworks';
import { CAPABILITIES } from '../../src/content/capabilities';
import { CHAPTERS, LEGACY_ANCHORS, chapterForHash, legacyAnchorsFor } from '../../src/content/chapters';
import { CERTIFICATIONS, EDUCATION, EXPERIENCE, RECOGNITION, formatYearMonth } from '../../src/content/chronicle';
import { CREDITS } from '../../src/content/credits';
import { CV, EMAIL, IDENTITY, PROFILES } from '../../src/content/identity';
import { isSafeHref, link } from '../../src/content/links';
import { ENGAGEMENT, OFFENSE_INDEX } from '../../src/content/offense';
import { PROJECTS } from '../../src/content/projects';
import { CHAPTER_IDS } from '../../src/engine/contracts';

const LINKS = [CV, EMAIL, ...PROFILES, ...CREDITS.map((c) => c.link), ...PROJECTS.flatMap((p) => p.link ?? [])];
const publicFile = (url: string): Buffer => readFileSync(resolve('public', url.slice(1)));

/** Pixel size straight from the file header, so the declared sizes cannot drift from the files. */
function pixelSize(url: string): { width: number; height: number } {
  const data = publicFile(url);
  if (data.toString('latin1', 1, 4) === 'PNG') return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  if (data.toString('latin1', 8, 12) === 'WEBP') {
    const format = data.toString('latin1', 12, 16);
    if (format === 'VP8X') return { width: data.readUIntLE(24, 3) + 1, height: data.readUIntLE(27, 3) + 1 };
    if (format === 'VP8 ') return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
    const bits = data.readUInt32LE(21); // VP8L
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  expect(data.readUInt16BE(0), `${url} is a JPEG`).toBe(0xffd8);
  for (let at = 2; at < data.length; at += 2 + data.readUInt16BE(at + 2)) {
    const marker = data[at + 1]!;
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) return { width: data.readUInt16BE(at + 7), height: data.readUInt16BE(at + 5) };
  }
  throw new Error(`No frame header in ${url}`);
}

const descending = (values: readonly (string | number)[]): boolean =>
  values.every((value, i) => i === 0 || values[i - 1]! >= value);

describe('chapters', () => {
  it('follows the engine order, one entry per chapter', () => {
    expect(CHAPTERS.map((c) => c.id)).toEqual([...CHAPTER_IDS]);
    expect(CHAPTERS.map((c) => c.numeral)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']);
    for (const { title, label } of CHAPTERS) expect(title && label).toBeTruthy();
  });

  it('publishes the documented anchors', () => {
    expect(CHAPTERS.map((c) => c.anchor)).toEqual([
      'home', 'architect', 'disruptor', 'artifacts', 'chronicles', 'genesis', 'gateway',
    ]);
  });

  it('keeps every hash of the previous site working', () => {
    expect(LEGACY_ANCHORS).toEqual({
      connect: 'gateway',
      portofolio: 'genesis',
      projects: 'artifacts',
      experience: 'chronicles',
      about: 'architect',
    });
    expect(chapterForHash('#home')?.id).toBe('incursion');
    for (const [anchor, id] of Object.entries(LEGACY_ANCHORS)) {
      expect(chapterForHash(`#${anchor}`)?.id).toBe(id);
      expect(legacyAnchorsFor(id)).toContain(anchor);
    }
    for (const unknown of ['', '#', '#nope', '#constructor', '#__proto__', '#toString']) {
      expect(chapterForHash(unknown)).toBeUndefined();
    }
  });
});

describe('unique ids', () => {
  it.each<[string, readonly { id: string }[]]>([
    ['links', LINKS],
    ['projects', PROJECTS],
    ['experience', EXPERIENCE],
    ['education', EDUCATION],
    ['credentials', [...CERTIFICATIONS, ...RECOGNITION]],
    ['artworks', ARTWORKS],
    ['capabilities', CAPABILITIES],
    ['offense', [...ENGAGEMENT, ...OFFENSE_INDEX]],
    ['credits', CREDITS],
  ])('%s', (_name, entries) => {
    expect(entries.length).toBeGreaterThan(0);
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
    for (const { id } of entries) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('DOM ids built from anchors and projects never collide', () => {
    const ids = [
      ...CHAPTERS.map((c) => c.anchor),
      ...Object.keys(LEGACY_ANCHORS),
      ...PROJECTS.flatMap((p) => [`artifact-${p.id}`, `project-${p.id}`]),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('links', () => {
  it('are all accepted by the validator', () => {
    for (const { id, href } of LINKS) expect(isSafeHref(href), id).toBe(true);
    for (const href of ['#gateway', '/assets/images/cv/cv.pdf', 'https://example.com/a?b=c#d', 'mailto:a@b.co']) {
      expect(isSafeHref(href), href).toBe(true);
    }
  });

  it.each([
    ['script scheme', 'javascript:alert(1)'],
    ['mixed case scheme', 'JaVaScRiPt:alert(1)'],
    ['tab inside the scheme', 'java\tscript:alert(1)'],
    ['newline inside the scheme', 'java\nscript:alert(1)'],
    ['leading control character', '\u0001javascript:alert(1)'],
    ['leading space', ' javascript:alert(1)'],
    ['NUL byte', 'https://example.com/\u0000'],
    ['C1 control', 'https://example.com/\u0085'],
    ['line separator', 'https://example.com/\u2028'],
    ['data URL', 'data:text/html,<script>alert(1)</script>'],
    ['vbscript', 'vbscript:msgbox(1)'],
    ['blob', 'blob:https://example.com/1'],
    ['file', 'file:///etc/passwd'],
    ['plain http', 'http://example.com/'],
    ['protocol relative', '//example.com'],
    ['backslash protocol relative', '/\\example.com'],
    ['double backslash', '\\\\example.com'],
    ['tab hidden protocol relative', '/\t/example.com'],
    ['https without authority', 'https:example.com'],
    ['https with empty host', 'https:///example.com'],
    ['credentials', 'https://user:pass@example.com/'],
    ['host lookalike in userinfo', 'https://github.com@example.com/'],
    ['mailto with injected headers', 'mailto:a@b.co?bcc=c@d.co,e@f.co\r\nX: y'],
    ['mailto without address', 'mailto:'],
    ['mailto to many', 'mailto:a@b.co,c@d.co'],
    ['relative path', 'assets/cv.pdf'],
    ['empty hash', '#'],
    ['empty string', ''],
  ])('rejects %s', (_name, href) => {
    expect(isSafeHref(href)).toBe(false);
    expect(() => link('bad', 'Bad', href)).toThrow(/Unsafe/);
  });

  it.each([[undefined], [null], [42], [{}], [['https://example.com']]])('rejects the non-string %s', (value) => {
    expect(isSafeHref(value)).toBe(false);
  });

  it('point at the verified public targets', () => {
    expect(CV.href).toBe('/assets/images/cv/cv.pdf');
    expect(publicFile(CV.href).toString('latin1', 0, 5)).toBe('%PDF-');
    expect(EMAIL.href).toBe(`mailto:${EMAIL.detail}`);
    expect(PROFILES.map((p) => p.href)).toEqual([
      'https://github.com/novandi18',
      'https://linkedin.com/in/novandi-ramadhan/',
      'https://instagram.com/novan_r18',
    ]);
  });
});

describe('projects', () => {
  it('never links a restricted project, and always links a public one', () => {
    for (const project of PROJECTS) {
      if (project.visibility === 'restricted') {
        expect(project.link, project.id).toBeUndefined();
        expect(JSON.stringify(project)).not.toMatch(/https?:/);
      } else {
        expect(project.link?.href, project.id).toMatch(/^https:\/\/github\.com\/novandi18\/[a-z-]+$/);
      }
    }
  });

  it('states what each project is for', () => {
    expect(PROJECTS.map((p) => p.title)).toEqual(['Snap Share', 'Reflect', 'Family Agent', 'Apex', 'Journey']);
    for (const p of PROJECTS) {
      expect(p.problem ?? p.purpose, p.id).toBeTruthy();
      expect(p.solution.length && p.technologies.length, p.id).toBeGreaterThan(0);
    }
  });
});

describe('chronicle', () => {
  it('is dated correctly, most recent first', () => {
    expect(descending(EXPERIENCE.map((e) => e.start))).toBe(true);
    for (const { id, start, end } of EXPERIENCE) {
      expect(formatYearMonth(start)).toMatch(/^[A-Z][a-z]+ \d{4}$/);
      if (end) expect(end >= start && formatYearMonth(end).length > 0, id).toBe(true);
    }
    expect(descending(EDUCATION.map((e) => e.startYear))).toBe(true);
    for (const { id, startYear, endYear } of EDUCATION) expect(endYear, id).toBeGreaterThan(startYear);
    expect(descending(CERTIFICATIONS.map((c) => c.year))).toBe(true);
    expect(descending(RECOGNITION.map((c) => c.year))).toBe(true);
  });

  it('formats months and refuses anything malformed', () => {
    expect(formatYearMonth('2025-06')).toBe('June 2025');
    for (const bad of ['2025-13', '2025-00', '2025-6', '2025', '']) expect(() => formatYearMonth(bad)).toThrow();
  });

  it('publishes the title and employer the owner confirmed for the BNI role', () => {
    expect(EXPERIENCE.find((e) => e.id === 'bni')).toMatchObject({
      title: 'Low Code Developer',
      organization: 'PT Bank Negara Indonesia Tbk',
      via: 'via PT Suwadharma Duta Data',
      start: '2025-06',
      end: '2025-12',
    });
  });
});

describe('artworks', () => {
  it.each(ARTWORKS.map((art) => [art.id, art] as const))('%s has real files and a real description', (_id, art) => {
    expect(art.alt.length).toBeGreaterThan(60);
    expect(art.alt).not.toMatch(/^(image|picture|photo) of/i);
    expect(art.alt).not.toBe(art.title);
    expect(pixelSize(art.src)).toEqual({ width: art.width, height: art.height });
    expect(pixelSize(art.thumb.src)).toEqual({ width: art.thumb.width, height: art.thumb.height });
    expect(art.thumb.width / art.thumb.height).toBeCloseTo(art.width / art.height, 2);
    if (art.thumb.wide) expect(pixelSize(art.thumb.wide.src).width).toBe(art.thumb.wide.width);
  });

  it('shows no portrait of a public figure, on the page or in the published files', () => {
    expect(ARTWORKS.map((a) => a.id)).toEqual(['the-coast-of-tears', 'the-quiet-girl', 'hijab']);
    const originals = readdirSync(resolve('public/assets/images/portofolio')).filter((name) => name !== 'thumbs');
    expect(originals.sort()).toEqual(ARTWORKS.map((a) => a.src.split('/').pop()).sort());
  });

  it('describes each piece once and ships no orphan thumbnail', () => {
    expect(new Set(ARTWORKS.map((a) => a.alt)).size).toBe(ARTWORKS.length);
    const used = ARTWORKS.flatMap((a) => [a.thumb.src, a.thumb.wide?.src]).filter(Boolean);
    const onDisk = readdirSync(resolve('public/assets/images/portofolio/thumbs'));
    expect(onDisk.sort()).toEqual(used.map((src) => src!.split('/').pop()).sort());
  });
});

describe('privacy', () => {
  it('surfaces no phone number or street address', () => {
    const everything = JSON.stringify([
      IDENTITY, LINKS, CHAPTERS, CAPABILITIES, ENGAGEMENT, OFFENSE_INDEX, PROJECTS,
      EXPERIENCE, EDUCATION, CERTIFICATIONS, RECOGNITION, ARTWORKS, CREDITS,
    ]);
    expect(everything).not.toMatch(/\(\+?62\)|\+62|tel:/);
    expect(everything).not.toMatch(/\d{4}[-\s]\d{4}[-\s]\d{3}/);
    expect(everything).not.toMatch(/\bJl\.|\bJalan\b|Ki Uju|Kecamatan/);
  });
});
