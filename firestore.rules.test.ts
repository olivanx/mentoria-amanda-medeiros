/**
 * Security rules test suite specification for the Dirty Dozen payloads.
 * Intended to be run against the Firebase Local Emulator Suite when
 * `@firebase/rules-unit-testing` is installed in a local CI environment.
 */
export interface RuleTestCase {
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: RuleTestCase[] = [
  {
    name: '01. Identity Spoofing on Profile Create',
    path: '/users/bob',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    payload: { uid: 'bob', displayName: 'Fake', email: 'bob@ex.com', hasSeededSchedule: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02. Shadow Field Injection on Profile Create',
    path: '/users/alice',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    payload: { uid: 'alice', displayName: 'Alice', email: 'a@ex.com', hasSeededSchedule: false, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03. Unverified Email Write Attempt',
    path: '/users/alice',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: false },
    payload: { uid: 'alice', displayName: 'Alice', email: 'a@ex.com', hasSeededSchedule: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04. PII Cross-Read on Another User Profile',
    path: '/users/bob',
    operation: 'get',
    auth: { uid: 'alice', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05. Blanket List Scraping on Users Collection',
    path: '/users',
    operation: 'list',
    auth: { uid: 'alice', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06. Orphaned Task Write Without Parent Profile',
    path: '/users/alice/tasks/task_1',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    payload: {
      ownerId: 'alice',
      day: 'seg',
      startTime: '08:00',
      endTime: '09:30',
      subject: 'Biologia',
      title: 'Citologia',
      description: 'Revisar organelas.',
      category: 'estudo',
      completed: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07. Owner ID Spoofing on Task Create',
    path: '/users/alice/tasks/task_2',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    payload: {
      ownerId: 'bob',
      day: 'seg',
      startTime: '08:00',
      endTime: '09:30',
      subject: 'Biologia',
      title: 'Citologia',
      description: 'Revisar organelas.',
      category: 'estudo',
      completed: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08. Document ID Poisoning',
    path: '/users/alice/tasks/' + 'a'.repeat(140),
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09. Value Poisoning on Toggle Update',
    path: '/users/alice/tasks/task_1',
    operation: 'update',
    auth: { uid: 'alice', emailVerified: true },
    payload: { completed: 'yes' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Invalid Day Enum',
    path: '/users/alice/tasks/task_3',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    payload: {
      ownerId: 'alice',
      day: 'feriado',
      startTime: '08:00',
      endTime: '09:30',
      subject: 'Redação',
      title: 'Treino',
      description: '',
      category: 'pratica',
      completed: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Client Timestamp Forgery',
    path: '/users/alice/tasks/task_1',
    operation: 'update',
    auth: { uid: 'alice', emailVerified: true },
    payload: { completed: true, updatedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Oversized Description Payload',
    path: '/users/alice/tasks/task_4',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    payload: {
      ownerId: 'alice',
      day: 'sab',
      startTime: '09:00',
      endTime: '10:30',
      subject: 'Simulado',
      title: 'Correção',
      description: 'x'.repeat(500),
      category: 'revisao',
      completed: false,
    },
    expected: 'PERMISSION_DENIED',
  },
];
