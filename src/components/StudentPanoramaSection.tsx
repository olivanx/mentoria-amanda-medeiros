import { useId, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Feather,
  Loader2,
  Minus,
  Timer,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  type PeriodoPanorama,
  type RedacaoRegistro,
  type SimuladoErroCategoriaKey,
  type SimuladoRegistro,
} from '../types';
import {
  ENEM_AREAS,
  computeAreaSummary,
  formatSemanaLabel,
  sortSimuladosAsc,
} from '../utils/faixas';
import {
  COMPETENCIAS_ENEM,
  NATUREZAS_SUBAREAS,
  SIMULADO_ERRO_CATEGORIAS,
  buildMonotoneAreaPath,
  buildMonotoneSplinePath,
  getPeriodBucket,
} from '../utils/charts';
import { formatStudyDuration } from './PomodoroTimer';
import { PanoramaEvolucaoCard } from './PanoramaEvolucaoCard';

export type StudentTopicKey =
  | 'panorama'
  | 'cronograma'
  | 'simulados'
  | 'redacao'
  | 'foco';

interface StudentPanoramaSectionProps {
  totalBlocos: number;
  completedBlocos: number;
  progressPercent: number;
  focusMinutes: number;
  focusSessions: number;
  simulados: SimuladoRegistro[];
  redacoes: RedacaoRegistro[];
  loadingSimulados: boolean;
  loadingRedacoes: boolean;
  onNavigateTopic: (topic: StudentTopicKey) => void;
}

const MINI_W = 420;
const MINI_H = 148;
const MINI_PAD_L = 34;
const MINI_PAD_R = 16;
const MINI_PAD_T = 14;
const MINI_PAD_B = 26;
const MINI_PLOT_W = MINI_W - MINI_PAD_L - MINI_PAD_R;
const MINI_PLOT_H = MINI_H - MINI_PAD_T - MINI_PAD_B;

function renderDeltaChip(delta: number | null) {
  if (delta === null) return null;
  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E8EFE8] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#2F4A32]">
        <TrendingUp className="h-3 w-3" />+{delta}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FFE4E1]/85 px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#7C3E3B]">
        <TrendingDown className="h-3 w-3" />
        {delta}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-stone-600">
      <Minus className="h-3 w-3" />0
    </span>
  );
}

export function StudentPanoramaSection({
  totalBlocos,
  completedBlocos,
  progressPercent,
  focusMinutes,
  focusSessions,
  simulados,
  redacoes,
  loadingSimulados,
  loadingRedacoes,
  onNavigateTopic,
}: StudentPanoramaSectionProps) {
  const miniGradId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [periodo, setPeriodo] = useState<PeriodoPanorama>('mensal');

  const pendingBlocos = Math.max(0, totalBlocos - completedBlocos);

  // Per-area summaries + mean score per exam
  const areaCards = useMemo(() => {
    return ENEM_AREAS.map((area) => {
      const summary = computeAreaSummary(simulados, area.key);
      const count = summary.history.length;
      const avg =
        count > 0
          ? Math.round(summary.history.reduce((acc, h) => acc + h.acertos, 0) / count)
          : null;
      return {
        ...summary,
        count,
        avg,
      };
    });
  }, [simulados]);

  const ascSimulados = useMemo(() => sortSimuladosAsc(simulados), [simulados]);

  // Curvilinear panorama of simulado scores (Semanal | Mensal | Anual)
  const simuladosPanorama = useMemo(() => {
    const buckets = new Map<
      string,
      {
        label: string;
        count: number;
        totalSum: number;
        areaSums: Partial<Record<(typeof ENEM_AREAS)[number]['key'], { sum: number; count: number }>>;
      }
    >();

    ascSimulados.forEach((rec) => {
      const present = ENEM_AREAS.filter((a) => Boolean(rec.areas[a.key]));
      if (present.length === 0) return;
      const { key, label } = getPeriodBucket(rec.dataAplicacao, rec.semanaRef, periodo);
      const bucket = buckets.get(key) ?? { label, count: 0, totalSum: 0, areaSums: {} };
      bucket.count += 1;
      bucket.totalSum += present.reduce((acc, a) => acc + (rec.areas[a.key]?.acertos ?? 0), 0);
      present.forEach((a) => {
        const entry = rec.areas[a.key];
        if (!entry) return;
        const curr = bucket.areaSums[a.key] ?? { sum: 0, count: 0 };
        curr.sum += entry.acertos;
        curr.count += 1;
        bucket.areaSums[a.key] = curr;
      });
      buckets.set(key, bucket);
    });

    const sorted = Array.from(buckets.entries()).sort(([a], [b]) => a.localeCompare(b));
    const periodWord =
      periodo === 'semanal'
        ? 'Nesta semana'
        : periodo === 'mensal'
          ? 'Neste mês'
          : 'Neste ano';
    const last = sorted[sorted.length - 1]?.[1];
    const prev = sorted.length > 1 ? sorted[sorted.length - 2][1] : null;
    const avgLast = last ? Math.round(last.totalSum / last.count) : null;
    const avgPrev = prev ? Math.round(prev.totalSum / prev.count) : null;
    const delta = avgLast !== null && avgPrev !== null ? avgLast - avgPrev : null;

    let summaryText = 'Registre seus simulados em Simulados & Revisões para acompanhar a evolução.';
    if (last) {
      summaryText = `${periodWord} (${last.label}): ${last.count} simulado${last.count === 1 ? '' : 's'} registrado${last.count === 1 ? '' : 's'}`;
      if (delta !== null) {
        summaryText +=
          delta > 0
            ? ` e avanço de +${delta} acertos na média total.`
            : delta < 0
              ? ` com variação de ${delta} acertos na média total.`
              : ' mantendo a média total estável.';
      } else {
        summaryText += ` com média de ${avgLast} acertos somados.`;
      }
    }

    const series = ENEM_AREAS.map((area) => ({
      id: area.key,
      label: area.shortLabel,
      strokeHex: area.strokeHex,
      dotHex: area.dotHex,
      points: sorted
        .map(([key, bucket]) => {
          const stat = bucket.areaSums[area.key];
          if (!stat) return null;
          return {
            key,
            label: bucket.label,
            value: Math.round(stat.sum / stat.count),
            detail: `${stat.count} prova${stat.count === 1 ? '' : 's'}`,
          };
        })
        .filter((p): p is NonNullable<typeof p> => p !== null),
    })).filter((s) => s.points.length > 0);

    return { series, summaryText };
  }, [ascSimulados, periodo]);

  // Compact essay analytics (latest + C1-C5 averages + mini spline)
  const redacaoStats = useMemo(() => {
    if (redacoes.length === 0) {
      return {
        latest: null,
        avgTotal: null,
        compAvgs: COMPETENCIAS_ENEM.map((c) => ({ ...c, avg: 0 })),
        splinePoints: [] as Array<{ x: number; y: number; label: string; value: number }>,
      };
    }

    const latest = redacoes[0];
    const avgTotal = Math.round(
      redacoes.reduce((acc, r) => acc + r.notaTotal, 0) / redacoes.length,
    );
    const compAvgs = COMPETENCIAS_ENEM.map((c) => ({
      ...c,
      avg: Math.round(redacoes.reduce((acc, r) => acc + r[c.key], 0) / redacoes.length),
    }));

    const asc = [...redacoes]
      .sort((a, b) => a.dataAplicacao.localeCompare(b.dataAplicacao))
      .slice(-8);
    const n = asc.length;
    const xFor = (idx: number) =>
      n <= 1 ? MINI_PAD_L + MINI_PLOT_W / 2 : MINI_PAD_L + (idx / (n - 1)) * MINI_PLOT_W;
    const yFor = (val: number) => {
      const clamped = Math.max(0, Math.min(1000, val));
      return MINI_PAD_T + MINI_PLOT_H - (clamped / 1000) * MINI_PLOT_H;
    };

    const splinePoints = asc.map((item, idx) => ({
      x: xFor(idx),
      y: yFor(item.notaTotal),
      label: formatSemanaLabel({
        semanaRef: item.semanaRef,
        dataAplicacao: item.dataAplicacao,
      }),
      value: item.notaTotal,
    }));

    return { latest, avgTotal, compAvgs, splinePoints };
  }, [redacoes]);

  // Dominant error motive across all simulados
  const erroStats = useMemo(() => {
    const totals: Record<SimuladoErroCategoriaKey, number> = {
      descuido: 0,
      conteudo: 0,
      interpretacao: 0,
      emocional: 0,
    };
    const natSub = { biologia: 0, quimica: 0, fisica: 0 };

    simulados.forEach((rec) => {
      ENEM_AREAS.forEach(({ key }) => {
        const entry = rec.areas[key];
        if (!entry) return;
        if (entry.erros) {
          totals.descuido += entry.erros.descuido;
          totals.conteudo += entry.erros.conteudo;
          totals.interpretacao += entry.erros.interpretacao;
          totals.emocional += entry.erros.emocional;
        }
        if (key === 'naturezas' && entry.subareasNaturezas) {
          natSub.biologia += entry.subareasNaturezas.biologia;
          natSub.quimica += entry.subareasNaturezas.quimica;
          natSub.fisica += entry.subareasNaturezas.fisica;
        }
      });
    });

    const total = totals.descuido + totals.conteudo + totals.interpretacao + totals.emocional;
    const natTotal = natSub.biologia + natSub.quimica + natSub.fisica;
    const breakdown = SIMULADO_ERRO_CATEGORIAS.map((cat) => ({
      ...cat,
      count: totals[cat.key],
      pct: total > 0 ? Math.round((totals[cat.key] / total) * 100) : 0,
    }));
    const top =
      total > 0 ? breakdown.reduce((best, cur) => (cur.count > best.count ? cur : best)) : null;

    return { total, breakdown, top, natSub, natTotal };
  }, [simulados]);

  return (
    <div className="mt-7 space-y-6">
      {/* Quick Weekly Summary KPI Cards */}
      <section
        aria-label="Resumo rápido da semana"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 sm:gap-5"
      >
        <button
          type="button"
          onClick={() => onNavigateTopic('cronograma')}
          className="rounded-[2rem] bg-white p-6 text-left shadow-soft transition-all duration-300 hover:-translate-y-0.5"
        >
          <p className="text-xs font-medium text-[#78716C]">Blocos concluídos</p>
          <p className="mt-2 text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
            {completedBlocos}
            <span className="ml-1 text-base text-stone-400">/{totalBlocos}</span>
          </p>
          <p className="mt-1 text-xs text-[#78716C]">
            {pendingBlocos} pendente{pendingBlocos === 1 ? '' : 's'} na semana
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTopic('cronograma')}
          className="rounded-[2rem] bg-[#EFEDF4] p-6 text-left shadow-soft transition-all duration-300 hover:-translate-y-0.5"
        >
          <div className="flex items-baseline justify-between">
            <p className="text-xs font-medium text-[#574E6B]">Progresso</p>
            <span className="text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
              {progressPercent}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/80"
          >
            <div
              className="h-full rounded-full bg-[#FFB7B2] transition-all duration-500 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[#574E6B]">ritmo do cronograma semanal</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTopic('foco')}
          className="rounded-[2rem] bg-[#FFE4E1]/55 p-6 text-left shadow-soft transition-all duration-300 hover:-translate-y-0.5"
        >
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7C3E3B]">
            <Timer className="h-3.5 w-3.5" />
            Tempo focado
          </p>
          <p className="mt-2 text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
            {formatStudyDuration(focusMinutes)}
          </p>
          <p className="mt-1 text-xs text-[#7C3E3B]">
            {focusSessions} ciclo{focusSessions === 1 ? '' : 's'} no Modo Foco
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTopic('redacao')}
          className="rounded-[2rem] bg-[#E8EFE8] p-6 text-left shadow-soft transition-all duration-300 hover:-translate-y-0.5"
        >
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3F513F]">
            <Feather className="h-3.5 w-3.5" />
            Última redação
          </p>
          <p className="mt-2 text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
            {loadingRedacoes ? (
              <Loader2 className="h-6 w-6 animate-spin text-[#5F8762]" />
            ) : redacaoStats.latest ? (
              <>
                {redacaoStats.latest.notaTotal}
                <span className="ml-1 text-base text-[#5F8762]">/1000</span>
              </>
            ) : (
              '—'
            )}
          </p>
          <p className="mt-1 truncate text-xs text-[#3F513F]">
            {redacaoStats.latest
              ? redacaoStats.latest.tema
              : 'Envie sua primeira redação'}
          </p>
        </button>
      </section>

      {/* 4 Independent ENEM Areas (Faixa + Mean + Latest + Progress) */}
      <section aria-label="Valências do ENEM" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
              <Award className="h-3.5 w-3.5 text-[#D97872]" />
              Desempenho por área do ENEM
            </p>
            <h2 className="mt-1 text-xl font-normal tracking-tight text-[#292524] sm:text-2xl">
              Suas <span className="font-hand text-[1.28em] text-[#D97872]">faixas</span> atuais
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTopic('simulados')}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-medium text-[#292524] shadow-soft transition-colors hover:bg-stone-50"
          >
            Ir para Simulados & Revisões
            <ArrowRight className="h-3.5 w-3.5 text-[#78716C]" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {areaCards.map(({ area, latestValue, delta, faixaProgress, count, avg }) => (
            <article
              key={area.key}
              className="flex flex-col justify-between rounded-[2rem] bg-white p-5 shadow-soft transition-all duration-300 hover:-translate-y-0.5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-semibold ${area.surfaceClass} ${area.accentTextClass}`}
                    >
                      {area.shortLabel}
                    </span>
                    <div>
                      <h3 className="text-sm font-medium text-[#292524]">{area.label}</h3>
                      <p className="text-[11px] text-[#78716C]">
                        {avg !== null
                          ? `em média ${avg} acerto${avg === 1 ? '' : 's'}/prova`
                          : 'aguardando 1º simulado'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4">
                  {loadingSimulados ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[#FFB7B2]" />
                  ) : faixaProgress ? (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${faixaProgress.current.badgeClass}`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${faixaProgress.current.dotClass}`}
                      />
                      {faixaProgress.current.label}
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-500">
                      Sem faixa ainda
                    </span>
                  )}
                </div>

                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <p className="text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
                    {latestValue !== null ? latestValue : '—'}
                    <span className="ml-1 text-sm text-stone-400">/45</span>
                  </p>
                  {renderDeltaChip(delta)}
                </div>

                {faixaProgress ? (
                  <div className="mt-3.5">
                    <div
                      role="progressbar"
                      aria-valuenow={faixaProgress.progressPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2 w-full overflow-hidden rounded-full bg-stone-100"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${faixaProgress.current.barClass}`}
                        style={{ width: `${faixaProgress.progressPercent}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs leading-snug text-[#78716C]">
                      {faixaProgress.next ? (
                        <>
                          Faltam{' '}
                          <span className="font-medium tabular-nums text-[#292524]">
                            {faixaProgress.pointsToNext}{' '}
                            {faixaProgress.pointsToNext === 1 ? 'acerto' : 'acertos'}
                          </span>{' '}
                          para {faixaProgress.next.label}
                        </>
                      ) : (
                        <span className="font-medium text-[#292524]">
                          Faixa Preta conquistada (40–45)
                        </span>
                      )}
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 text-xs leading-relaxed text-[#78716C]">
                    Registre seu caderno de {area.label} para acompanhar a evolução.
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3">
                <span className="text-[11px] tabular-nums text-stone-400">
                  {count} prova{count === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTopic('simulados')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#292524] transition-colors hover:text-[#D97872]"
                >
                  Detalhes
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Curvilinear Evolution of Simulado Scores (Semanal | Mensal | Anual) */}
      <PanoramaEvolucaoCard
        title="Evolução dos acertos nos simulados"
        subtitle="Curvas suaves das 4 áreas do ENEM agrupadas por período"
        periodo={periodo}
        onChangePeriodo={setPeriodo}
        summaryText={simuladosPanorama.summaryText}
        series={simuladosPanorama.series}
        yMax={45}
        yTicks={[0, 15, 20, 25, 30, 35, 40, 45]}
        valueSuffix="/45"
        emptyMessage="Lance seu primeiro simulado em Simulados & Revisões para ver a curva de evolução."
      />

      {/* Compact Row: Redação Evolution + Principal Motivo de Erro */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Compact Redação Evolution Card */}
        <article className="flex flex-col justify-between rounded-[2.25rem] bg-white p-6 shadow-soft">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
                  <Feather className="h-3.5 w-3.5 text-[#7D6FA3]" />
                  Evolução da Redação
                </p>
                <div className="mt-1.5 flex items-baseline gap-3">
                  <p className="text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
                    {redacaoStats.latest ? redacaoStats.latest.notaTotal : '—'}
                    <span className="ml-1 text-sm text-stone-400">/1000</span>
                  </p>
                  {redacaoStats.avgTotal !== null && (
                    <span className="rounded-full bg-[#EFEDF4] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[#4E4661]">
                      média {redacaoStats.avgTotal}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigateTopic('redacao')}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#FDFCF8] px-3.5 text-xs font-medium text-[#292524] ring-1 ring-stone-200/80 transition-colors hover:bg-stone-100"
              >
                Abrir
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            {redacaoStats.splinePoints.length === 0 ? (
              <div className="mt-5 rounded-3xl bg-[#FDFCF8] px-4 py-8 text-center">
                <p className="font-hand text-2xl text-stone-400">próxima nota mil</p>
                <p className="mt-1 text-xs text-[#78716C]">
                  Registre suas redações para acompanhar a curva e as competências C1–C5.
                </p>
              </div>
            ) : (
              <div className="mt-4 rounded-3xl bg-[#FDFCF8] p-3">
                <svg
                  viewBox={`0 0 ${MINI_W} ${MINI_H}`}
                  className="h-auto w-full"
                  role="img"
                  aria-label="Curva de evolução das notas de redação"
                >
                  <defs>
                    <linearGradient id={`pan-red-${miniGradId}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7D6FA3" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#7D6FA3" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[0, 500, 1000].map((tick) => {
                    const y = MINI_PAD_T + MINI_PLOT_H - (tick / 1000) * MINI_PLOT_H;
                    return (
                      <g key={tick}>
                        <line
                          x1={MINI_PAD_L}
                          x2={MINI_W - MINI_PAD_R}
                          y1={y}
                          y2={y}
                          stroke={tick === 0 ? '#D6D3D1' : '#E7E5E4'}
                          strokeDasharray={tick === 0 ? undefined : '4 4'}
                          strokeWidth="1"
                        />
                        <text
                          x={MINI_PAD_L - 6}
                          y={y + 3.5}
                          textAnchor="end"
                          fontSize="9.5"
                          fill="#78716C"
                        >
                          {tick}
                        </text>
                      </g>
                    );
                  })}
                  {redacaoStats.splinePoints.length > 1 && (
                    <>
                      <path
                        d={buildMonotoneAreaPath(
                          redacaoStats.splinePoints,
                          MINI_PAD_T + MINI_PLOT_H,
                        )}
                        fill={`url(#pan-red-${miniGradId})`}
                      />
                      <path
                        d={buildMonotoneSplinePath(redacaoStats.splinePoints)}
                        fill="none"
                        stroke="#7D6FA3"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </>
                  )}
                  {redacaoStats.splinePoints.map((pt, idx) => (
                    <g key={idx}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="4"
                        fill="#66588C"
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <text
                        x={pt.x}
                        y={MINI_H - 8}
                        textAnchor="middle"
                        fontSize="9"
                        fill="#78716C"
                      >
                        {pt.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            )}
          </div>

          {/* Mini C1–C5 competencies summary */}
          <div className="mt-4 grid grid-cols-5 gap-2">
            {redacaoStats.compAvgs.map((c) => {
              const pct = redacoes.length === 0 ? 0 : Math.min(100, Math.round((c.avg / 200) * 100));
              return (
                <div key={c.key} className="rounded-2xl bg-[#FDFCF8] p-2.5 text-center ring-1 ring-stone-200/60">
                  <p className="text-[10px] font-medium text-[#78716C]">{c.short}</p>
                  <p className="mt-0.5 text-sm font-medium tabular-nums text-[#292524]">
                    {redacoes.length === 0 ? '—' : c.avg}
                  </p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-[#7D6FA3] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        {/* Compact Error Motive Summary Card */}
        <article className="flex flex-col justify-between rounded-[2.25rem] bg-white p-6 shadow-soft">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
                  <AlertCircle className="h-3.5 w-3.5 text-[#D97872]" />
                  Principal motivo de erro
                </p>
                <h3 className="mt-1.5 text-2xl font-normal tracking-tight text-[#292524]">
                  {erroStats.top ? (
                    erroStats.top.label
                  ) : (
                    <span className="text-[#78716C]">Aguardando dados</span>
                  )}
                </h3>
                <p className="mt-1 text-xs text-[#78716C]">
                  {erroStats.top
                    ? `${erroStats.top.count} de ${erroStats.total} erro${erroStats.total === 1 ? '' : 's'} distribuído${erroStats.total === 1 ? '' : 's'} (${erroStats.top.pct}%)`
                    : 'Distribua os erros ao lançar um simulado para enxergar seu padrão.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigateTopic('simulados')}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#FDFCF8] px-3.5 text-xs font-medium text-[#292524] ring-1 ring-stone-200/80 transition-colors hover:bg-stone-100"
              >
                Ver detalhes
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            {erroStats.total > 0 ? (
              <>
                <div className="mt-5 flex h-3.5 w-full overflow-hidden rounded-full bg-stone-100">
                  {erroStats.breakdown.map((item) =>
                    item.pct > 0 ? (
                      <div
                        key={item.key}
                        title={`${item.label}: ${item.count} (${item.pct}%)`}
                        className="h-full transition-all duration-500"
                        style={{ width: `${item.pct}%`, backgroundColor: item.hex }}
                      />
                    ) : null,
                  )}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  {erroStats.breakdown.map((item) => (
                    <div
                      key={item.key}
                      className={`rounded-2xl p-3 ring-1 ${
                        erroStats.top?.key === item.key
                          ? 'bg-[#FDFCF8] ring-[#FFB7B2]'
                          : 'bg-[#FDFCF8] ring-stone-200/60'
                      }`}
                    >
                      <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#78716C]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: item.hex }}
                        />
                        <span className="truncate">{item.label}</span>
                      </p>
                      <p className="mt-1 flex items-baseline justify-between gap-2">
                        <span className="text-2xl font-normal tabular-nums text-[#292524]">
                          {item.count}
                        </span>
                        <span className="text-xs font-medium tabular-nums text-[#78716C]">
                          {item.pct}%
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="mt-5 rounded-3xl bg-[#FDFCF8] px-4 py-10 text-center">
                <p className="font-hand text-2xl text-stone-400">clareza antes de volume</p>
                <p className="mt-1 text-xs text-[#78716C]">
                  Os 4 motivos (Descuido, Conteúdo, Interpretação e Emocional) aparecerão aqui automaticamente.
                </p>
              </div>
            )}
          </div>

          {erroStats.natTotal > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-3">
              <span className="text-[11px] font-medium text-[#78716C]">Naturezas:</span>
              {NATUREZAS_SUBAREAS.map((sub) => (
                <span
                  key={sub.key}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium tabular-nums ${sub.surfaceClass} ${sub.textClass}`}
                >
                  {sub.shortLabel}: {erroStats.natSub[sub.key]}
                </span>
              ))}
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
