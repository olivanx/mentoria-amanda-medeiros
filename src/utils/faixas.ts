import {
  SCHEMA_LIMITS,
  type EnemAreaKey,
  type FaixaId,
  type SimuladoAreasMap,
  type SimuladoErrosBreakdown,
  type SimuladoNaturezasBreakdown,
  type SimuladoRegistro,
} from '../types';

export function createEmptyErrosBreakdown(): SimuladoErrosBreakdown {
  return { descuido: 0, conteudo: 0, interpretacao: 0, emocional: 0 };
}

export function createEmptyNaturezasBreakdown(): SimuladoNaturezasBreakdown {
  return { biologia: 0, quimica: 0, fisica: 0 };
}

export function sumErrosBreakdown(erros?: SimuladoErrosBreakdown | null): number {
  if (!erros) return 0;
  return (
    Math.max(0, Math.round(erros.descuido || 0)) +
    Math.max(0, Math.round(erros.conteudo || 0)) +
    Math.max(0, Math.round(erros.interpretacao || 0)) +
    Math.max(0, Math.round(erros.emocional || 0))
  );
}

export function sumNaturezasBreakdown(sub?: SimuladoNaturezasBreakdown | null): number {
  if (!sub) return 0;
  return (
    Math.max(0, Math.round(sub.biologia || 0)) +
    Math.max(0, Math.round(sub.quimica || 0)) +
    Math.max(0, Math.round(sub.fisica || 0))
  );
}

function parseErrosBreakdown(raw: unknown): SimuladoErrosBreakdown | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const toInt = (val: unknown) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.min(SCHEMA_LIMITS.totalPorArea, Math.round(n)) : 0;
  };
  return {
    descuido: toInt(obj.descuido),
    conteudo: toInt(obj.conteudo),
    interpretacao: toInt(obj.interpretacao),
    emocional: toInt(obj.emocional),
  };
}

function parseNaturezasBreakdown(raw: unknown): SimuladoNaturezasBreakdown | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const toInt = (val: unknown) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.min(SCHEMA_LIMITS.totalPorArea, Math.round(n)) : 0;
  };
  const parsed = {
    biologia: toInt(obj.biologia),
    quimica: toInt(obj.quimica),
    fisica: toInt(obj.fisica),
  };
  return parsed.biologia + parsed.quimica + parsed.fisica > 0 ? parsed : undefined;
}

export interface EnemAreaMeta {
  key: EnemAreaKey;
  label: string;
  shortLabel: string;
  subtitle: string;
  surfaceClass: string;
  accentTextClass: string;
  strokeHex: string;
  dotHex: string;
  softHex: string;
}

export const ENEM_AREAS: EnemAreaMeta[] = [
  {
    key: 'matematica',
    label: 'Matemática',
    shortLabel: 'MAT',
    subtitle: 'Matemática e suas Tecnologias',
    surfaceClass: 'bg-[#FFE4E1]/45',
    accentTextClass: 'text-[#8C4540]',
    strokeHex: '#D97872',
    dotHex: '#C9635D',
    softHex: '#FFE4E1',
  },
  {
    key: 'naturezas',
    label: 'Naturezas',
    shortLabel: 'NAT',
    subtitle: 'Ciências da Natureza',
    surfaceClass: 'bg-[#E8EFE8]/75',
    accentTextClass: 'text-[#3F513F]',
    strokeHex: '#5F8762',
    dotHex: '#4B6F4E',
    softHex: '#E8EFE8',
  },
  {
    key: 'humanas',
    label: 'Humanas',
    shortLabel: 'HUM',
    subtitle: 'Ciências Humanas',
    surfaceClass: 'bg-[#EFEDF4]',
    accentTextClass: 'text-[#4E4661]',
    strokeHex: '#7D6FA3',
    dotHex: '#66588C',
    softHex: '#EFEDF4',
  },
  {
    key: 'linguagens',
    label: 'Linguagens',
    shortLabel: 'LIN',
    subtitle: 'Linguagens e Códigos',
    surfaceClass: 'bg-[#F5EFE6]',
    accentTextClass: 'text-[#614D36]',
    strokeHex: '#B08A5E',
    dotHex: '#947047',
    softHex: '#F5EFE6',
  },
];

export const ENEM_AREA_MAP: Record<EnemAreaKey, EnemAreaMeta> = ENEM_AREAS.reduce(
  (acc, item) => ({ ...acc, [item.key]: item }),
  {} as Record<EnemAreaKey, EnemAreaMeta>,
);

export interface FaixaMeta {
  id: FaixaId;
  label: string;
  shortLabel: string;
  min: number;
  max: number;
  badgeClass: string;
  barClass: string;
  dotClass: string;
  description: string;
}

export const FAIXA_TIERS: FaixaMeta[] = [
  {
    id: 'iniciante',
    label: 'Iniciante / Em construção',
    shortLabel: 'Iniciante',
    min: 0,
    max: 19,
    badgeClass: 'bg-stone-100 text-stone-600 border-stone-200',
    barClass: 'bg-stone-400',
    dotClass: 'bg-stone-400',
    description: 'Construindo base e ritmo de prova',
  },
  {
    id: 'branca',
    label: 'Faixa Branca',
    shortLabel: 'Branca',
    min: 20,
    max: 24,
    badgeClass: 'bg-white text-[#292524] border-stone-300',
    barClass: 'bg-stone-300',
    dotClass: 'bg-white ring-1 ring-stone-400',
    description: 'Fundamentos ganhando clareza',
  },
  {
    id: 'verde',
    label: 'Faixa Verde',
    shortLabel: 'Verde',
    min: 25,
    max: 29,
    badgeClass: 'bg-[#E8EFE8] text-[#2F4A32] border-[#C6D8C6]',
    barClass: 'bg-[#6E9B72]',
    dotClass: 'bg-[#6E9B72]',
    description: 'Boa consistência nos assuntos-chave',
  },
  {
    id: 'azul',
    label: 'Faixa Azul',
    shortLabel: 'Azul',
    min: 30,
    max: 34,
    badgeClass: 'bg-[#E9F0F6] text-[#2E4A62] border-[#C7D9E8]',
    barClass: 'bg-[#6D94B5]',
    dotClass: 'bg-[#6D94B5]',
    description: 'Domínio sólido e boa gestão de tempo',
  },
  {
    id: 'marrom',
    label: 'Faixa Marrom',
    shortLabel: 'Marrom',
    min: 35,
    max: 39,
    badgeClass: 'bg-[#EFE8E1] text-[#5C402C] border-[#DAC9B9]',
    barClass: 'bg-[#8E6548]',
    dotClass: 'bg-[#8E6548]',
    description: 'Alto desempenho e foco em detalhes',
  },
  {
    id: 'preta',
    label: 'Faixa Preta',
    shortLabel: 'Preta',
    min: 40,
    max: 45,
    badgeClass: 'bg-[#292524] text-white border-[#292524]',
    barClass: 'bg-[#292524]',
    dotClass: 'bg-[#292524]',
    description: 'Excelência consistente na área',
  },
];

export const FAIXA_MAP: Record<FaixaId, FaixaMeta> = FAIXA_TIERS.reduce(
  (acc, tier) => ({ ...acc, [tier.id]: tier }),
  {} as Record<FaixaId, FaixaMeta>,
);

export function clampAcertos(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(SCHEMA_LIMITS.totalPorArea, Math.round(value)));
}

export function getFaixaForAcertos(acertos: number): FaixaMeta {
  const safe = clampAcertos(acertos);
  for (let i = FAIXA_TIERS.length - 1; i >= 0; i -= 1) {
    if (safe >= FAIXA_TIERS[i].min) {
      return FAIXA_TIERS[i];
    }
  }
  return FAIXA_TIERS[0];
}

export interface FaixaProgressInfo {
  current: FaixaMeta;
  next: FaixaMeta | null;
  progressPercent: number;
  pointsToNext: number;
}

export function getFaixaProgress(acertos: number): FaixaProgressInfo {
  const safe = clampAcertos(acertos);
  const currentIndex = FAIXA_TIERS.findIndex((tier) => safe >= tier.min && safe <= tier.max);
  const safeIdx = currentIndex === -1 ? 0 : currentIndex;
  const current = FAIXA_TIERS[safeIdx];
  const next = safeIdx < FAIXA_TIERS.length - 1 ? FAIXA_TIERS[safeIdx + 1] : null;

  if (!next) {
    return {
      current,
      next: null,
      progressPercent: 100,
      pointsToNext: 0,
    };
  }

  const span = Math.max(1, next.min - current.min);
  const progressPercent = Math.min(100, Math.max(4, Math.round(((safe - current.min) / span) * 100)));
  const pointsToNext = Math.max(0, next.min - safe);

  return {
    current,
    next,
    progressPercent,
    pointsToNext,
  };
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Generates an ISO week key like "2026-W51" from a YYYY-MM-DD string.
 */
export function getIsoWeekRef(dateStr: string): string {
  const match = SCHEMA_LIMITS.datePattern.test(dateStr);
  const base = match ? new Date(`${dateStr}T12:00:00`) : new Date();
  const tmp = new Date(Date.UTC(base.getFullYear(), base.getMonth(), base.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr || !SCHEMA_LIMITS.datePattern.test(dateStr)) return '';
  const [, month, day] = dateStr.split('-');
  return `${day}/${month}`;
}

export function formatSemanaLabel(record: Pick<SimuladoRegistro, 'semanaRef' | 'dataAplicacao'>): string {
  if (record.dataAplicacao && SCHEMA_LIMITS.datePattern.test(record.dataAplicacao)) {
    const [, month, day] = record.dataAplicacao.split('-');
    return `${day}/${month}`;
  }
  const isoWeekMatch = /^(\d{4})-W(\d{2})$/.exec(record.semanaRef);
  if (isoWeekMatch) {
    return `Sem ${Number(isoWeekMatch[2])}`;
  }
  return record.semanaRef;
}

export function getSimuladoSortKey(record: SimuladoRegistro): string {
  if (record.dataAplicacao && SCHEMA_LIMITS.datePattern.test(record.dataAplicacao)) {
    return `${record.dataAplicacao}_${record.semanaRef}_${record.id}`;
  }
  return `${record.semanaRef}_${record.id}`;
}

export function sortSimuladosAsc(list: SimuladoRegistro[]): SimuladoRegistro[] {
  return [...list].sort((a, b) => getSimuladoSortKey(a).localeCompare(getSimuladoSortKey(b)));
}

export function sortSimuladosDesc(list: SimuladoRegistro[]): SimuladoRegistro[] {
  return [...list].sort((a, b) => getSimuladoSortKey(b).localeCompare(getSimuladoSortKey(a)));
}

export interface AreaSummaryStats {
  area: EnemAreaMeta;
  latestValue: number | null;
  latestRecord: SimuladoRegistro | null;
  previousValue: number | null;
  delta: number | null;
  faixaProgress: FaixaProgressInfo | null;
  history: Array<{
    record: SimuladoRegistro;
    acertos: number;
    faixa: FaixaMeta;
    delta: number | null;
    label: string;
    feedback?: string;
  }>;
}

export function computeAreaSummary(
  simulados: SimuladoRegistro[],
  areaKey: EnemAreaKey,
): AreaSummaryStats {
  const asc = sortSimuladosAsc(simulados);
  const history: AreaSummaryStats['history'] = [];

  for (const record of asc) {
    const entry = record.areas[areaKey];
    if (!entry) continue;
    const prev = history.length > 0 ? history[history.length - 1].acertos : null;
    history.push({
      record,
      acertos: entry.acertos,
      faixa: getFaixaForAcertos(entry.acertos),
      delta: prev === null ? null : entry.acertos - prev,
      label: formatSemanaLabel(record),
      feedback: entry.feedback,
    });
  }

  const latest = history.length > 0 ? history[history.length - 1] : null;
  const previous = history.length > 1 ? history[history.length - 2] : null;

  return {
    area: ENEM_AREA_MAP[areaKey],
    latestValue: latest ? latest.acertos : null,
    latestRecord: latest ? latest.record : null,
    previousValue: previous ? previous.acertos : null,
    delta: latest && previous ? latest.acertos - previous.acertos : null,
    faixaProgress: latest ? getFaixaProgress(latest.acertos) : null,
    history,
  };
}

function mapLegacyAreaName(raw?: string): EnemAreaKey | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (clean.includes('mat')) return 'matematica';
  if (clean.includes('nat') || clean.includes('fis') || clean.includes('qui') || clean.includes('bio')) {
    return 'naturezas';
  }
  if (clean.includes('hum') || clean.includes('hist') || clean.includes('geo') || clean.includes('fil') || clean.includes('soc')) {
    return 'humanas';
  }
  if (clean.includes('lin') || clean.includes('port') || clean.includes('lit') || clean.includes('ing')) {
    return 'linguagens';
  }
  return null;
}

/**
 * Normalizes both the new per-area schema and any legacy simulado documents safely.
 */
export function normalizeSimuladoDoc(
  id: string,
  alunoIdFallback: string,
  raw: Record<string, unknown>,
): SimuladoRegistro {
  const alunoId = typeof raw.alunoId === 'string' && raw.alunoId ? raw.alunoId : alunoIdFallback;
  const rawAreas = raw.areas;
  const parsedAreas: SimuladoAreasMap = {};

  if (rawAreas && typeof rawAreas === 'object' && !Array.isArray(rawAreas)) {
    const obj = rawAreas as Record<string, unknown>;
    (['matematica', 'naturezas', 'humanas', 'linguagens'] as EnemAreaKey[]).forEach((key) => {
      const entry = obj[key];
      if (!entry || typeof entry !== 'object') return;
      const entryObj = entry as Record<string, unknown>;
      const rawAcertos = Number(entryObj.acertos);
      if (!Number.isFinite(rawAcertos)) return;
      const acertos = clampAcertos(rawAcertos);
      const faixa = getFaixaForAcertos(acertos).id;
      const feedback =
        typeof entryObj.feedback === 'string' && entryObj.feedback.trim()
          ? entryObj.feedback.trim()
          : undefined;
      const observacaoErros =
        typeof entryObj.observacaoErros === 'string' && entryObj.observacaoErros.trim()
          ? entryObj.observacaoErros.trim().slice(0, SCHEMA_LIMITS.observacaoErrosMax)
          : undefined;
      const erros = parseErrosBreakdown(entryObj.erros);
      const subareasNaturezas =
        key === 'naturezas' ? parseNaturezasBreakdown(entryObj.subareasNaturezas) : undefined;

      parsedAreas[key] = {
        acertos,
        faixa,
        ...(erros ? { erros } : {}),
        ...(subareasNaturezas ? { subareasNaturezas } : {}),
        ...(observacaoErros ? { observacaoErros } : {}),
        ...(feedback ? { feedback } : {}),
      };
    });
  }

  // Backward compatibility: legacy single-score or area-name records
  const hasNewAreas = Object.keys(parsedAreas).length > 0;
  let isLegacy = false;
  let legacyResumo: SimuladoRegistro['legacyResumo'];

  if (!hasNewAreas) {
    isLegacy = true;
    const legacyAcertos = Number(raw.acertos ?? raw.acertosTotal ?? raw.score ?? raw.nota);
    const legacyTotal = Number(raw.totalQuestoes ?? raw.total ?? raw.totalPorArea ?? 45);
    const legacyObs =
      typeof raw.observacao === 'string'
        ? raw.observacao
        : typeof raw.feedback === 'string'
          ? raw.feedback
          : undefined;

    if (Number.isFinite(legacyAcertos)) {
      const mappedArea = mapLegacyAreaName(typeof raw.area === 'string' ? raw.area : undefined);
      if (mappedArea && legacyTotal <= 45) {
        const acertos = clampAcertos(legacyAcertos);
        parsedAreas[mappedArea] = {
          acertos,
          faixa: getFaixaForAcertos(acertos).id,
          ...(legacyObs ? { feedback: legacyObs } : {}),
        };
      }
      legacyResumo = {
        acertos: Math.max(0, Math.round(legacyAcertos)),
        totalQuestoes: Number.isFinite(legacyTotal) && legacyTotal > 0 ? Math.round(legacyTotal) : 45,
        observacao: legacyObs,
      };
    }
  }

  const semanaRef =
    typeof raw.semanaRef === 'string' && raw.semanaRef.trim()
      ? raw.semanaRef.trim()
      : typeof raw.semana === 'string' && raw.semana.trim()
        ? raw.semana.trim()
        : typeof raw.data === 'string' && raw.data.trim()
          ? raw.data.trim()
          : id;

  const dataAplicacao =
    typeof raw.dataAplicacao === 'string' && SCHEMA_LIMITS.datePattern.test(raw.dataAplicacao)
      ? raw.dataAplicacao
      : typeof raw.data === 'string' && SCHEMA_LIMITS.datePattern.test(raw.data)
        ? raw.data
        : undefined;

  return {
    id,
    alunoId,
    semanaRef,
    tituloSemana: typeof raw.tituloSemana === 'string' ? raw.tituloSemana : undefined,
    dataAplicacao,
    totalPorArea:
      typeof raw.totalPorArea === 'number' && Number.isFinite(raw.totalPorArea)
        ? raw.totalPorArea
        : SCHEMA_LIMITS.totalPorArea,
    areas: parsedAreas,
    fotoGabaritoDataUrl:
      typeof raw.fotoGabaritoDataUrl === 'string' && raw.fotoGabaritoDataUrl.trim()
        ? raw.fotoGabaritoDataUrl
        : undefined,
    feedbackGeral: typeof raw.feedbackGeral === 'string' ? raw.feedbackGeral : undefined,
    criadoPorUid: typeof raw.criadoPorUid === 'string' ? raw.criadoPorUid : undefined,
    criadoPorPapel:
      raw.criadoPorPapel === 'mentora' || raw.criadoPorPapel === 'aluno'
        ? raw.criadoPorPapel
        : undefined,
    isLegacy,
    legacyResumo,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}
