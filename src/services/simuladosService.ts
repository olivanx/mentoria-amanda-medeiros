import {
  collection,
  deleteDoc,
  deleteField,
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
  type EnemAreaKey,
  type SimuladoAreasMap,
  type SimuladoErrosBreakdown,
  type SimuladoNaturezasBreakdown,
  type SimuladoRegistro,
  type SimuladoSaveInput,
  type UserRole,
} from '../types';
import {
  clampAcertos,
  getFaixaForAcertos,
  normalizeSimuladoDoc,
  sortSimuladosDesc,
  sumErrosBreakdown,
} from '../utils/faixas';

function sanitizeString(value: string | undefined, maxLength: number): string {
  return (value ?? '').trim().slice(0, maxLength);
}

function makeSimuladoId(semanaRef: string): string {
  const cleanRef = semanaRef.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'sem';
  const rand = Math.random().toString(36).slice(2, 7);
  return `sim_${cleanRef}_${rand}`;
}

function toNonNegativeInt(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(SCHEMA_LIMITS.totalPorArea, Math.round(val)));
}

function sanitizeErros(erros: SimuladoErrosBreakdown): SimuladoErrosBreakdown {
  return {
    descuido: toNonNegativeInt(erros.descuido),
    conteudo: toNonNegativeInt(erros.conteudo),
    interpretacao: toNonNegativeInt(erros.interpretacao),
    emocional: toNonNegativeInt(erros.emocional),
  };
}

function sanitizeNaturezasSub(
  sub?: SimuladoNaturezasBreakdown,
): SimuladoNaturezasBreakdown | undefined {
  if (!sub) return undefined;
  const clean = {
    biologia: toNonNegativeInt(sub.biologia),
    quimica: toNonNegativeInt(sub.quimica),
    fisica: toNonNegativeInt(sub.fisica),
  };
  return clean.biologia + clean.quimica + clean.fisica > 0 ? clean : undefined;
}

const AREA_LABELS: Record<EnemAreaKey, string> = {
  matematica: 'Matemática',
  naturezas: 'Naturezas',
  humanas: 'Humanas',
  linguagens: 'Linguagens',
};

function buildValidatedAreasMap(
  inputAreas: SimuladoSaveInput['areas'],
  existingAreas: SimuladoAreasMap | undefined,
  actorRole: UserRole,
): SimuladoAreasMap {
  const result: SimuladoAreasMap = {};

  // Preserve existing untouched areas when saving a split/focused booklet update
  if (existingAreas) {
    (['matematica', 'naturezas', 'humanas', 'linguagens'] as EnemAreaKey[]).forEach((key) => {
      const prev = existingAreas[key];
      if (!prev) return;
      const safeAcertos = clampAcertos(prev.acertos);
      result[key] = {
        acertos: safeAcertos,
        faixa: getFaixaForAcertos(safeAcertos).id,
        ...(prev.erros ? { erros: sanitizeErros(prev.erros) } : {}),
        ...(key === 'naturezas' && prev.subareasNaturezas
          ? { subareasNaturezas: sanitizeNaturezasSub(prev.subareasNaturezas) }
          : {}),
        ...(prev.observacaoErros
          ? { observacaoErros: sanitizeString(prev.observacaoErros, SCHEMA_LIMITS.observacaoErrosMax) }
          : {}),
        ...(prev.feedback ? { feedback: sanitizeString(prev.feedback, SCHEMA_LIMITS.areaFeedbackMax) } : {}),
      };
    });
  }

  (['matematica', 'naturezas', 'humanas', 'linguagens'] as EnemAreaKey[]).forEach((key) => {
    const incoming = inputAreas[key];
    if (!incoming) return;
    const safeAcertos = clampAcertos(incoming.acertos);
    const faixa = getFaixaForAcertos(safeAcertos).id;
    const expectedErros = SCHEMA_LIMITS.totalPorArea - safeAcertos;
    const cleanErros = sanitizeErros(incoming.erros);
    const totalDistributed = sumErrosBreakdown(cleanErros);

    if (totalDistributed !== expectedErros) {
      throw new Error(
        `Em ${AREA_LABELS[key]}, distribua exatamente ${expectedErros} erro${expectedErros === 1 ? '' : 's'} (atualmente ${totalDistributed}).`,
      );
    }

    const cleanObs = sanitizeString(incoming.observacaoErros, SCHEMA_LIMITS.observacaoErrosMax);
    const cleanSub = key === 'naturezas' ? sanitizeNaturezasSub(incoming.subareasNaturezas) : undefined;

    // Students strictly preserve any existing mentor feedback; only mentora can author/edit feedback.
    let feedback: string | undefined;
    if (actorRole === 'mentora') {
      const clean = sanitizeString(incoming.feedback, SCHEMA_LIMITS.areaFeedbackMax);
      feedback = clean || undefined;
    } else {
      const prevFeedback = existingAreas?.[key]?.feedback;
      feedback = prevFeedback
        ? sanitizeString(prevFeedback, SCHEMA_LIMITS.areaFeedbackMax)
        : undefined;
    }

    result[key] = {
      acertos: safeAcertos,
      faixa,
      erros: cleanErros,
      ...(cleanSub ? { subareasNaturezas: cleanSub } : {}),
      ...(cleanObs ? { observacaoErros: cleanObs } : {}),
      ...(feedback ? { feedback } : {}),
    };
  });

  if (Object.keys(result).length === 0) {
    throw new Error('Preencha pelo menos uma área do ENEM (0 a 45) antes de salvar.');
  }

  return result;
}

/**
 * Real-time listener on `cronogramas/{alunoId}/simulados`.
 * Returns `unsubscribe` and never writes inside the snapshot callback.
 */
export function subscribeSimulados(
  alunoId: string,
  onData: (simulados: SimuladoRegistro[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const path = `cronogramas/${alunoId}/simulados`;
  const q = query(
    collection(db, 'cronogramas', alunoId, 'simulados'),
    where('alunoId', '==', alunoId),
    limit(120),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const parsed = snapshot.docs.map((docSnap) =>
        normalizeSimuladoDoc(docSnap.id, alunoId, docSnap.data() as Record<string, unknown>),
      );
      onData(sortSimuladosDesc(parsed));
    },
    (error) => {
      console.error('Firestore simulados snapshot error:', path, error);
      onError(error);
    },
  );
}

/**
 * Creates a new weekly simulado OR merges into an existing document (for split booklets or edits).
 */
export async function saveSimuladoSemanal(params: {
  alunoId: string;
  actorUid: string;
  actorRole: UserRole;
  input: SimuladoSaveInput;
  existingRecord?: SimuladoRegistro | null;
}): Promise<string> {
  const { alunoId, actorUid, actorRole, input, existingRecord } = params;

  const semanaRef = sanitizeString(input.semanaRef, SCHEMA_LIMITS.semanaRefMax);
  if (!semanaRef) {
    throw new Error('Informe a referência da semana do simulado.');
  }

  const tituloSemana = sanitizeString(input.tituloSemana, SCHEMA_LIMITS.tituloSemanaMax);
  const dataAplicacao =
    input.dataAplicacao && SCHEMA_LIMITS.datePattern.test(input.dataAplicacao)
      ? input.dataAplicacao
      : undefined;

  const safePhoto =
    typeof input.fotoGabaritoDataUrl === 'string' && input.fotoGabaritoDataUrl.trim()
      ? input.fotoGabaritoDataUrl.trim()
      : undefined;

  if (safePhoto && safePhoto.length > SCHEMA_LIMITS.maxPhotoDataUrlLength) {
    throw new Error('A foto do gabarito excede o tamanho máximo permitido.');
  }

  const areas = buildValidatedAreasMap(input.areas, existingRecord?.areas, actorRole);

  if (existingRecord && !existingRecord.isLegacy) {
    const path = `cronogramas/${alunoId}/simulados/${existingRecord.id}`;
    const updatePayload: Record<string, unknown> = {
      areas,
      updatedAt: serverTimestamp(),
    };

    if (tituloSemana || existingRecord.tituloSemana !== undefined) {
      updatePayload.tituloSemana = tituloSemana;
    }
    if (dataAplicacao) {
      updatePayload.dataAplicacao = dataAplicacao;
    }
    if (safePhoto) {
      updatePayload.fotoGabaritoDataUrl = safePhoto;
    } else if (input.fotoGabaritoDataUrl === '' && existingRecord.fotoGabaritoDataUrl !== undefined) {
      updatePayload.fotoGabaritoDataUrl = deleteField();
    }
    if (actorRole === 'mentora') {
      updatePayload.semanaRef = semanaRef;
      const cleanFeedbackGeral = sanitizeString(input.feedbackGeral, SCHEMA_LIMITS.feedbackGeralMax);
      if (cleanFeedbackGeral || existingRecord.feedbackGeral !== undefined) {
        updatePayload.feedbackGeral = cleanFeedbackGeral;
      }
    }

    try {
      await updateDoc(doc(db, 'cronogramas', alunoId, 'simulados', existingRecord.id), updatePayload);
      return existingRecord.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const simuladoId = makeSimuladoId(semanaRef);
  const path = `cronogramas/${alunoId}/simulados/${simuladoId}`;
  const createPayload: Record<string, unknown> = {
    alunoId,
    semanaRef,
    totalPorArea: SCHEMA_LIMITS.totalPorArea,
    areas,
    criadoPorUid: actorUid,
    criadoPorPapel: actorRole,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (tituloSemana) {
    createPayload.tituloSemana = tituloSemana;
  }
  if (dataAplicacao) {
    createPayload.dataAplicacao = dataAplicacao;
  }
  if (safePhoto) {
    createPayload.fotoGabaritoDataUrl = safePhoto;
  }
  if (actorRole === 'mentora') {
    const cleanFeedbackGeral = sanitizeString(input.feedbackGeral, SCHEMA_LIMITS.feedbackGeralMax);
    if (cleanFeedbackGeral) {
      createPayload.feedbackGeral = cleanFeedbackGeral;
    }
  }

  try {
    await setDoc(doc(db, 'cronogramas', alunoId, 'simulados', simuladoId), createPayload);
    return simuladoId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSimuladoSemanal(alunoId: string, simuladoId: string): Promise<void> {
  const path = `cronogramas/${alunoId}/simulados/${simuladoId}`;
  try {
    await deleteDoc(doc(db, 'cronogramas', alunoId, 'simulados', simuladoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
