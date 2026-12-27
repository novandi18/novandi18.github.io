import { link } from './links';
import type { CreditEntry } from './types';

/** Licenses read from the installed packages. */
export const CREDITS: readonly CreditEntry[] = [
  { id: 'three', name: 'Three.js', license: 'MIT', link: link('three', 'Three.js', 'https://threejs.org/') },
  { id: 'react', name: 'React', license: 'MIT', link: link('react', 'React', 'https://react.dev/') },
  {
    id: 'gsap',
    name: 'GSAP',
    license: 'no-charge license',
    link: link('gsap', 'GSAP', 'https://gsap.com/standard-license'),
  },
  {
    id: 'cinzel',
    name: 'Cinzel',
    license: 'OFL 1.1',
    link: link('cinzel', 'Cinzel', 'https://github.com/NDISCOVER/Cinzel'),
  },
  {
    id: 'space-grotesk',
    name: 'Space Grotesk',
    license: 'OFL 1.1',
    link: link('space-grotesk', 'Space Grotesk', 'https://github.com/floriankarsten/space-grotesk'),
  },
];
