/** Canonical content models. Optional fields are omitted when no source supports them. */

export interface Link {
  id: string;
  label: string;
  /** Validated by `link()` in links.ts. */
  href: string;
  /** Human-readable handle or address shown next to the label. */
  detail?: string;
}

export interface Capability {
  id: string;
  title: string;
  summary: string;
  /** Rows of closely related skills; every entry appears in the public CV or a public README. */
  rows: readonly { label: string; items: readonly string[] }[];
}

export type Visibility = 'public' | 'restricted';

export interface Project {
  id: string;
  title: string;
  kind: string;
  summary: string;
  /** Only when a source states an actual problem. */
  problem?: string;
  /** What the software is for, when no explicit problem statement exists. */
  purpose?: string;
  /** Only when a source states the role. */
  role?: string;
  solution: readonly string[];
  technologies: readonly string[];
  visibility: Visibility;
  access: string;
  link?: Link;
}

export interface Experience {
  id: string;
  title: string;
  organization: string;
  /** Extra, verified context such as an intermediary employer. */
  via?: string;
  /** ISO year-month. */
  start: string;
  /** ISO year-month, omitted while the role is current. */
  end?: string;
  highlights: readonly string[];
}

export interface Education {
  id: string;
  title: string;
  organization: string;
  startYear: number;
  endYear: number;
  note?: string;
}

export interface Credential {
  id: string;
  title: string;
  issuer: string;
  year: number;
}

export interface ArtWork {
  id: string;
  title: string;
  alt: string;
  /** What is legible on the piece itself. */
  signature: string;
  src: string;
  width: number;
  height: number;
  thumb: { src: string; width: number; height: number; wide?: { src: string; width: number } };
}

export interface CreditEntry {
  id: string;
  name: string;
  license: string;
  link: Link;
}
