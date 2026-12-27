/** Offensive security practice. Source: public CV. All work described here is authorized. */

export interface EngagementStep {
  id: string;
  title: string;
  text: string;
}

export const ENGAGEMENT: readonly EngagementStep[] = [
  {
    id: 'authorize',
    title: 'Authorize',
    text: 'Testing happens only inside an authorized client engagement.',
  },
  {
    id: 'map',
    title: 'Map',
    text: 'Reconnaissance, enumeration and vulnerability scanning show what is actually exposed.',
  },
  {
    id: 'validate',
    title: 'Validate',
    text: 'Exploitation is validated to separate real risk from noise, then weighed with CVSS.',
  },
  {
    id: 'report',
    title: 'Report',
    text: 'An executive summary, technical findings with evidence, business impact and clear remediation.',
  },
];

export const OFFENSE_INDEX: readonly { id: string; title: string; items: readonly string[] }[] = [
  {
    id: 'domains',
    title: 'Domains',
    items: [
      'Web applications',
      'Infrastructure',
      'Internal networks',
      'Exposed services',
      'Security misconfigurations',
    ],
  },
  {
    id: 'tools',
    title: 'Tools',
    items: [
      'Burp Suite',
      'OWASP ZAP',
      'Nmap',
      'Nessus',
      'Nuclei',
      'Metasploit',
      'CrackMapExec',
      'sqlmap',
      'Hydra',
      'Nikto',
      'Feroxbuster',
      'Gobuster',
      'Dirsearch',
    ],
  },
  {
    id: 'frameworks',
    title: 'Frameworks',
    items: ['OWASP Top 10', 'OWASP Web Security Testing Guide', 'CVSS 4.0', 'NIST SP 800-115'],
  },
];

export const CONFIDENTIALITY = {
  statement: 'Engagements are confidential.',
  detail: 'Client names, findings and evidence are never published here.',
} as const;
