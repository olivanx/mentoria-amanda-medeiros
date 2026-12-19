import {
  SCHEMA_LIMITS,
  type NaturezasSubareaKey,
  type PeriodoPanorama,
  type TipoErroKey,
} from '../types';

export interface ChartPoint {
  x: number;
  y: number;
}

/**
 * Generates a silky-smooth monotone cubic Hermite spline (Fritsch–Carlson)
 * SVG path string with zero overshoot. Never produces jagged straight lines.
 */
export function buildMonotoneSplinePath(points: ChartPoint[]): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  if (n === 2) {
    const [p0, p1] = points;
    const midX = ((p0.x + p1.x) / 2).toFixed(2);
    return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} C ${midX} ${p0.y.toFixed(2)}, ${midX} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const dxi = points[i + 1].x - points[i].x;
    const dyi = points[i + 1].y - points[i].y;
    dx.push(dxi);
    dy.push(dyi);
    m.push(dxi === 0 ? 0 : dyi / dxi);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];

  for (let i = 1; i < n - 1; i += 1) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (m[i - 1] + m[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i += 1) {
    if (Math.abs(m[i]) < 1e-9) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    const alpha = tangents[i] / m[i];
    const beta = tangents[i + 1] / m[i];
    const sq = alpha * alpha + beta * beta;
    if (sq > 9) {
      const tau = 3 / Math.sqrt(sq);
      tangents[i] = tau * alpha * m[i];
      tangents[i + 1] = tau * beta * m[i];
    }
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const step = dx[i] / 3;
    const cp1x = points[i].x + step;
    const cp1y = points[i].y + tangents[i] * step;
    const cp2x = points[i + 1].x - step;
    const cp2y = points[i + 1].y - tangents[i + 1] * step;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${points[i + 1].x.toFixed(2)} ${points[i + 1].y.toFixed(2)}`;
  }

  return d;
}

/**
 * Closes a monotone spline curve down to `baselineY` for soft pastel gradient area fills.
 */
export function buildMonotoneAreaPath(points: ChartPoint[], baselineY: number): string {
  if (points.length < 2) return '';
  const line = buildMonotoneSplinePath(points);
  const last = points[points.length - 1];
  const first = points[0];
  return `${line} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
}

const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export function formatMonthShort(ym: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) return ym;
  const idx = Number(match[2]) - 1;
  return `${MONTH_SHORT_PT[idx] ?? match[2]}/${match[1].slice(2)}`;
}

/**
 * Computes a sortable bucket key & display label for Semanal | Mensal | Anual grouping.
 */
export function getPeriodBucket(
  dataAplicacao: string | undefined,
  semanaRef: string,
  periodo: PeriodoPanorama,
): { key: string; label: string } {
  const validDate = dataAplicacao && SCHEMA_LIMITS.datePattern.test(dataAplicacao);
  if (periodo === 'semanal') {
    const isoMatch = /^(\d{4})-W(\d{2})$/.exec(semanaRef);
    if (isoMatch) {
      return { key: `${isoMatch[1]}-W${isoMatch[2]}`, label: `Sem ${Number(isoMatch[2])}` };
    }
    if (validDate) {
      const [, m, d] = dataAplicacao.split('-');
      return { key: dataAplicacao, label: `${d}/${m}` };
    }
    return { key: semanaRef, label: semanaRef.slice(0, 10) };
  }

  if (periodo === 'mensal') {
    if (validDate) {
      const ym = dataAplicacao.slice(0, 7);
      return { key: ym, label: formatMonthShort(ym) };
    }
    const isoMatch = /^(\d{4})-W(\d{2})$/.exec(semanaRef);
    if (isoMatch) {
      const approxMonth = Math.min(12, Math.max(1, Math.ceil((Number(isoMatch[2]) * 7) / 30.4)));
      const ym = `${isoMatch[1]}-${String(approxMonth).padStart(2, '0')}`;
      return { key: ym, label: formatMonthShort(ym) };
    }
    return { key: semanaRef.slice(0, 7), label: semanaRef.slice(0, 7) };
  }

  // anual
  if (validDate) {
    const y = dataAplicacao.slice(0, 4);
    return { key: y, label: y };
  }
  const yearMatch = /^(\d{4})/.exec(semanaRef);
  const y = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  return { key: y, label: y };
}

export const PERIODO_OPTIONS: Array<{ id: PeriodoPanorama; label: string }> = [
  { id: 'semanal', label: 'Semanal' },
  { id: 'mensal', label: 'Mensal' },
  { id: 'anual', label: 'Anual' },
];

export const NATUREZAS_SUBAREAS: Array<{
  key: NaturezasSubareaKey;
  label: string;
  shortLabel: string;
  surfaceClass: string;
  textClass: string;
}> = [
  {
    key: 'biologia',
    label: 'Biologia',
    shortLabel: 'BIO',
    surfaceClass: 'bg-[#E8EFE8]',
    textClass: 'text-[#2F4A32]',
  },
  {
    key: 'quimica',
    label: 'Química',
    shortLabel: 'QUI',
    surfaceClass: 'bg-[#E9F0F6]',
    textClass: 'text-[#2E4A62]',
  },
  {
    key: 'fisica',
    label: 'Física',
    shortLabel: 'FIS',
    surfaceClass: 'bg-[#EFEDF4]',
    textClass: 'text-[#4E4661]',
  },
];

export const NATUREZAS_SUBAREA_MAP = NATUREZAS_SUBAREAS.reduce(
  (acc, item) => ({ ...acc, [item.key]: item }),
  {} as Record<NaturezasSubareaKey, (typeof NATUREZAS_SUBAREAS)[number]>,
);

export const TIPOS_ERRO: Array<{
  key: TipoErroKey;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  barClass: string;
  hex: string;
}> = [
  {
    key: 'desatencao',
    label: 'Desatenção',
    shortLabel: 'Desatenção',
    description: 'Pulo de linha, sinal trocado ou falta de leitura calma',
    badgeClass: 'bg-[#FFE4E1]/75 text-[#7C3E3B] border-[#F6C8C4]',
    barClass: 'bg-[#D97872]',
    hex: '#D97872',
  },
  {
    key: 'descuido',
    label: 'Descuido',
    shortLabel: 'Descuido',
    description: 'Erro de conta, distração ou gabarito marcado errado',
    badgeClass: 'bg-[#F5EFE6] text-[#614D36] border-[#E3D5C1]',
    barClass: 'bg-[#B08A5E]',
    hex: '#B08A5E',
  },
  {
    key: 'conteudo',
    label: 'Conteúdo',
    shortLabel: 'Conteúdo',
    description: 'Lacuna teórica — não saber ou esquecer a matéria',
    badgeClass: 'bg-[#EFEDF4] text-[#4E4661] border-[#DDD7EA]',
    barClass: 'bg-[#7D6FA3]',
    hex: '#7D6FA3',
  },
  {
    key: 'interpretacao',
    label: 'Interpretação / Gramática da questão',
    shortLabel: 'Interpretação',
    description: 'Não entender o comando, texto-base ou estrutura do enunciado',
    badgeClass: 'bg-[#E8EFE8] text-[#2F4A32] border-[#C6D8C6]',
    barClass: 'bg-[#5F8762]',
    hex: '#5F8762',
  },
];

export const TIPO_ERRO_MAP = TIPOS_ERRO.reduce(
  (acc, item) => ({ ...acc, [item.key]: item }),
  {} as Record<TipoErroKey, (typeof TIPOS_ERRO)[number]>,
);

export const COMPETENCIAS_ENEM = [
  { key: 'c1' as const, short: 'C1', label: 'Competência 1', hint: 'Norma culta da língua portuguesa' },
  { key: 'c2' as const, short: 'C2', label: 'Competência 2', hint: 'Compreensão do tema e repertório' },
  { key: 'c3' as const, short: 'C3', label: 'Competência 3', hint: 'Seleção e organização de argumentos' },
  { key: 'c4' as const, short: 'C4', label: 'Competência 4', hint: 'Coesão e conectivos textuais' },
  { key: 'c5' as const, short: 'C5', label: 'Competência 5', hint: 'Proposta de intervenção completa' },
];

export const SIMULADO_ERRO_CATEGORIAS: Array<{
  key: 'descuido' | 'conteudo' | 'interpretacao' | 'emocional';
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  barClass: string;
  hex: string;
  dotHex: string;
}> = [
  {
    key: 'descuido',
    label: 'Descuido / Desatenção',
    shortLabel: 'Descuido',
    description: 'Erro de conta, sinal trocado ou falta de atenção na leitura',
    badgeClass: 'bg-[#F5EFE6] text-[#614D36] border-[#E3D5C1]',
    barClass: 'bg-[#B08A5E]',
    hex: '#B08A5E',
    dotHex: '#947047',
  },
  {
    key: 'conteudo',
    label: 'Conteúdo',
    shortLabel: 'Conteúdo',
    description: 'Não saber ou esquecer a matéria necessária',
    badgeClass: 'bg-[#EFEDF4] text-[#4E4661] border-[#DDD7EA]',
    barClass: 'bg-[#7D6FA3]',
    hex: '#7D6FA3',
    dotHex: '#66588C',
  },
  {
    key: 'interpretacao',
    label: 'Interpretação',
    shortLabel: 'Interpretação',
    description: 'Não entender o comando, texto-base ou enunciado',
    badgeClass: 'bg-[#E8EFE8] text-[#2F4A32] border-[#C6D8C6]',
    barClass: 'bg-[#5F8762]',
    hex: '#5F8762',
    dotHex: '#4B6F4E',
  },
  {
    key: 'emocional',
    label: 'Emocional',
    shortLabel: 'Emocional',
    description: 'Ansiedade, nervosismo ou pressão na hora da prova',
    badgeClass: 'bg-[#FFE4E1]/75 text-[#7C3E3B] border-[#F6C8C4]',
    barClass: 'bg-[#D97872]',
    hex: '#D97872',
    dotHex: '#C9635D',
  },
];

export const SIMULADO_ERRO_CATEGORIA_MAP = SIMULADO_ERRO_CATEGORIAS.reduce(
  (acc, item) => ({ ...acc, [item.key]: item }),
  {} as Record<
    'descuido' | 'conteudo' | 'interpretacao' | 'emocional',
    (typeof SIMULADO_ERRO_CATEGORIAS)[number]
  >,
);
