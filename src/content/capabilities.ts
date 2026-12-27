import type { Capability } from './types';

export const CAPABILITIES: readonly Capability[] = [
  {
    id: 'software',
    title: 'Software',
    summary: 'Web applications, the APIs behind them, and enterprise low-code.',
    rows: [
      { label: 'Web', items: ['TypeScript', 'JavaScript', 'React', 'Next.js'] },
      {
        label: 'Services',
        items: ['Node.js', 'Express', 'NestJS', 'Laravel', 'CodeIgniter', 'Flask', 'REST', 'RabbitMQ', 'OAuth2', 'JWT'],
      },
      { label: 'Enterprise', items: ['Mendix', 'custom Java actions'] },
    ],
  },
  {
    id: 'mobile',
    title: 'Mobile',
    summary: 'Native Android, from interface to local data.',
    rows: [
      { label: 'Interface', items: ['Kotlin', 'Jetpack Compose', 'Material Design', 'XML views', 'CameraX'] },
      {
        label: 'Foundation',
        items: ['Coroutines and Flow', 'Room', 'DataStore', 'Retrofit', 'Dagger Hilt', 'Koin', 'Kotlin Multiplatform'],
      },
      { label: 'Testing', items: ['JUnit', 'Espresso', 'MockK'] },
    ],
  },
  {
    id: 'intelligence',
    title: 'Intelligence',
    summary: 'Language models put to work inside real tools, and machine learning methods.',
    rows: [
      { label: 'Applied', items: ['Gemini in Reflect and Apex', 'local multi-agent inference in Family Agent'] },
      {
        label: 'Learning',
        items: ['K-nearest neighbors', 'recurrent neural networks', 'content-based filtering'],
      },
    ],
  },
  {
    id: 'systems',
    title: 'Systems',
    summary: 'The structure, the data and the delivery underneath.',
    rows: [
      { label: 'Architecture', items: ['Clean Architecture', 'multi-module design', 'MVVM', 'MVC', 'UML', 'ERD'] },
      { label: 'Data', items: ['MySQL', 'Oracle', 'MongoDB', 'SQLite', 'Firebase'] },
      { label: 'Delivery', items: ['Docker', 'Google Cloud', 'Red Hat OpenShift', 'Jenkins', 'GitLab'] },
    ],
  },
];
