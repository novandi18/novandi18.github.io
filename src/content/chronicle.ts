import type { Credential, Education, Experience } from './types';

/**
 * Source: public CV. Most recent start date first. Title and employer of the BNI role were
 * confirmed by the owner on 2026-12-27 (docs/DECISIONS.md, ADR 025).
 */
export const EXPERIENCE: readonly Experience[] = [
  {
    id: 'defendit360',
    title: 'Offensive Consultant',
    organization: 'PT DefendIT360',
    start: '2026-02',
    highlights: [
      'Authorized vulnerability assessment and penetration testing across web applications, infrastructure, internal networks and exposed services.',
      'Reports that carry evidence, CVSS-based severity, business impact and remediation.',
      'Internal security platforms: Securi Report for pentest reporting, and Securi Leak for authorized credential-leak analysis.',
    ],
  },
  {
    id: 'dicoding',
    title: 'External Reviewer, Android Developer',
    organization: 'Dicoding Indonesia',
    start: '2025-11',
    highlights: [
      'Reviews student Android projects against technical requirements and rubric standards.',
      'Documents bugs and edge cases with reproduction steps and technical solutions.',
    ],
  },
  {
    id: 'bni',
    title: 'Low Code Developer',
    organization: 'PT Bank Negara Indonesia Tbk',
    via: 'via PT Suwadharma Duta Data',
    start: '2025-06',
    end: '2025-12',
    highlights: [
      'Built and maintained internal business applications supporting core banking operations, with Mendix low-code and custom Java actions.',
      'Worked with business analysts and stakeholders to turn requirements into usable software.',
    ],
  },
  {
    id: 'bangkit',
    title: 'Mobile Development',
    organization: 'Bangkit Academy, led by Google, Tokopedia, Gojek and Traveloka',
    start: '2023-02',
    end: '2023-07',
    highlights: [
      'Android apps for recipes, story sharing and football match days, and the Journey capstone.',
    ],
  },
  {
    id: 'juhdi-sakti',
    title: 'Junior Programmer',
    organization: 'PT Juhdi Sakti Engineering',
    start: '2019-06',
    end: '2019-08',
    highlights: ['An employee payroll system in Laravel, with salary calculation and report generation.'],
  },
];

export const EDUCATION: readonly Education[] = [
  {
    id: 'unsera',
    title: 'Informatics Engineering',
    organization: 'Universitas Serang Raya',
    startYear: 2020,
    endYear: 2024,
    note: 'GPA 3.83',
  },
  {
    id: 'smk',
    title: 'Software Engineering (RPL)',
    organization: 'SMK Informatika Kota Serang',
    startYear: 2017,
    endYear: 2020,
  },
];

/** Certifications exactly as listed in the public CV, most recent year first. */
export const CERTIFICATIONS: readonly Credential[] = [
  { id: 'caisr', title: 'Certified Artificial Intelligence Security & Risk (CAISR)', issuer: 'Red Team Leaders', year: 2026 },
  { id: 'cbtp', title: 'Certified Blue Team Practitioner (CBTP)', issuer: 'The SecOps Group', year: 2026 },
  { id: 'crtom', title: 'Certified Red Team Operations Management (CRTOM)', issuer: 'Red Team Leaders', year: 2025 },
  { id: 'cnsp', title: 'Certified Network Security Practitioner (CNSP)', issuer: 'The SecOps Group', year: 2025 },
  { id: 'google-cybersecurity', title: 'Google Cybersecurity Professional', issuer: 'Google on Coursera', year: 2025 },
  { id: 'ccep', title: 'Certified Cybersecurity Educator Professional (CCEP)', issuer: 'CourseStack', year: 2025 },
  { id: 'associate-android', title: 'Associate Android Developer', issuer: 'Google', year: 2025 },
  { id: 'play-listing', title: 'Google Play Store Listing', issuer: 'Google Play Academy', year: 2024 },
  { id: 'android-expert', title: 'Menjadi Android Developer Expert', issuer: 'Dicoding Indonesia', year: 2023 },
  { id: 'toefl', title: 'TOEFL Paper Based Test', issuer: 'English New Access', year: 2023 },
];

export const RECOGNITION: readonly Credential[] = [
  { id: 'web-design', title: 'Second place, Web Design Contest', issuer: 'Universitas Islam As-Syafi’iyah', year: 2020 },
  { id: 'code-in', title: 'Participant, Google Code-in', issuer: 'Google', year: 2019 },
];

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** `2025-06` to `June 2025`, without Date so server and client always agree. */
export function formatYearMonth(value: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  if (!match || !month) throw new Error(`Invalid year-month: ${value}`);
  return `${month} ${match[1]}`;
}
