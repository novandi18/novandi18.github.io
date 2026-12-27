import { CHAPTER_IDS, type ChapterId } from '../engine/contracts';

export interface Chapter {
  id: ChapterId;
  /** DOM id and public hash of the section, without `#`. */
  anchor: string;
  numeral: string;
  /** Poetic name. */
  title: string;
  /** Plain-language label. */
  label: string;
}

const REGISTRY: Record<ChapterId, Omit<Chapter, 'id'>> = {
  incursion: { anchor: 'home', numeral: 'I', title: 'The Incursion', label: 'Introduction' },
  architect: { anchor: 'architect', numeral: 'II', title: 'The Architect', label: 'Engineering' },
  disruptor: { anchor: 'disruptor', numeral: 'III', title: 'The Disruptor', label: 'Offensive security' },
  artifacts: { anchor: 'artifacts', numeral: 'IV', title: 'The Artifacts', label: 'Selected work' },
  chronicles: { anchor: 'chronicles', numeral: 'V', title: 'The Chronicles', label: 'Experience' },
  genesis: { anchor: 'genesis', numeral: 'VI', title: 'The Genesis', label: 'Vector art' },
  gateway: { anchor: 'gateway', numeral: 'VII', title: 'The Gateway', label: 'Contact' },
};

/** Narrative order. */
export const CHAPTERS: readonly Chapter[] = CHAPTER_IDS.map((id) => ({ id, ...REGISTRY[id] }));

export function chapterById(id: ChapterId): Chapter {
  return { id, ...REGISTRY[id] };
}

/** Hashes published by the previous site. Each one is also a real element inside its section. */
export const LEGACY_ANCHORS: Readonly<Record<string, ChapterId>> = {
  connect: 'gateway',
  portofolio: 'genesis',
  projects: 'artifacts',
  experience: 'chronicles',
  about: 'architect',
};

export function legacyAnchorsFor(id: ChapterId): string[] {
  return Object.keys(LEGACY_ANCHORS).filter((anchor) => LEGACY_ANCHORS[anchor] === id);
}

/** Resolves a current or legacy hash (with or without `#`) to its chapter. */
export function chapterForHash(hash: string): Chapter | undefined {
  const anchor = hash.replace(/^#/, '');
  const current = CHAPTERS.find((chapter) => chapter.anchor === anchor);
  if (current) return current;
  return Object.hasOwn(LEGACY_ANCHORS, anchor) ? chapterById(LEGACY_ANCHORS[anchor]!) : undefined;
}
