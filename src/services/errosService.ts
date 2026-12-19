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
  deleteField,
  type Unsubscribe,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  SCHEMA_LIMITS,
  type ErroRegistro,
  type ErroSaveInput,
  type UserRole,
} from '../types';

function sanitizeString(value: string | undefined, maxLength: number): string {
  return (value ?? '').trim().slice(0, maxLength);
}

function makeErroId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `err_${Date.now().toString(36)}_${rand}`;
}

function sortErrosDesc(list: ErroRegistro[]): ErroRegistro[] {
  return [...list].sort((a, b) => {
    const dateDiff = b.dataAplicacao.localeCompare(a.dataAplicacao);
    if (dateDiff !== 0) return dateDiff;
    return b.id.localeCompare(a.id);
  });
}

export function subscribeErros(
  alunoId: string,
  onData: (erros: ErroRegistro[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const path = `cronogramas/${alunoId}/erros`;
  const q = query(
    collection(db, 'cronogramas', alunoId, 'erros'),
    where('alunoId', '==', alunoId),
    limit(200),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<ErroRegistro, 'id'>),
      }));
      onData(sortErrosDesc(items));
    },
    (error) => {
      console.error('Firestore erros snapshot error:', path, error);
      onError(error);
    },
  );
}

export async function saveErroRevisao(params: {
  alunoId: string;
  actorUid: string;
  actorRole: UserRole;
  input: ErroSaveInput;
  existingRecord?: ErroRegistro | null;
}): Promise<string> {
  const { alunoId, actorUid, actorRole, input, existingRecord } = params;

  const assunto = sanitizeString(input.assunto, SCHEMA_LIMITS.assuntoErroMax);
  const anotacao = sanitizeString(input.anotacao, SCHEMA_LIMITS.anotacaoErroMax);
  const semanaRef = sanitizeString(input.semanaRef, SCHEMA_LIMITS.semanaRefMax);

  if (!assunto) {
    throw new Error('Informe o assunto ou tópico da questão.');
  }
  if (!SCHEMA_LIMITS.datePattern.test(input.dataAplicacao)) {
    throw new Error('Informe uma data válida.');
  }
  if (input.area === 'naturezas' && !input.subareaNaturezas) {
    throw new Error('Selecione a subárea de Naturezas (Biologia, Química ou Física).');
  }

  const baseFields: Record<string, unknown> = {
    dataAplicacao: input.dataAplicacao,
    semanaRef: semanaRef || input.dataAplicacao,
    area: input.area,
    tipoErro: input.tipoErro,
    assunto,
    anotacao,
    revisado: Boolean(input.revisado),
    updatedAt: serverTimestamp(),
  };

  if (existingRecord) {
    const path = `cronogramas/${alunoId}/erros/${existingRecord.id}`;
    if (input.area === 'naturezas' && input.subareaNaturezas) {
      baseFields.subareaNaturezas = input.subareaNaturezas;
    } else if (existingRecord.subareaNaturezas) {
      baseFields.subareaNaturezas = deleteField();
    }

    if (actorRole === 'mentora') {
      const cleanFeedback = sanitizeString(input.feedbackMentora, SCHEMA_LIMITS.feedbackMentoraMax);
      if (cleanFeedback || existingRecord.feedbackMentora !== undefined) {
        baseFields.feedbackMentora = cleanFeedback;
      }
    }

    try {
      await updateDoc(doc(db, 'cronogramas', alunoId, 'erros', existingRecord.id), baseFields);
      return existingRecord.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const erroId = makeErroId();
  const path = `cronogramas/${alunoId}/erros/${erroId}`;
  const createPayload: Record<string, unknown> = {
    alunoId,
    ...baseFields,
    criadoPorUid: actorUid,
    criadoPorPapel: actorRole,
    createdAt: serverTimestamp(),
  };

  if (input.area === 'naturezas' && input.subareaNaturezas) {
    createPayload.subareaNaturezas = input.subareaNaturezas;
  }
  if (actorRole === 'mentora') {
    const cleanFeedback = sanitizeString(input.feedbackMentora, SCHEMA_LIMITS.feedbackMentoraMax);
    if (cleanFeedback) {
      createPayload.feedbackMentora = cleanFeedback;
    }
  }

  try {
    await setDoc(doc(db, 'cronogramas', alunoId, 'erros', erroId), createPayload);
    return erroId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleErroRevisado(
  alunoId: string,
  erroId: string,
  revisado: boolean,
): Promise<void> {
  const path = `cronogramas/${alunoId}/erros/${erroId}`;
  try {
    await updateDoc(doc(db, 'cronogramas', alunoId, 'erros', erroId), {
      revisado,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteErroRevisao(alunoId: string, erroId: string): Promise<void> {
  const path = `cronogramas/${alunoId}/erros/${erroId}`;
  try {
    await deleteDoc(doc(db, 'cronogramas', alunoId, 'erros', erroId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
