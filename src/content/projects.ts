import { link } from './links';
import type { Project } from './types';

/**
 * Sources: the owner's public CV, the previous site, and each repository's README
 * (read 2026-12-26; Snap Share 2026-12-27, which the owner chose in place of Securi Report). `role` and `problem` are omitted where none of them states one.
 */
export const PROJECTS: readonly Project[] = [
  {
    id: 'snap-share',
    title: 'Snap Share',
    kind: 'Encrypted file sharing',
    summary: 'Sends files straight from one browser to another, end-to-end encrypted, with no upload and no sign-up.',
    purpose: 'Sharing files directly between devices, without storing them on a server.',
    solution: [
      'Files travel between browsers over WebRTC; a signaling server only helps the two devices find each other.',
      'Each session agrees on a fresh key with ECDH, and every 64 KB chunk is encrypted with AES-256-GCM.',
      'The sender approves each connection, and a SHA-256 check confirms the file arrived intact.',
      'Shared by a short Snap ID or a QR code. Both devices must be online, and files can be up to 2 GB.',
    ],
    technologies: ['Next.js', 'TypeScript', 'Tailwind CSS', 'WebRTC', 'PeerJS', 'Web Crypto API', 'Framer Motion'],
    visibility: 'public',
    access: 'Public repository.',
    link: link('snap-share-source', 'Snap Share on GitHub', 'https://github.com/novandi18/snap-share'),
  },
  {
    id: 'reflect',
    title: 'Reflect',
    kind: 'Android app',
    summary: 'A mood journal that helps people notice the patterns in how they feel.',
    purpose: 'Tracking daily moods, keeping a private journal, and understanding emotional triggers and trends.',
    solution: [
      'Moods logged with an intensity from 1 to 10 and the triggers behind them.',
      'Journal entries with tags and categories, behind a PIN or fingerprint.',
      'Calendar history, weekly and monthly summaries, and Gemini-powered insights.',
    ],
    technologies: [
      'Kotlin',
      'Jetpack Compose',
      'Material Design 3',
      'Hilt',
      'Room',
      'Firestore',
      'Firebase Auth',
      'WorkManager',
      'Paging 3',
      'Gemini',
    ],
    visibility: 'public',
    access: 'Public repository.',
    link: link('reflect-source', 'Reflect on GitHub', 'https://github.com/novandi18/reflect-android'),
  },
  {
    id: 'family-agent',
    title: 'Family Agent',
    kind: 'Local multi-agent system',
    summary: 'Five agents with distinct roles meet, debate, plan and research, with all inference kept local.',
    purpose:
      'Answering questions, running structured meetings, debating, planning and researching without inference leaving the machine.',
    solution: [
      'Five roles named after a family: Ayah decides, Ibu plans and critiques, Kakak engineers, Adik looks for alternatives, Nenek keeps memory.',
      'Structured modes for direct answers, two-round meetings, debate, planning and research.',
      'Agent activity streamed live to a web interface, with memory kept in SQLite and ChromaDB.',
    ],
    technologies: ['Python', 'Ollama', 'ChromaDB', 'SQLite', 'Server-Sent Events', 'React', 'Vite', 'Tailwind CSS'],
    visibility: 'public',
    access: 'Public repository.',
    link: link('family-agent-source', 'Family Agent on GitHub', 'https://github.com/novandi18/family-agent'),
  },
  {
    id: 'apex',
    title: 'Apex',
    kind: 'Android static analysis',
    summary: 'Takes an APK apart and returns a risk-scored security report.',
    purpose: 'Automating static security analysis of Android applications.',
    solution: [
      'Decompiles an APK into an isolated workspace and runs its analyzers in parallel.',
      'Audits the manifest, secrets, cryptography, network, permissions, WebViews, storage and native binaries.',
      'Reports as JSON, HTML or SARIF, with custom YAML rules, APK comparison and CI integration.',
      'Optional Gemini enrichment, off by default.',
    ],
    technologies: ['Python', 'JADX', 'apktool', 'baksmali', 'YAML rules', 'SARIF', 'GitHub Actions'],
    visibility: 'public',
    access: 'Public repository.',
    link: link('apex-source', 'Apex on GitHub', 'https://github.com/novandi18/apex'),
  },
  {
    id: 'journey',
    title: 'Journey',
    kind: 'Android app',
    summary: 'Job and Empowerment for Disability: job matching for people with disabilities in Indonesia.',
    problem: 'People with disabilities in Indonesia face obstacles in finding suitable job opportunities.',
    role: 'Bangkit Academy capstone project, mobile development path. Built from 15 May to 16 June 2023.',
    solution: [
      'Separate accounts for job seekers and job providers.',
      'Vacancies recommended with machine learning, based on the seeker’s disability.',
      'Applications sent from the app, with progress updates over WhatsApp.',
      'A Gemini-based career assistant.',
    ],
    technologies: [
      'Kotlin',
      'Jetpack Compose',
      'Hilt',
      'Retrofit',
      'Room',
      'Paging 3',
      'WorkManager',
      'Firebase Cloud Messaging',
    ],
    visibility: 'public',
    access: 'Public repository.',
    link: link('journey-source', 'Journey on GitHub', 'https://github.com/novandi18/journey'),
  },
];
