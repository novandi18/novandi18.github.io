import { link } from './links';

export const IDENTITY = {
  name: 'Novandi Ramadhan',
  givenName: 'Novandi',
  familyName: 'Ramadhan',
  roles: ['Software Developer', 'Offensive Security Consultant'],
  headline: ['I build worlds.', 'I break systems.'],
  positioning:
    'I design and engineer digital products, then examine them with an adversarial mindset. My work connects software engineering, mobile development, and authorized offensive security.',
  universe: { title: 'Incursion', subtitle: 'The Arcane Universe' },
  copyrightYear: 2026,
} as const;

export const EMAIL = link('email', 'Email', 'mailto:novandiramadhan80@gmail.com', 'novandiramadhan80@gmail.com');
export const GITHUB = link('github', 'GitHub', 'https://github.com/novandi18', '@novandi18');
export const LINKEDIN = link(
  'linkedin',
  'LinkedIn',
  'https://linkedin.com/in/novandi-ramadhan/',
  'in/novandi-ramadhan',
);
export const INSTAGRAM = link('instagram', 'Instagram', 'https://instagram.com/novan_r18', '@novan_r18');
export const CV = link('cv', 'CV', '/assets/images/cv/cv.pdf');

export const PROFILES = [GITHUB, LINKEDIN, INSTAGRAM] as const;
