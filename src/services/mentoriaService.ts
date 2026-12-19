import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  ADMIN_EMAIL,
  DAYS_OF_WEEK,
  SCHEMA_LIMITS,
  type DayKey,
  type Mentorado,
  type MentoradoInput,
  type ScheduleTask,
  type TaskInput,
  type UserRole,
  type Usuario,
} from '../types';
import { STARTER_WEEKLY_TASKS } from '../data/content';

const DAY_ORDER: Record<DayKey, number> = DAYS_OF_WEEK.reduce(
  (acc, day, idx) => ({ ...acc, [day.key]: idx }),
  {} as Record<DayKey, number>,
);

const PORTAL_PHOTO_CACHE_KEY = 'amanda_mentoria_mentor_photo_v1';

function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function isAdminEmail(email?: string | null, emailVerified?: boolean): boolean {
  if (!email || !emailVerified) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function sortBlocos(blocos: ScheduleTask[]): ScheduleTask[] {
  return [...blocos].sort((a, b) => {
    const dayDiff = (DAY_ORDER[a.day] ?? 9) - (DAY_ORDER[b.day] ?? 9);
    if (dayDiff !== 0) return dayDiff;
    return a.startTime.localeCompare(b.startTime);
  });
}

function normalizeTaskInput(input: TaskInput): TaskInput {
  const subject = sanitizeString(input.subject, SCHEMA_LIMITS.subjectMax);
  const title = sanitizeString(input.title, SCHEMA_LIMITS.titleMax);
  const description = sanitizeString(input.description, SCHEMA_LIMITS.descriptionMax);
  const startTime = SCHEMA_LIMITS.timePattern.test(input.startTime) ? input.startTime : '08:00';
  const endTime = SCHEMA_LIMITS.timePattern.test(input.endTime) ? input.endTime : '09:30';

  if (!subject || !title) {
    throw new Error('Preencha a matéria e o título do bloco antes de salvar.');
  }

  return {
    day: input.day,
    startTime,
    endTime,
    subject,
    title,
    description,
    category: input.category,
  };
}

/**
 * Ensures the authenticated user has a profile document inside `usuarios/{uid}`.
 * Role assignment is strictly verified against the bootstrapped admin email.
 */
export async function ensureUsuarioProfile(user: User): Promise<Usuario> {
  const path = `usuarios/${user.uid}`;
  const ref = doc(db, 'usuarios', user.uid);
  const expectedRole: UserRole = isAdminEmail(user.email, user.emailVerified) ? 'mentora' : 'aluno';

  try {
    const snapshot = await getDoc(ref);
    if (snapshot.exists()) {
      const existing = snapshot.data() as Usuario;
      if (expectedRole === 'mentora' && existing.papel !== 'mentora') {
        await updateDoc(ref, { papel: 'mentora', updatedAt: serverTimestamp() });
        return { ...existing, papel: 'mentora' };
      }
      return existing;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const nome = sanitizeString(
    user.displayName || user.email?.split('@')[0] || 'Mentorado',
    SCHEMA_LIMITS.displayNameMax,
  );
  const email = sanitizeString((user.email || '').toLowerCase(), SCHEMA_LIMITS.emailMax);

  const payload = {
    uid: user.uid,
    nome,
    email,
    papel: expectedRole,
    weeklyGoalLabel: 'Constância com calma',
    totalFocusMinutes: 0,
    totalFocusSessions: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    return {
      uid: user.uid,
      nome,
      email,
      papel: expectedRole,
      weeklyGoalLabel: payload.weeklyGoalLabel,
      totalFocusMinutes: 0,
      totalFocusSessions: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Looks up the student's linked `mentorados/{alunoId}` record by verified email.
 * Also binds `usuarioUid` on first login so rules can authorize via UID too.
 */
export async function resolveStudentMentorado(user: User): Promise<Mentorado | null> {
  const normalizedEmail = (user.email || '').trim().toLowerCase();
  if (!normalizedEmail) return null;

  const path = 'mentorados';
  try {
    const q = query(
      collection(db, 'mentorados'),
      where('email', '==', normalizedEmail),
      limit(1),
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) return null;

    const docSnap = snapshot.docs[0];
    const mentorado: Mentorado = {
      id: docSnap.id,
      ...(docSnap.data() as Omit<Mentorado, 'id'>),
    };

    if (!mentorado.usuarioUid) {
      try {
        await updateDoc(doc(db, 'mentorados', mentorado.id), {
          usuarioUid: user.uid,
          updatedAt: serverTimestamp(),
        });
        mentorado.usuarioUid = user.uid;
      } catch {
        // Non-fatal if already linked or read-only race
      }
    }

    return mentorado;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateUsuarioGoal(userId: string, weeklyGoalLabel: string): Promise<string> {
  const cleanGoal = sanitizeString(weeklyGoalLabel, SCHEMA_LIMITS.weeklyGoalLabelMax);
  const path = `usuarios/${userId}`;
  try {
    await updateDoc(doc(db, 'usuarios', userId), {
      weeklyGoalLabel: cleanGoal,
      updatedAt: serverTimestamp(),
    });
    return cleanGoal;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function logUsuarioFocusSession(userId: string, minutes: number): Promise<number> {
  const safeMinutes = Math.max(
    1,
    Math.min(SCHEMA_LIMITS.maxFocusLogMinutes, Math.round(minutes)),
  );
  const path = `usuarios/${userId}`;
  try {
    await updateDoc(doc(db, 'usuarios', userId), {
      totalFocusMinutes: increment(safeMinutes),
      totalFocusSessions: increment(1),
      updatedAt: serverTimestamp(),
    });
    return safeMinutes;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Admin (Mentora) student roster management (`mentorados`) ---

export async function listMentorados(): Promise<Mentorado[]> {
  const path = 'mentorados';
  try {
    const q = query(collection(db, 'mentorados'), limit(100));
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<Mentorado, 'id'>),
    }));
    return items.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMentorado(
  mentorUid: string,
  input: MentoradoInput,
  seedStarter = true,
): Promise<{ mentorado: Mentorado; blocos: ScheduleTask[] }> {
  const nome = sanitizeString(input.nome, SCHEMA_LIMITS.displayNameMax);
  const email = sanitizeString(input.email.toLowerCase(), SCHEMA_LIMITS.emailMax);
  const meta = sanitizeString(input.meta || '', SCHEMA_LIMITS.metaMax);
  const focoSemanal = sanitizeString(input.focoSemanal || '', SCHEMA_LIMITS.focoSemanalMax);

  if (!nome || !email.includes('@')) {
    throw new Error('Informe nome e e-mail válido do mentorado.');
  }

  const alunoId = makeId('alu');
  const path = `mentorados/${alunoId}`;

  const payload = {
    nome,
    email,
    meta,
    focoSemanal,
    status: input.status,
    hasSeededSchedule: seedStarter,
    criadoPor: mentorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'mentorados', alunoId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const mentorado: Mentorado = {
    id: alunoId,
    nome,
    email,
    meta,
    focoSemanal,
    status: input.status,
    hasSeededSchedule: seedStarter,
    criadoPor: mentorUid,
  };

  if (!seedStarter) {
    return { mentorado, blocos: [] };
  }

  const batch = writeBatch(db);
  const createdBlocos: ScheduleTask[] = [];
  STARTER_WEEKLY_TASKS.forEach((item, index) => {
    const blocoId = `seed_${index + 1}_${item.day}`;
    const ref = doc(db, 'cronogramas', alunoId, 'blocos', blocoId);
    batch.set(ref, {
      alunoId,
      day: item.day,
      startTime: item.startTime,
      endTime: item.endTime,
      subject: sanitizeString(item.subject, SCHEMA_LIMITS.subjectMax),
      title: sanitizeString(item.title, SCHEMA_LIMITS.titleMax),
      description: sanitizeString(item.description, SCHEMA_LIMITS.descriptionMax),
      category: item.category,
      completed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    createdBlocos.push({
      id: blocoId,
      alunoId,
      ...item,
      completed: false,
    });
  });

  try {
    await batch.commit();
    return { mentorado, blocos: sortBlocos(createdBlocos) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cronogramas/${alunoId}/blocos`);
  }
}

export async function updateMentorado(alunoId: string, input: MentoradoInput): Promise<MentoradoInput> {
  const clean: MentoradoInput = {
    nome: sanitizeString(input.nome, SCHEMA_LIMITS.displayNameMax),
    email: sanitizeString(input.email.toLowerCase(), SCHEMA_LIMITS.emailMax),
    meta: sanitizeString(input.meta || '', SCHEMA_LIMITS.metaMax),
    focoSemanal: sanitizeString(input.focoSemanal || '', SCHEMA_LIMITS.focoSemanalMax),
    status: input.status,
  };

  if (!clean.nome || !clean.email.includes('@')) {
    throw new Error('Informe nome e e-mail válido do mentorado.');
  }

  const path = `mentorados/${alunoId}`;
  try {
    await updateDoc(doc(db, 'mentorados', alunoId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMentorado(alunoId: string): Promise<void> {
  const path = `mentorados/${alunoId}`;
  try {
    await deleteDoc(doc(db, 'mentorados', alunoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Schedule blocks (`cronogramas/{alunoId}/blocos`) ---

export async function loadBlocos(alunoId: string): Promise<ScheduleTask[]> {
  const path = `cronogramas/${alunoId}/blocos`;
  try {
    const q = query(
      collection(db, 'cronogramas', alunoId, 'blocos'),
      where('alunoId', '==', alunoId),
      limit(100),
    );
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<ScheduleTask, 'id'>),
    }));
    return sortBlocos(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createBloco(alunoId: string, input: TaskInput): Promise<ScheduleTask> {
  const clean = normalizeTaskInput(input);
  const blocoId = makeId('blk');
  const path = `cronogramas/${alunoId}/blocos/${blocoId}`;

  const data = {
    alunoId,
    day: clean.day,
    startTime: clean.startTime,
    endTime: clean.endTime,
    subject: clean.subject,
    title: clean.title,
    description: clean.description,
    category: clean.category,
    completed: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'cronogramas', alunoId, 'blocos', blocoId), data);
    return {
      id: blocoId,
      alunoId,
      ...clean,
      completed: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBloco(
  alunoId: string,
  blocoId: string,
  input: TaskInput,
): Promise<TaskInput> {
  const clean = normalizeTaskInput(input);
  const path = `cronogramas/${alunoId}/blocos/${blocoId}`;
  try {
    await updateDoc(doc(db, 'cronogramas', alunoId, 'blocos', blocoId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleBlocoCompleted(
  alunoId: string,
  blocoId: string,
  completed: boolean,
): Promise<void> {
  const path = `cronogramas/${alunoId}/blocos/${blocoId}`;
  try {
    await updateDoc(doc(db, 'cronogramas', alunoId, 'blocos', blocoId), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBloco(alunoId: string, blocoId: string): Promise<void> {
  const path = `cronogramas/${alunoId}/blocos/${blocoId}`;
  try {
    await deleteDoc(doc(db, 'cronogramas', alunoId, 'blocos', blocoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterBlocos(alunoId: string): Promise<ScheduleTask[]> {
  const batch = writeBatch(db);
  const created: ScheduleTask[] = [];

  STARTER_WEEKLY_TASKS.forEach((item, index) => {
    const blocoId = `seed_${index + 1}_${item.day}`;
    const ref = doc(db, 'cronogramas', alunoId, 'blocos', blocoId);
    batch.set(ref, {
      alunoId,
      day: item.day,
      startTime: item.startTime,
      endTime: item.endTime,
      subject: sanitizeString(item.subject, SCHEMA_LIMITS.subjectMax),
      title: sanitizeString(item.title, SCHEMA_LIMITS.titleMax),
      description: sanitizeString(item.description, SCHEMA_LIMITS.descriptionMax),
      category: item.category,
      completed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    created.push({
      id: blocoId,
      alunoId,
      ...item,
      completed: false,
    });
  });

  batch.update(doc(db, 'mentorados', alunoId), {
    hasSeededSchedule: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return sortBlocos(created);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cronogramas/${alunoId}/blocos`);
  }
}

/**
 * Real-time subscription to `cronogramas/{alunoId}/blocos` (single source of truth).
 * Never writes inside the snapshot callback; always returns `unsubscribe`.
 */
export function subscribeBlocos(
  alunoId: string,
  onData: (blocos: ScheduleTask[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const path = `cronogramas/${alunoId}/blocos`;
  const q = query(
    collection(db, 'cronogramas', alunoId, 'blocos'),
    where('alunoId', '==', alunoId),
    limit(100),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<ScheduleTask, 'id'>),
      }));
      onData(sortBlocos(items));
    },
    (error) => {
      console.error('Firestore snapshot error:', path, error);
      onError(error);
    },
  );
}

/**
 * Duplicates a single block onto the same day/time (or specified target day).
 */
export async function duplicateBloco(
  alunoId: string,
  source: ScheduleTask,
  targetDay?: DayKey,
): Promise<ScheduleTask> {
  const clean = normalizeTaskInput({
    day: targetDay ?? source.day,
    startTime: source.startTime,
    endTime: source.endTime,
    subject: source.subject,
    title: source.title,
    description: source.description,
    category: source.category,
  });
  return createBloco(alunoId, clean);
}

/**
 * Copies all blocks from `sourceDay` onto `targetDay` in a single atomic batch.
 */
export async function copyDayBlocos(
  alunoId: string,
  targetDay: DayKey,
  sourceBlocos: ScheduleTask[],
): Promise<ScheduleTask[]> {
  if (sourceBlocos.length === 0) return [];
  const batch = writeBatch(db);
  const created: ScheduleTask[] = [];

  sourceBlocos.slice(0, 25).forEach((item) => {
    const blocoId = makeId('blk');
    const clean = normalizeTaskInput({
      day: targetDay,
      startTime: item.startTime,
      endTime: item.endTime,
      subject: item.subject,
      title: item.title,
      description: item.description,
      category: item.category,
    });
    const ref = doc(db, 'cronogramas', alunoId, 'blocos', blocoId);
    batch.set(ref, {
      alunoId,
      ...clean,
      completed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    created.push({
      id: blocoId,
      alunoId,
      ...clean,
      completed: false,
    });
  });

  try {
    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cronogramas/${alunoId}/blocos`);
  }
}

/**
 * Deletes all blocks from a given day in a single atomic batch.
 */
export async function clearDayBlocos(alunoId: string, dayBlocos: ScheduleTask[]): Promise<void> {
  if (dayBlocos.length === 0) return;
  const batch = writeBatch(db);
  dayBlocos.forEach((item) => {
    batch.delete(doc(db, 'cronogramas', alunoId, 'blocos', item.id));
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `cronogramas/${alunoId}/blocos`);
  }
}

export async function linkBlocoGoogleEvent(
  alunoId: string,
  blocoId: string,
  googleEventId: string,
  googleCalendarId: string,
): Promise<void> {
  const cleanEventId = sanitizeString(googleEventId, SCHEMA_LIMITS.googleIdMax);
  const cleanCalendarId = sanitizeString(googleCalendarId, SCHEMA_LIMITS.googleIdMax);
  const path = `cronogramas/${alunoId}/blocos/${blocoId}`;
  try {
    await updateDoc(doc(db, 'cronogramas', alunoId, 'blocos', blocoId), {
      googleEventId: cleanEventId,
      googleCalendarId: cleanCalendarId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function batchLinkBlocosGoogleEvents(
  alunoId: string,
  links: Array<{ blocoId: string; googleEventId: string; googleCalendarId: string }>,
): Promise<void> {
  if (links.length === 0) return;
  const chunkSize = 400;
  for (let i = 0; i < links.length; i += chunkSize) {
    const batch = writeBatch(db);
    links.slice(i, i + chunkSize).forEach((link) => {
      batch.update(doc(db, 'cronogramas', alunoId, 'blocos', link.blocoId), {
        googleEventId: sanitizeString(link.googleEventId, SCHEMA_LIMITS.googleIdMax),
        googleCalendarId: sanitizeString(link.googleCalendarId, SCHEMA_LIMITS.googleIdMax),
        updatedAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `cronogramas/${alunoId}/blocos`);
    }
  }
}

/**
 * Restores a previous block snapshot (used by Undo after edit/move/resize/delete/clear/copy).
 */
export async function restoreBloco(alunoId: string, bloco: ScheduleTask): Promise<void> {
  const clean = normalizeTaskInput({
    day: bloco.day,
    startTime: bloco.startTime,
    endTime: bloco.endTime,
    subject: bloco.subject,
    title: bloco.title,
    description: bloco.description,
    category: bloco.category,
  });
  const path = `cronogramas/${alunoId}/blocos/${bloco.id}`;
  const payload: Record<string, unknown> = {
    alunoId,
    ...clean,
    completed: Boolean(bloco.completed),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (bloco.googleEventId) {
    payload.googleEventId = sanitizeString(bloco.googleEventId, SCHEMA_LIMITS.googleIdMax);
  }
  if (bloco.googleCalendarId) {
    payload.googleCalendarId = sanitizeString(bloco.googleCalendarId, SCHEMA_LIMITS.googleIdMax);
  }
  try {
    await setDoc(doc(db, 'cronogramas', alunoId, 'blocos', bloco.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function restoreMultipleBlocos(
  alunoId: string,
  blocos: ScheduleTask[],
): Promise<void> {
  if (blocos.length === 0) return;
  const batch = writeBatch(db);
  blocos.slice(0, 30).forEach((bloco) => {
    const clean = normalizeTaskInput({
      day: bloco.day,
      startTime: bloco.startTime,
      endTime: bloco.endTime,
      subject: bloco.subject,
      title: bloco.title,
      description: bloco.description,
      category: bloco.category,
    });
    batch.set(doc(db, 'cronogramas', alunoId, 'blocos', bloco.id), {
      alunoId,
      ...clean,
      completed: Boolean(bloco.completed),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cronogramas/${alunoId}/blocos`);
  }
}

export async function deleteMultipleBlocos(alunoId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const batch = writeBatch(db);
  ids.slice(0, 30).forEach((id) => {
    batch.delete(doc(db, 'cronogramas', alunoId, 'blocos', id));
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `cronogramas/${alunoId}/blocos`);
  }
}

// --- Public mentor photo config (`configuracoes/portal`) ---

export function getCachedMentorPhoto(): string | null {
  try {
    return window.localStorage.getItem(PORTAL_PHOTO_CACHE_KEY);
  } catch {
    return null;
  }
}

export async function loadPortalMentorPhoto(): Promise<string | null> {
  try {
    const snapshot = await getDoc(doc(db, 'configuracoes', 'portal'));
    if (snapshot.exists()) {
      const dataUrl = snapshot.data().mentorPhotoDataUrl;
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        try {
          window.localStorage.setItem(PORTAL_PHOTO_CACHE_KEY, dataUrl);
        } catch {
          // Ignore storage quota errors
        }
        return dataUrl;
      }
    }
    return getCachedMentorPhoto();
  } catch {
    return getCachedMentorPhoto();
  }
}

export async function savePortalMentorPhoto(mentorUid: string, dataUrl: string): Promise<void> {
  if (dataUrl.length > SCHEMA_LIMITS.maxPhotoDataUrlLength) {
    throw new Error('A foto comprimida ultrapassa o limite permitido.');
  }

  try {
    window.localStorage.setItem(PORTAL_PHOTO_CACHE_KEY, dataUrl);
  } catch {
    // Ignore storage quota errors
  }

  const path = 'configuracoes/portal';
  try {
    await setDoc(doc(db, 'configuracoes', 'portal'), {
      mentorPhotoDataUrl: dataUrl,
      updatedBy: mentorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
