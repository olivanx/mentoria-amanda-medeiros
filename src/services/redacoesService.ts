import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  SCHEMA_LIMITS,
  type RedacaoRegistro,
  type RedacaoSaveInput,
  type UserRole,
} from '../types';

function sanitizeString(value: string | undefined, maxLength: number): string {
  return (value ?? '').trim().slice(0, maxLength);
}

function clampCompetencia(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(SCHEMA_LIMITS.competenciaMax, Math.round(value)));
}

function makeRedacaoId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `red_${Date.now().toString(36)}_${rand}`;
}

function sortRedacoesDesc(list: RedacaoRegistro[]): RedacaoRegistro[] {
  return [...list].sort((a, b) => {
    const dateDiff = b.dataAplicacao.localeCompare(a.dataAplicacao);
    if (dateDiff !== 0) return dateDiff;
    return b.id.localeCompare(a.id);
  });
}

export function subscribeRedacoes(
  alunoId: string,
  onData: (redacoes: RedacaoRegistro[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const path = `cronogramas/${alunoId}/redacoes`;
  const q = query(
    collection(db, 'cronogramas', alunoId, 'redacoes'),
    where('alunoId', '==', alunoId),
    limit(150),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<RedacaoRegistro, 'id'>),
      }));
      onData(sortRedacoesDesc(items));
    },
    (error) => {
      console.error('Firestore redacoes snapshot error:', path, error);
      onError(error);
    },
  );
}

export async function saveRedacaoSemanal(params: {
  alunoId: string;
  actorUid: string;
  actorRole: UserRole;
  input: RedacaoSaveInput;
  existingRecord?: RedacaoRegistro | null;
}): Promise<string> {
  const { alunoId, actorUid, actorRole, input, existingRecord } = params;

  const tema = sanitizeString(input.tema, SCHEMA_LIMITS.temaRedacaoMax);
  const semanaRef = sanitizeString(input.semanaRef, SCHEMA_LIMITS.semanaRefMax);

  if (!tema) {
    throw new Error('Informe o tema da redação.');
  }
  if (!SCHEMA_LIMITS.datePattern.test(input.dataAplicacao)) {
    throw new Error('Informe uma data válida.');
  }

  const c1 = clampCompetencia(input.c1);
  const c2 = clampCompetencia(input.c2);
  const c3 = clampCompetencia(input.c3);
  const c4 = clampCompetencia(input.c4);
  const c5 = clampCompetencia(input.c5);
  const notaTotal = c1 + c2 + c3 + c4 + c5;

  const baseFields: Record<string, unknown> = {
    tema,
    dataAplicacao: input.dataAplicacao,
    semanaRef: semanaRef || input.dataAplicacao,
    c1,
    c2,
    c3,
    c4,
    c5,
    notaTotal,
    updatedAt: serverTimestamp(),
  };

  if (existingRecord) {
    const path = `cronogramas/${alunoId}/redacoes/${existingRecord.id}`;
    if (actorRole === 'mentora') {
      const cleanFeedback = sanitizeString(input.feedbackMentora, SCHEMA_LIMITS.feedbackMentoraMax);
      if (cleanFeedback || existingRecord.feedbackMentora !== undefined) {
        baseFields.feedbackMentora = cleanFeedback;
      }
    }

    try {
      await updateDoc(doc(db, 'cronogramas', alunoId, 'redacoes', existingRecord.id), baseFields);
      return existingRecord.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const redacaoId = makeRedacaoId();
  const path = `cronogramas/${alunoId}/redacoes/${redacaoId}`;
  const createPayload: Record<string, unknown> = {
    alunoId,
    ...baseFields,
    criadoPorUid: actorUid,
    criadoPorPapel: actorRole,
    createdAt: serverTimestamp(),
  };

  if (actorRole === 'mentora') {
    const cleanFeedback = sanitizeString(input.feedbackMentora, SCHEMA_LIMITS.feedbackMentoraMax);
    if (cleanFeedback) {
      createPayload.feedbackMentora = cleanFeedback;
    }
  }

  try {
    await setDoc(doc(db, 'cronogramas', alunoId, 'redacoes', redacaoId), createPayload);
    return redacaoId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteRedacaoSemanal(alunoId: string, redacaoId: string): Promise<void> {
  const path = `cronogramas/${alunoId}/redacoes/${redacaoId}`;
  try {
    await deleteDoc(doc(db, 'cronogramas', alunoId, 'redacoes', redacaoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
