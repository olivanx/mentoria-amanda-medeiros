import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type {
  Mentorado,
  RedacaoRegistro,
  ScheduleTask,
  SimuladoRegistro,
} from '../types';
import {
  getIsoWeekRef,
  getTodayIsoDate,
  normalizeSimuladoDoc,
  sortSimuladosDesc,
} from '../utils/faixas';
import { sortBlocos } from './mentoriaService';

export interface StudentColor {
  id: string;
  label: string;
  strokeHex: string;
  dotHex: string;
  softBgHex: string;
  badgeClass: string;
}

/**
 * Deterministic Softly palette designed to stay calm, distinct, and readable
 * against the `#FDFCF8` paper background.
 */
export const STUDENT_PALETTE: StudentColor[] = [
  {
    id: 'coral',
    label: 'Coral',
    strokeHex: '#D97872',
    dotHex: '#C9635D',
    softBgHex: '#FFE4E1',
    badgeClass: 'bg-[#FFE4E1]/75 text-[#7C3E3B] border-[#F6C8C4]',
  },
  {
    id: 'salvia',
    label: 'Sálvia',
    strokeHex: '#5F8762',
    dotHex: '#4B6F4E',
    softBgHex: '#E8EFE8',
    badgeClass: 'bg-[#E8EFE8] text-[#2F4A32] border-[#C6D8C6]',
  },
  {
    id: 'lavanda',
    label: 'Lavanda',
    strokeHex: '#7D6FA3',
    dotHex: '#66588C',
    softBgHex: '#EFEDF4',
    badgeClass: 'bg-[#EFEDF4] text-[#4E4661] border-[#DDD7EA]',
  },
  {
    id: 'ocre',
    label: 'Ocre',
    strokeHex: '#B08A5E',
    dotHex: '#947047',
    softBgHex: '#F5EFE6',
    badgeClass: 'bg-[#F5EFE6] text-[#614D36] border-[#E3D5C1]',
  },
  {
    id: 'sereno',
    label: 'Azul Sereno',
    strokeHex: '#5E84A3',
    dotHex: '#486D8C',
    softBgHex: '#E9F0F6',
    badgeClass: 'bg-[#E9F0F6] text-[#2E4A62] border-[#C7D9E8]',
  },
  {
    id: 'ameixa',
    label: 'Ameixa',
    strokeHex: '#9A6B88',
    dotHex: '#825470',
    softBgHex: '#F3EAF0',
    badgeClass: 'bg-[#F3EAF0] text-[#5C3A4E] border-[#DFCBD8]',
  },
  {
    id: 'oliva',
    label: 'Oliva',
    strokeHex: '#7A8A58',
    dotHex: '#627042',
    softBgHex: '#EEF1E6',
    badgeClass: 'bg-[#EEF1E6] text-[#3F492B] border-[#D4DCC2]',
  },
  {
    id: 'terracota',
    label: 'Terracota',
    strokeHex: '#C47C5A',
    dotHex: '#A86444',
    softBgHex: '#F7EAE3',
    badgeClass: 'bg-[#F7EAE3] text-[#663E2C] border-[#E5CEC2]',
  },
];

export function getStudentColor(index: number): StudentColor {
  const safe = Math.abs(Math.floor(index)) % STUDENT_PALETTE.length;
  return STUDENT_PALETTE[safe];
}

export function buildStudentColorMap(mentorados: Mentorado[]): Record<string, StudentColor> {
  const map: Record<string, StudentColor> = {};
  mentorados.forEach((aluno, index) => {
    map[aluno.id] = getStudentColor(index);
  });
  return map;
}

export interface StudentAggregateSnapshot {
  aluno: Mentorado;
  color: StudentColor;
  blocos: ScheduleTask[];
  simulados: SimuladoRegistro[];
  redacoes: RedacaoRegistro[];
  totalBlocos: number;
  completedBlocos: number;
  aderenciaPercent: number;
  latestSimulado: SimuladoRegistro | null;
  latestRedacao: RedacaoRegistro | null;
  hasCurrentWeekSimulado: boolean;
  hasError: boolean;
}

function sortRedacoesDescLocal(list: RedacaoRegistro[]): RedacaoRegistro[] {
  return [...list].sort((a, b) => {
    const dateDiff = (b.dataAplicacao || '').localeCompare(a.dataAplicacao || '');
    if (dateDiff !== 0) return dateDiff;
    return b.id.localeCompare(a.id);
  });
}

async function fetchSingleStudentAggregate(
  aluno: Mentorado,
  color: StudentColor,
  currentWeekRef: string,
): Promise<StudentAggregateSnapshot> {
  const blocosQuery = query(
    collection(db, 'cronogramas', aluno.id, 'blocos'),
    where('alunoId', '==', aluno.id),
    limit(100),
  );
  const simuladosQuery = query(
    collection(db, 'cronogramas', aluno.id, 'simulados'),
    where('alunoId', '==', aluno.id),
    limit(60),
  );
  const redacoesQuery = query(
    collection(db, 'cronogramas', aluno.id, 'redacoes'),
    where('alunoId', '==', aluno.id),
    limit(60),
  );

  const [blocosRes, simuladosRes, redacoesRes] = await Promise.allSettled([
    getDocs(blocosQuery),
    getDocs(simuladosQuery),
    getDocs(redacoesQuery),
  ]);

  const blocos: ScheduleTask[] =
    blocosRes.status === 'fulfilled'
      ? sortBlocos(
          blocosRes.value.docs.map((snap) => ({
            id: snap.id,
            ...(snap.data() as Omit<ScheduleTask, 'id'>),
          })),
        )
      : [];

  const simulados: SimuladoRegistro[] =
    simuladosRes.status === 'fulfilled'
      ? sortSimuladosDesc(
          simuladosRes.value.docs.map((snap) =>
            normalizeSimuladoDoc(snap.id, aluno.id, snap.data() as Record<string, unknown>),
          ),
        )
      : [];

  const redacoes: RedacaoRegistro[] =
    redacoesRes.status === 'fulfilled'
      ? sortRedacoesDescLocal(
          redacoesRes.value.docs.map((snap) => ({
            id: snap.id,
            ...(snap.data() as Omit<RedacaoRegistro, 'id'>),
          })),
        )
      : [];

  const totalBlocos = blocos.length;
  const completedBlocos = blocos.filter((b) => b.completed).length;
  const aderenciaPercent =
    totalBlocos === 0 ? 0 : Math.round((completedBlocos / totalBlocos) * 100);

  const hasCurrentWeekSimulado = simulados.some((s) => {
    if (s.semanaRef === currentWeekRef) return true;
    if (s.dataAplicacao && getIsoWeekRef(s.dataAplicacao) === currentWeekRef) return true;
    return false;
  });

  const hasError =
    blocosRes.status === 'rejected' ||
    simuladosRes.status === 'rejected' ||
    redacoesRes.status === 'rejected';

  return {
    aluno,
    color,
    blocos,
    simulados,
    redacoes,
    totalBlocos,
    completedBlocos,
    aderenciaPercent,
    latestSimulado: simulados[0] ?? null,
    latestRedacao: redacoes[0] ?? null,
    hasCurrentWeekSimulado,
    hasError,
  };
}

/**
 * Bounded one-time aggregate fetch across all mentorados for the Mentora's
 * "Visão Geral" dashboard. Avoids opening 3N live `onSnapshot` listeners.
 */
export async function loadTurmaAggregate(
  mentorados: Mentorado[],
): Promise<StudentAggregateSnapshot[]> {
  if (mentorados.length === 0) return [];
  const currentWeekRef = getIsoWeekRef(getTodayIsoDate());
  return Promise.all(
    mentorados.map((aluno, index) =>
      fetchSingleStudentAggregate(aluno, getStudentColor(index), currentWeekRef),
    ),
  );
}
