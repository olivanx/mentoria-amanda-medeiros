import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  CalendarDays,
  CheckCircle2,
  Eye,
  Feather,
  Loader2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import type { EnemAreaKey, PeriodoPanorama, SimuladoErroCategoriaKey } from '../types';
import type { StudentAggregateSnapshot } from '../services/turmaAnalyticsService';
import {
  COMPETENCIAS_ENEM,
  NATUREZAS_SUBAREAS,
  PERIODO_OPTIONS,
  SIMULADO_ERRO_CATEGORIAS,
  buildMonotoneSplinePath,
  getPeriodBucket,
} from '../utils/charts';
import {
  ENEM_AREAS,
  computeAreaSummary,
  getIsoWeekRef,
  getTodayIsoDate,
} from '../utils/faixas';

interface MentorVisaoGeralSectionProps {
  snapshots: StudentAggregateSnapshot[];
  loading: boolean;
  errorMessage?: string;
  onRefresh: () => void;
  onOpenCronograma: (alunoId: string) => void;
  onOpenSimulados: (alunoId: string) => void;
  onOpenRedacoes: (alunoId: string) => void;
  onPreviewStudent: (alunoId: string) => void;
  onGoToAlunos: () => void;
  onNewStudent: () => void;
}

type SimuladoAreaFilter = 'geral' | EnemAreaKey;
type RedacaoChartMode = 'geral' | 'competencias';
type ErrorAreaFilter = 'todas' | EnemAreaKey;

interface MultiLineSeries {
  id: string;
  label: string;
  strokeHex: string;
  dotHex: string;
  values: Array<number | null>;
}

interface MultiLineChartProps {
  xLabels: string[];
  series: MultiLineSeries[];
  yMax: number;
  yTicks: number[];
  unitSuffix?: string;
  emptyMessage: string;
  height?: number;
}

function MultiStudentSplineChart({
  xLabels,
  series,
  yMax,
  yTicks,
  unitSuffix = '',
  emptyMessage,
  height = 240,
}: MultiLineChartProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const hasAnyPoint = series.some((s) => s.values.some((v) => v !== null));

  const viewW = 720;
  const viewH = height;
  const padLeft = 40;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 34;
  const innerW = viewW - padLeft - padRight;
  const innerH = viewH - padTop - padBottom;

  const getX = (idx: number) => {
    if (xLabels.length <= 1) return padLeft + innerW / 2;
    return padLeft + (idx / (xLabels.length - 1)) * innerW;
  };
  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(yMax, val));
    return padTop + innerH - (clamped / Math.max(1, yMax)) * innerH;
  };

  if (!hasAnyPoint || xLabels.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-3xl bg-[#FDFCF8] px-6 text-center">
        <p className="max-w-sm text-sm text-[#78716C]">{emptyMessage}</p>
      </div>
    );
  }

  const activeIdx =
    selectedIdx !== null && selectedIdx < xLabels.length ? selectedIdx : xLabels.length - 1;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${viewW} ${viewH}`}
          className="h-auto w-full min-w-[520px] select-none"
          role="img"
          aria-label="Gráfico comparativo de evolução"
        >
          {/* Horizontal guide lines */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={viewW - padRight}
                  y2={y}
                  stroke={tick === 0 ? 'rgba(41, 37, 36, 0.22)' : 'rgba(41, 37, 36, 0.11)'}
                  strokeDasharray={tick === 0 ? undefined : '4 5'}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#57534E] text-[10px] font-medium tabular-nums"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Subtle vertical focus band */}
          {xLabels.length > 0 && (
            <line
              x1={getX(activeIdx)}
              y1={padTop}
              x2={getX(activeIdx)}
              y2={padTop + innerH}
              stroke="#E7E5E4"
              strokeWidth={1.5}
            />
          )}

          {/* Smooth monotone spline per student */}
          {series.map((s) => {
            // Split into contiguous non-null segments so gaps never distort curves
            const segments: Array<Array<{ x: number; y: number; value: number; idx: number }>> = [];
            let current: Array<{ x: number; y: number; value: number; idx: number }> = [];

            s.values.forEach((val, idx) => {
              if (val === null) {
                if (current.length > 0) {
                  segments.push(current);
                  current = [];
                }
              } else {
                current.push({ x: getX(idx), y: getY(val), value: val, idx });
              }
            });
            if (current.length > 0) segments.push(current);

            return (
              <g key={s.id}>
                {segments.map((seg, segIdx) =>
                  seg.length >= 2 ? (
                    <path
                      key={`${s.id}_seg_${segIdx}`}
                      d={buildMonotoneSplinePath(seg)}
                      fill="none"
                      stroke={s.strokeHex}
                      strokeWidth={2.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="transition-opacity duration-200"
                    />
                  ) : null,
                )}
                {s.values.map((val, idx) => {
                  if (val === null) return null;
                  const isActive = idx === activeIdx;
                  return (
                    <circle
                      key={`${s.id}_pt_${idx}`}
                      cx={getX(idx)}
                      cy={getY(val)}
                      r={isActive ? 5 : 3.2}
                      fill={isActive ? s.dotHex : '#FFFFFF'}
                      stroke={s.strokeHex}
                      strokeWidth={isActive ? 2 : 2}
                      className="cursor-pointer transition-all"
                      onClick={() => setSelectedIdx(idx)}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* Interactive X-axis labels */}
          {xLabels.map((label, idx) => {
            const isActive = idx === activeIdx;
            const showLabel =
              xLabels.length <= 10 || idx === 0 || idx === xLabels.length - 1 || idx % 2 === 0;
            return (
              <g
                key={`${label}_${idx}`}
                className="cursor-pointer"
                onClick={() => setSelectedIdx(idx)}
              >
                <rect
                  x={getX(idx) - Math.max(18, innerW / Math.max(1, xLabels.length) / 2)}
                  y={padTop}
                  width={Math.max(36, innerW / Math.max(1, xLabels.length))}
                  height={innerH + padBottom}
                  fill="transparent"
                />
                {showLabel && (
                  <text
                    x={getX(idx)}
                    y={viewH - 10}
                    textAnchor="middle"
                    className={`text-[10.5px] transition-colors ${
                      isActive ? 'fill-[#292524] font-medium' : 'fill-[#57534E]'
                    }`}
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected period readout pill */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#FDFCF8] px-3.5 py-2.5 text-xs">
        <span className="font-medium text-[#292524]">{xLabels[activeIdx]}</span>
        <span className="text-stone-300" aria-hidden="true">
          ·
        </span>
        {series.map((s) => {
          const val = s.values[activeIdx];
          return (
            <span key={s.id} className="inline-flex items-center gap-1.5 text-[#78716C]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: s.strokeHex }}
              />
              <span className="max-w-[110px] truncate">{s.label.split(' ')[0]}:</span>
              <span className="font-medium tabular-nums text-[#292524]">
                {val !== null ? `${Number.isInteger(val) ? val : val.toFixed(1)}${unitSuffix}` : '—'}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function MentorVisaoGeralSection({
  snapshots,
  loading,
  errorMessage,
  onRefresh,
  onOpenCronograma,
  onOpenSimulados,
  onOpenRedacoes,
  onPreviewStudent,
  onGoToAlunos,
  onNewStudent,
}: MentorVisaoGeralSectionProps) {
  const [periodo, setPeriodo] = useState<PeriodoPanorama>('semanal');
  const [simuladoArea, setSimuladoArea] = useState<SimuladoAreaFilter>('geral');
  const [redacaoMode, setRedacaoMode] = useState<RedacaoChartMode>('geral');
  const [errorAreaFilter, setErrorAreaFilter] = useState<ErrorAreaFilter>('todas');
  const [hiddenStudentIds, setHiddenStudentIds] = useState<Record<string, boolean>>({});

  const currentWeekRef = useMemo(() => getIsoWeekRef(getTodayIsoDate()), []);

  const toggleStudentVisibility = (alunoId: string) => {
    setHiddenStudentIds((prev) => ({
      ...prev,
      [alunoId]: !prev[alunoId],
    }));
  };

  const showAllStudents = () => setHiddenStudentIds({});

  const visibleSnapshots = useMemo(
    () => snapshots.filter((s) => !hiddenStudentIds[s.aluno.id]),
    [snapshots, hiddenStudentIds],
  );

  // ---- Top KPIs ----
  const kpis = useMemo(() => {
    const totalAlunos = snapshots.length;
    const ativos = snapshots.filter((s) => s.aluno.status === 'ativo').length;

    // Average simulado score (per area 0-45) across latest simulado of each student, plus delta vs previous
    const latestAreaAverages: number[] = [];
    const previousAreaAverages: number[] = [];
    snapshots.forEach((s) => {
      if (s.simulados.length > 0) {
        const entries = ENEM_AREAS.map((a) => s.simulados[0].areas[a.key]?.acertos).filter(
          (v): v is number => typeof v === 'number',
        );
        if (entries.length > 0) {
          latestAreaAverages.push(entries.reduce((acc, v) => acc + v, 0) / entries.length);
        }
      }
      if (s.simulados.length > 1) {
        const prevEntries = ENEM_AREAS.map((a) => s.simulados[1].areas[a.key]?.acertos).filter(
          (v): v is number => typeof v === 'number',
        );
        if (prevEntries.length > 0) {
          previousAreaAverages.push(
            prevEntries.reduce((acc, v) => acc + v, 0) / prevEntries.length,
          );
        }
      }
    });

    const mediaAcertos =
      latestAreaAverages.length > 0
        ? latestAreaAverages.reduce((acc, v) => acc + v, 0) / latestAreaAverages.length
        : null;
    const mediaPrev =
      previousAreaAverages.length > 0
        ? previousAreaAverages.reduce((acc, v) => acc + v, 0) / previousAreaAverages.length
        : null;
    const deltaAcertos =
      mediaAcertos !== null && mediaPrev !== null ? mediaAcertos - mediaPrev : null;

    // Average essay score across students with essays
    const redacaoScores: number[] = [];
    snapshots.forEach((s) => {
      if (s.latestRedacao) redacaoScores.push(s.latestRedacao.notaTotal);
    });
    const mediaRedacao =
      redacaoScores.length > 0
        ? Math.round(redacaoScores.reduce((acc, v) => acc + v, 0) / redacaoScores.length)
        : null;

    // Schedule adherence average across students who have blocks
    const withBlocks = snapshots.filter((s) => s.totalBlocos > 0);
    const aderenciaMedia =
      withBlocks.length > 0
        ? Math.round(
            withBlocks.reduce((acc, s) => acc + s.aderenciaPercent, 0) / withBlocks.length,
          )
        : 0;

    return {
      totalAlunos,
      ativos,
      mediaAcertos,
      deltaAcertos,
      mediaRedacao,
      aderenciaMedia,
      withBlocksCount: withBlocks.length,
      redacaoCount: redacaoScores.length,
    };
  }, [snapshots]);

  // ---- Comparative Chart 1: Simulados ----
  const simuladoChartData = useMemo(() => {
    const bucketMap = new Map<string, string>();
    const perStudentBuckets = new Map<string, Map<string, number[]>>();

    visibleSnapshots.forEach((snap) => {
      const map = new Map<string, number[]>();
      snap.simulados.forEach((record) => {
        const bucket = getPeriodBucket(record.dataAplicacao, record.semanaRef, periodo);
        let score: number | null = null;
        if (simuladoArea === 'geral') {
          const vals = ENEM_AREAS.map((a) => record.areas[a.key]?.acertos).filter(
            (v): v is number => typeof v === 'number',
          );
          if (vals.length > 0) {
            score = vals.reduce((acc, v) => acc + v, 0) / vals.length;
          }
        } else {
          const v = record.areas[simuladoArea]?.acertos;
          if (typeof v === 'number') score = v;
        }
        if (score === null) return;
        bucketMap.set(bucket.key, bucket.label);
        const list = map.get(bucket.key) ?? [];
        list.push(score);
        map.set(bucket.key, list);
      });
      perStudentBuckets.set(snap.aluno.id, map);
    });

    const sortedKeys = Array.from(bucketMap.keys()).sort((a, b) => a.localeCompare(b));
    const xLabels = sortedKeys.map((k) => bucketMap.get(k) ?? k);
    const series: MultiLineSeries[] = visibleSnapshots.map((snap) => {
      const map = perStudentBuckets.get(snap.aluno.id);
      return {
        id: snap.aluno.id,
        label: snap.aluno.nome,
        strokeHex: snap.color.strokeHex,
        dotHex: snap.color.dotHex,
        values: sortedKeys.map((k) => {
          const list = map?.get(k);
          if (!list || list.length === 0) return null;
          return Number((list.reduce((acc, v) => acc + v, 0) / list.length).toFixed(1));
        }),
      };
    });

    return { xLabels, series };
  }, [visibleSnapshots, periodo, simuladoArea]);

  // ---- Comparative Chart 2: Redação ----
  const redacaoChartData = useMemo(() => {
    if (redacaoMode === 'competencias') {
      const xLabels = COMPETENCIAS_ENEM.map((c) => c.short);
      const series: MultiLineSeries[] = visibleSnapshots.map((snap) => ({
        id: snap.aluno.id,
        label: snap.aluno.nome,
        strokeHex: snap.color.strokeHex,
        dotHex: snap.color.dotHex,
        values: COMPETENCIAS_ENEM.map((c) => {
          if (snap.redacoes.length === 0) return null;
          const avg =
            snap.redacoes.reduce((acc, r) => acc + (r[c.key] ?? 0), 0) / snap.redacoes.length;
          return Math.round(avg);
        }),
      }));
      return { xLabels, series, yMax: 200, yTicks: [0, 80, 120, 160, 200] };
    }

    const bucketMap = new Map<string, string>();
    const perStudentBuckets = new Map<string, Map<string, number[]>>();

    visibleSnapshots.forEach((snap) => {
      const map = new Map<string, number[]>();
      snap.redacoes.forEach((r) => {
        const bucket = getPeriodBucket(r.dataAplicacao, r.semanaRef || r.dataAplicacao, periodo);
        bucketMap.set(bucket.key, bucket.label);
        const list = map.get(bucket.key) ?? [];
        list.push(r.notaTotal);
        map.set(bucket.key, list);
      });
      perStudentBuckets.set(snap.aluno.id, map);
    });

    const sortedKeys = Array.from(bucketMap.keys()).sort((a, b) => a.localeCompare(b));
    const xLabels = sortedKeys.map((k) => bucketMap.get(k) ?? k);
    const series: MultiLineSeries[] = visibleSnapshots.map((snap) => {
      const map = perStudentBuckets.get(snap.aluno.id);
      return {
        id: snap.aluno.id,
        label: snap.aluno.nome,
        strokeHex: snap.color.strokeHex,
        dotHex: snap.color.dotHex,
        values: sortedKeys.map((k) => {
          const list = map?.get(k);
          if (!list || list.length === 0) return null;
          return Math.round(list.reduce((acc, v) => acc + v, 0) / list.length);
        }),
      };
    });

    return { xLabels, series, yMax: 1000, yTicks: [0, 400, 600, 800, 1000] };
  }, [visibleSnapshots, periodo, redacaoMode]);

  // ---- Collective Error Raio-X ----
  const errorStats = useMemo(() => {
    const totals: Record<SimuladoErroCategoriaKey, number> = {
      descuido: 0,
      conteudo: 0,
      interpretacao: 0,
      emocional: 0,
    };
    const naturezasSub = { biologia: 0, quimica: 0, fisica: 0 };

    const targetAreas: EnemAreaKey[] =
      errorAreaFilter === 'todas' ? ENEM_AREAS.map((a) => a.key) : [errorAreaFilter];

    snapshots.forEach((snap) => {
      snap.simulados.forEach((sim) => {
        targetAreas.forEach((areaKey) => {
          const entry = sim.areas[areaKey];
          if (!entry) return;
          if (entry.erros) {
            totals.descuido += Math.max(0, entry.erros.descuido || 0);
            totals.conteudo += Math.max(0, entry.erros.conteudo || 0);
            totals.interpretacao += Math.max(0, entry.erros.interpretacao || 0);
            totals.emocional += Math.max(0, entry.erros.emocional || 0);
          }
          if (areaKey === 'naturezas' && entry.subareasNaturezas) {
            naturezasSub.biologia += Math.max(0, entry.subareasNaturezas.biologia || 0);
            naturezasSub.quimica += Math.max(0, entry.subareasNaturezas.quimica || 0);
            naturezasSub.fisica += Math.max(0, entry.subareasNaturezas.fisica || 0);
          }
        });
      });
    });

    const totalErros =
      totals.descuido + totals.conteudo + totals.interpretacao + totals.emocional;
    const totalNatSub = naturezasSub.biologia + naturezasSub.quimica + naturezasSub.fisica;

    return { totals, totalErros, naturezasSub, totalNatSub };
  }, [snapshots, errorAreaFilter]);

  // ---- Ranking Table Rows ----
  const rankingRows = useMemo(() => {
    return [...snapshots]
      .map((snap) => {
        const areaSummaries = ENEM_AREAS.map((a) => computeAreaSummary(snap.simulados, a.key));
        const latestVals = areaSummaries
          .map((s) => s.latestValue)
          .filter((v): v is number => v !== null);
        const mediaAluno =
          latestVals.length > 0
            ? latestVals.reduce((acc, v) => acc + v, 0) / latestVals.length
            : -1;
        return { snap, areaSummaries, mediaAluno };
      })
      .sort((a, b) => {
        if (b.mediaAluno !== a.mediaAluno) return b.mediaAluno - a.mediaAluno;
        return b.snap.aderenciaPercent - a.snap.aderenciaPercent;
      });
  }, [snapshots]);

  // ---- Alerts / Pendências ----
  const pendencias = useMemo(() => {
    return snapshots
      .filter((s) => s.aluno.status === 'ativo')
      .map((snap) => {
        const reasons: Array<'simulado' | 'aderencia'> = [];
        if (!snap.hasCurrentWeekSimulado) reasons.push('simulado');
        if (snap.totalBlocos > 0 && snap.aderenciaPercent < 50) reasons.push('aderencia');
        if (snap.totalBlocos === 0) reasons.push('aderencia');
        return { snap, reasons };
      })
      .filter((item) => item.reasons.length > 0);
  }, [snapshots]);

  if (loading && snapshots.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[2.5rem] bg-white px-6 py-24 shadow-soft">
        <Loader2 className="h-6 w-6 animate-spin text-[#FFB7B2]" />
        <p className="mt-3 text-sm text-[#78716C]">Consolidando indicadores da turma...</p>
      </div>
    );
  }

  if (!loading && snapshots.length === 0) {
    return (
      <div className="rounded-[2.5rem] bg-white px-6 py-20 text-center shadow-soft">
        <p className="font-hand text-4xl text-stone-400">sua turma começa aqui</p>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#78716C]">
          Cadastre seu primeiro mentorado para acompanhar evolução comparativa de simulados,
          redações, faixas por área e aderência ao cronograma.
        </p>
        <button
          type="button"
          onClick={onNewStudent}
          className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#FFB7B2] px-7 text-sm font-medium text-[#292524] shadow-soft transition-colors hover:bg-[#FFA6A0]"
        >
          <UserPlus className="h-4 w-4" />
          Vincular primeiro aluno
        </button>
      </div>
    );
  }

  const anyHidden = Object.values(hiddenStudentIds).some(Boolean);

  return (
    <div className="space-y-6">
      {/* Header Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-full bg-white p-1.5 shadow-soft">
          {PERIODO_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriodo(opt.id)}
              className={`h-8 rounded-full px-4 text-xs font-medium transition-all ${
                periodo === opt.id
                  ? 'bg-[#292524] text-white shadow-soft'
                  : 'text-[#78716C] hover:text-[#292524]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-4 text-xs font-medium text-[#292524] shadow-soft transition-colors hover:bg-stone-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#78716C] ${loading ? 'animate-spin' : ''}`} />
          Atualizar dados
        </button>
      </div>

      {errorMessage && (
        <p
          role="alert"
          className="rounded-2xl bg-[#FFE4E1]/75 px-5 py-3 text-sm text-[#7C3E3B]"
        >
          {errorMessage}
        </p>
      )}

      {/* 4 Top KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-[2rem] bg-white p-5 shadow-soft">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#78716C]">Total de alunos</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EFEDF4] text-[#4E4661]">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
            {kpis.ativos}
            <span className="ml-1 text-base text-stone-400">/ {kpis.totalAlunos}</span>
          </p>
          <p className="mt-1 text-xs text-[#78716C]">ativos sobre cadastrados</p>
        </article>

        <article className="rounded-[2rem] bg-white p-5 shadow-soft">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#78716C]">Média geral · Simulados</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFE4E1]/75 text-[#8C4540]">
              <Award className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
              {kpis.mediaAcertos !== null ? kpis.mediaAcertos.toFixed(1) : '—'}
              {kpis.mediaAcertos !== null && (
                <span className="ml-0.5 text-base text-stone-400">/45</span>
              )}
            </p>
            {kpis.deltaAcertos !== null && (
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                  kpis.deltaAcertos >= 0
                    ? 'bg-[#E8EFE8] text-[#2F4A32]'
                    : 'bg-[#FFE4E1]/80 text-[#7C3E3B]'
                }`}
              >
                {kpis.deltaAcertos >= 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {kpis.deltaAcertos >= 0 ? '+' : ''}
                {kpis.deltaAcertos.toFixed(1)}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#78716C]">acertos por caderno vs. anterior</p>
        </article>

        <article className="rounded-[2rem] bg-white p-5 shadow-soft">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#78716C]">Média geral · Redação</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E8EFE8] text-[#3F513F]">
              <Feather className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
            {kpis.mediaRedacao !== null ? kpis.mediaRedacao : '—'}
            {kpis.mediaRedacao !== null && (
              <span className="ml-1 text-base text-stone-400">/1000</span>
            )}
          </p>
          <p className="mt-1 text-xs text-[#78716C]">
            {kpis.redacaoCount > 0
              ? `base de ${kpis.redacaoCount} ${kpis.redacaoCount === 1 ? 'aluno' : 'alunos'} com nota`
              : 'aguardando primeiras correções'}
          </p>
        </article>

        <article className="rounded-[2rem] bg-white p-5 shadow-soft">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#78716C]">Aderência ao cronograma</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5EFE6] text-[#614D36]">
              <CalendarDays className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
            {kpis.aderenciaMedia}%
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-[#FFB7B2] transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, kpis.aderenciaMedia))}%` }}
            />
          </div>
        </article>
      </section>

      {/* Shared Interactive Student Color Legend */}
      <section className="rounded-[2rem] bg-white p-4 shadow-soft sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-[#78716C]">
            Identidade por aluno nos gráficos (clique para exibir ou ocultar):
          </p>
          {anyHidden && (
            <button
              type="button"
              onClick={showAllStudents}
              className="text-xs font-medium text-[#292524] underline decoration-[#FFB7B2] underline-offset-4 hover:text-[#D97872]"
            >
              Mostrar todos
            </button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {snapshots.map((snap) => {
            const hidden = Boolean(hiddenStudentIds[snap.aluno.id]);
            return (
              <button
                key={snap.aluno.id}
                type="button"
                onClick={() => toggleStudentVisibility(snap.aluno.id)}
                className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-all ${
                  hidden
                    ? 'border-stone-200 bg-stone-50 text-stone-400 line-through'
                    : 'border-stone-200/80 bg-[#FDFCF8] text-[#292524] shadow-sm hover:border-stone-300'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full transition-opacity ${
                    hidden ? 'opacity-30' : 'opacity-100'
                  }`}
                  style={{ backgroundColor: snap.color.strokeHex }}
                />
                <span className="max-w-[160px] truncate">{snap.aluno.nome}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Two Comparative Curvilinear Spline Charts */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Gráfico 1: Simulados */}
        <article className="rounded-[2.25rem] bg-white p-6 shadow-soft">
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <h2 className="text-lg font-medium tracking-tight text-[#292524]">
                Evolução comparativa de simulados
              </h2>
              <p className="mt-0.5 text-xs text-[#78716C]">
                Acertos por aluno (0 a 45) em curva suave · período {periodo}
              </p>
            </div>
          </div>

          <div className="no-scrollbar mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'geral', label: 'Geral' },
                ...ENEM_AREAS.map((a) => ({ id: a.key, label: a.label })),
              ] as Array<{ id: SimuladoAreaFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSimuladoArea(opt.id)}
                className={`h-8 shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition-colors ${
                  simuladoArea === opt.id
                    ? 'bg-[#292524] text-white'
                    : 'bg-[#FDFCF8] text-[#78716C] ring-1 ring-stone-200/70 hover:text-[#292524]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <MultiStudentSplineChart
            xLabels={simuladoChartData.xLabels}
            series={simuladoChartData.series}
            yMax={45}
            yTicks={[0, 15, 25, 35, 45]}
            unitSuffix="/45"
            emptyMessage="Nenhum simulado visível para os filtros selecionados. Lance um simulado ou ative mais alunos na legenda acima."
          />
        </article>

        {/* Gráfico 2: Redação */}
        <article className="rounded-[2.25rem] bg-white p-6 shadow-soft">
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <h2 className="text-lg font-medium tracking-tight text-[#292524]">
                Evolução comparativa de redação
              </h2>
              <p className="mt-0.5 text-xs text-[#78716C]">
                {redacaoMode === 'geral'
                  ? 'Nota total (0 a 1000) por aluno ao longo do tempo'
                  : 'Média por competência C1–C5 (0 a 200) de cada aluno'}
              </p>
            </div>
          </div>

          <div className="mb-4 inline-flex items-center gap-1 rounded-full bg-stone-100/90 p-1">
            <button
              type="button"
              onClick={() => setRedacaoMode('geral')}
              className={`h-7 rounded-full px-3.5 text-xs font-medium transition-colors ${
                redacaoMode === 'geral'
                  ? 'bg-white text-[#292524] shadow-soft'
                  : 'text-[#78716C] hover:text-[#292524]'
              }`}
            >
              Nota geral (0–1000)
            </button>
            <button
              type="button"
              onClick={() => setRedacaoMode('competencias')}
              className={`h-7 rounded-full px-3.5 text-xs font-medium transition-colors ${
                redacaoMode === 'competencias'
                  ? 'bg-white text-[#292524] shadow-soft'
                  : 'text-[#78716C] hover:text-[#292524]'
              }`}
            >
              Médias C1–C5
            </button>
          </div>

          <MultiStudentSplineChart
            xLabels={redacaoChartData.xLabels}
            series={redacaoChartData.series}
            yMax={redacaoChartData.yMax}
            yTicks={redacaoChartData.yTicks}
            emptyMessage="Nenhuma redação corrigida para os alunos selecionados ainda."
          />
        </article>
      </section>

      {/* Ranking / Quick Class Table */}
      <section className="rounded-[2.25rem] bg-white p-6 shadow-soft">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium tracking-tight text-[#292524]">
              Ranking rápido da turma
            </h2>
            <p className="mt-0.5 text-xs text-[#78716C]">
              Faixa atual em cada área, última redação e aderência semanal ao cronograma
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToAlunos}
            className="text-xs font-medium text-[#292524] underline decoration-[#FFB7B2] underline-offset-4 hover:text-[#D97872]"
          >
            Gerenciar alunos & vínculos
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-separate border-spacing-y-2 text-left text-sm">
            <thead>
              <tr className="text-[11px] font-medium uppercase tracking-wide text-[#78716C]">
                <th className="px-3 pb-1">Aluno</th>
                {ENEM_AREAS.map((area) => (
                  <th key={area.key} className="px-2 pb-1 text-center">
                    {area.shortLabel}
                  </th>
                ))}
                <th className="px-3 pb-1 text-center">Redação</th>
                <th className="px-3 pb-1">Aderência</th>
                <th className="px-3 pb-1 text-right">Atalhos</th>
              </tr>
            </thead>
            <tbody>
              {rankingRows.map(({ snap, areaSummaries }) => (
                <tr
                  key={snap.aluno.id}
                  className="rounded-2xl bg-[#FDFCF8] transition-colors hover:bg-stone-50"
                >
                  <td className="rounded-l-2xl px-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: snap.color.strokeHex }}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#292524]">{snap.aluno.nome}</p>
                        <p className="text-[11px] text-[#78716C]">
                          {snap.aluno.status === 'ativo' ? 'Ativo' : 'Pausado'}
                          {snap.aluno.meta ? ` · ${snap.aluno.meta}` : ''}
                        </p>
                      </div>
                    </div>
                  </td>

                  {areaSummaries.map(({ area, latestValue, faixaProgress }) => (
                    <td key={area.key} className="px-2 py-3 text-center">
                      {faixaProgress ? (
                        <div className="inline-flex flex-col items-center gap-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${faixaProgress.current.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${faixaProgress.current.dotClass}`}
                            />
                            {faixaProgress.current.shortLabel}
                          </span>
                          <span className="text-[11px] tabular-nums text-[#78716C]">
                            {latestValue}/45
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-stone-300">—</span>
                      )}
                    </td>
                  ))}

                  <td className="px-3 py-3 text-center">
                    {snap.latestRedacao ? (
                      <span className="font-medium tabular-nums text-[#292524]">
                        {snap.latestRedacao.notaTotal}
                      </span>
                    ) : (
                      <span className="text-xs text-stone-300">—</span>
                    )}
                  </td>

                  <td className="px-3 py-3">
                    <div className="flex w-28 items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-200/70">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${snap.aderenciaPercent}%`,
                            backgroundColor: snap.color.strokeHex,
                          }}
                        />
                      </div>
                      <span className="w-8 text-right text-xs font-medium tabular-nums text-[#292524]">
                        {snap.aderenciaPercent}%
                      </span>
                    </div>
                  </td>

                  <td className="rounded-r-2xl px-3 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenCronograma(snap.aluno.id)}
                        className="inline-flex h-8 items-center gap-1 rounded-full bg-white px-3 text-xs font-medium text-[#292524] ring-1 ring-stone-200 transition-colors hover:bg-[#FFB7B2]/40 hover:ring-[#FFB7B2]"
                      >
                        <CalendarDays className="h-3.5 w-3.5 text-[#78716C]" />
                        Cronograma
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewStudent(snap.aluno.id)}
                        aria-label={`Ver como ${snap.aluno.nome}`}
                        title="Ver como aluno"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#78716C] ring-1 ring-stone-200 transition-colors hover:text-[#292524]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom 2-Column Insights: Collective Errors Raio-X + Pending Alerts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Collective Error Raio-X */}
        <article className="rounded-[2.25rem] bg-white p-6 shadow-soft lg:col-span-7">
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <h2 className="text-lg font-medium tracking-tight text-[#292524]">
                Raio-X coletivo de erros
              </h2>
              <p className="mt-0.5 text-xs text-[#78716C]">
                Distribuição dos motivos de erro da turma nos simulados registrados
              </p>
            </div>
            <span className="inline-flex self-start rounded-full bg-[#FDFCF8] px-3 py-1 text-xs font-medium tabular-nums text-[#292524] ring-1 ring-stone-200/70">
              {errorStats.totalErros} {errorStats.totalErros === 1 ? 'erro' : 'erros'}
            </span>
          </div>

          <div className="no-scrollbar mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'todas', label: 'Todas áreas' },
                ...ENEM_AREAS.map((a) => ({ id: a.key, label: a.label })),
              ] as Array<{ id: ErrorAreaFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setErrorAreaFilter(opt.id)}
                className={`h-8 shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition-colors ${
                  errorAreaFilter === opt.id
                    ? 'bg-[#292524] text-white'
                    : 'bg-[#FDFCF8] text-[#78716C] ring-1 ring-stone-200/70 hover:text-[#292524]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {errorStats.totalErros === 0 ? (
            <div className="flex h-36 items-center justify-center rounded-3xl bg-[#FDFCF8] px-6 text-center">
              <p className="max-w-sm text-sm text-[#78716C]">
                Ainda não há distribuição de erros registrada neste filtro.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Softly Stacked Bar */}
              <div className="flex h-4 w-full overflow-hidden rounded-full bg-stone-100">
                {SIMULADO_ERRO_CATEGORIAS.map((cat) => {
                  const count = errorStats.totals[cat.key];
                  const pct = (count / errorStats.totalErros) * 100;
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={cat.key}
                      className={`${cat.barClass} transition-all duration-500`}
                      style={{ width: `${pct}%` }}
                      title={`${cat.label}: ${count} (${Math.round(pct)}%)`}
                    />
                  );
                })}
              </div>

              {/* 4 Category Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {SIMULADO_ERRO_CATEGORIAS.map((cat) => {
                  const count = errorStats.totals[cat.key];
                  const pct =
                    errorStats.totalErros > 0
                      ? Math.round((count / errorStats.totalErros) * 100)
                      : 0;
                  return (
                    <div
                      key={cat.key}
                      className="rounded-2xl bg-[#FDFCF8] p-3.5 ring-1 ring-stone-200/60"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: cat.hex }}
                        />
                        <span className="truncate text-[11px] font-medium text-[#78716C]">
                          {cat.shortLabel}
                        </span>
                      </div>
                      <p className="mt-2 text-2xl font-normal tabular-nums text-[#292524]">
                        {pct}%
                      </p>
                      <p className="text-[11px] tabular-nums text-[#78716C]">
                        {count} {count === 1 ? 'questão' : 'questões'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Naturezas Subarea Breakdown */}
          {(errorAreaFilter === 'todas' || errorAreaFilter === 'naturezas') &&
            errorStats.totalNatSub > 0 && (
              <div className="mt-5 border-t border-stone-100 pt-4">
                <p className="mb-2.5 text-xs font-medium text-[#78716C]">
                  Recorte de Naturezas (Biologia · Química · Física)
                </p>
                <div className="flex flex-wrap gap-2">
                  {NATUREZAS_SUBAREAS.map((sub) => {
                    const count = errorStats.naturezasSub[sub.key];
                    const pct =
                      errorStats.totalNatSub > 0
                        ? Math.round((count / errorStats.totalNatSub) * 100)
                        : 0;
                    return (
                      <span
                        key={sub.key}
                        className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium ${sub.surfaceClass} ${sub.textClass}`}
                      >
                        <span>{sub.label}</span>
                        <span className="tabular-nums opacity-80">
                          {count} ({pct}%)
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
        </article>

        {/* Alertas de Pendências */}
        <article className="rounded-[2.25rem] bg-white p-6 shadow-soft lg:col-span-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium tracking-tight text-[#292524]">
                Alerta de pendências
              </h2>
              <p className="mt-0.5 text-xs text-[#78716C]">
                Semana {currentWeekRef} · alunos sem simulado ou baixa aderência (&lt;50%)
              </p>
            </div>
            <span
              className={`inline-flex h-7 items-center rounded-full px-2.5 text-xs font-medium tabular-nums ${
                pendencias.length > 0
                  ? 'bg-[#FFE4E1]/80 text-[#7C3E3B]'
                  : 'bg-[#E8EFE8] text-[#2F4A32]'
              }`}
            >
              {pendencias.length}
            </span>
          </div>

          {pendencias.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center rounded-3xl bg-[#E8EFE8]/45 px-6 text-center">
              <CheckCircle2 className="h-7 w-7 text-[#5F8762]" />
              <p className="mt-2.5 text-sm font-medium text-[#2F4A32]">
                Turma em dia nesta semana
              </p>
              <p className="mt-1 text-xs text-[#4F614F]">
                Todos os alunos ativos enviaram simulado e mantêm boa aderência.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {pendencias.slice(0, 8).map(({ snap, reasons }) => (
                <div
                  key={snap.aluno.id}
                  className="rounded-2xl bg-[#FDFCF8] p-3.5 ring-1 ring-stone-200/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: snap.color.strokeHex }}
                      />
                      <span className="truncate text-sm font-medium text-[#292524]">
                        {snap.aluno.nome}
                      </span>
                    </div>
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#D97872]" />
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {reasons.includes('simulado') && (
                      <span className="rounded-full bg-[#FFE4E1]/75 px-2.5 py-0.5 text-[11px] font-medium text-[#7C3E3B]">
                        Sem simulado na semana
                      </span>
                    )}
                    {reasons.includes('aderencia') && (
                      <span className="rounded-full bg-[#F5EFE6] px-2.5 py-0.5 text-[11px] font-medium text-[#614D36]">
                        {snap.totalBlocos === 0
                          ? 'Sem blocos definidos'
                          : `Aderência baixa (${snap.aderenciaPercent}%)`}
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenCronograma(snap.aluno.id)}
                      className="inline-flex h-7 items-center gap-1 rounded-full bg-white px-2.5 text-[11px] font-medium text-[#292524] ring-1 ring-stone-200 hover:bg-stone-50"
                    >
                      Cronograma
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSimulados(snap.aluno.id)}
                      className="inline-flex h-7 items-center gap-1 rounded-full bg-white px-2.5 text-[11px] font-medium text-[#292524] ring-1 ring-stone-200 hover:bg-stone-50"
                    >
                      Simulados
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenRedacoes(snap.aluno.id)}
                      className="inline-flex h-7 items-center gap-1 rounded-full bg-white px-2.5 text-[11px] font-medium text-[#292524] ring-1 ring-stone-200 hover:bg-stone-50"
                    >
                      Redações
                    </button>
                  </div>
                </div>
              ))}
              {pendencias.length > 8 && (
                <p className="pt-1 text-center text-xs text-[#78716C]">
                  +{pendencias.length - 8} alunos com pendências em Alunos & Vínculos.
                </p>
              )}
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
