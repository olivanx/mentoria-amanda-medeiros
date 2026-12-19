import { useId, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Camera,
  Loader2,
  MessageSquare,
  Minus,
  Pencil,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type EnemAreaKey,
  type PeriodoPanorama,
  type SimuladoErroCategoriaKey,
  type SimuladoRegistro,
  type SimuladoSaveInput,
  type UserRole,
} from '../types';
import {
  ENEM_AREAS,
  ENEM_AREA_MAP,
  FAIXA_MAP,
  FAIXA_TIERS,
  computeAreaSummary,
  formatSemanaLabel,
  formatShortDate,
  getIsoWeekRef,
  getTodayIsoDate,
  sortSimuladosAsc,
  sumErrosBreakdown,
} from '../utils/faixas';
import {
  NATUREZAS_SUBAREAS,
  SIMULADO_ERRO_CATEGORIAS,
  SIMULADO_ERRO_CATEGORIA_MAP,
  buildMonotoneAreaPath,
  buildMonotoneSplinePath,
  getPeriodBucket,
} from '../utils/charts';
import { SimuladoModal } from './SimuladoModal';
import { PanoramaEvolucaoCard } from './PanoramaEvolucaoCard';

interface SimuladosFaixasSectionProps {
  alunoNome?: string;
  actorRole: UserRole;
  simulados: SimuladoRegistro[];
  loading: boolean;
  errorMessage?: string;
  readOnlyPreview?: boolean;
  onSaveSimulado: (
    input: SimuladoSaveInput,
    existingRecord: SimuladoRegistro | null,
  ) => Promise<void>;
  onDeleteSimulado?: (simuladoId: string) => Promise<void>;
}

type AreaTab = 'geral' | EnemAreaKey;

const CHART_W = 680;
const CHART_H = 240;
const PAD_L = 42;
const PAD_R = 24;
const PAD_T = 20;
const PAD_B = 38;
const PLOT_W = CHART_W - PAD_L - PAD_R;
const PLOT_H = CHART_H - PAD_T - PAD_B;
const BELT_THRESHOLDS = [20, 25, 30, 35, 40];

function yForScore(score: number): number {
  const clamped = Math.max(0, Math.min(45, score));
  return PAD_T + PLOT_H - (clamped / 45) * PLOT_H;
}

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

export function SimuladosFaixasSection({
  alunoNome,
  actorRole,
  simulados,
  loading,
  errorMessage,
  readOnlyPreview = false,
  onSaveSimulado,
  onDeleteSimulado,
}: SimuladosFaixasSectionProps) {
  const chartUid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const isMentora = actorRole === 'mentora' && !readOnlyPreview;
  const canLog = !readOnlyPreview;

  const [activeTab, setActiveTab] = useState<AreaTab>('geral');
  const [periodoPanorama, setPeriodoPanorama] = useState<PeriodoPanorama>('mensal');
  const [visibleLines, setVisibleLines] = useState<Record<EnemAreaKey, boolean>>({
    matematica: true,
    naturezas: true,
    humanas: true,
    linguagens: true,
  });
  const [showLegend, setShowLegend] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SimuladoRegistro | null>(null);
  const [focusedArea, setFocusedArea] = useState<EnemAreaKey | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  const summaries = useMemo(
    () => ENEM_AREAS.map((area) => computeAreaSummary(simulados, area.key)),
    [simulados],
  );

  const summaryMap = useMemo(
    () =>
      summaries.reduce(
        (acc, item) => ({ ...acc, [item.area.key]: item }),
        {} as Record<EnemAreaKey, (typeof summaries)[number]>,
      ),
    [summaries],
  );

  const ascRecords = useMemo(() => sortSimuladosAsc(simulados), [simulados]);

  const totalLatest = useMemo(() => {
    const withScores = summaries.filter((s) => s.latestValue !== null);
    if (withScores.length === 0) return null;
    const sum = withScores.reduce((acc, s) => acc + (s.latestValue ?? 0), 0);
    return {
      sum,
      max: withScores.length * SCHEMA_LIMITS.totalPorArea,
      areasCount: withScores.length,
    };
  }, [summaries]);

  // Dominant error category per area for subtle card hint
  const areaTopErroMap = useMemo(() => {
    const result: Partial<Record<EnemAreaKey, { key: SimuladoErroCategoriaKey; count: number; total: number }>> = {};
    ENEM_AREAS.forEach(({ key }) => {
      const counts: Record<SimuladoErroCategoriaKey, number> = {
        descuido: 0,
        conteudo: 0,
        interpretacao: 0,
        emocional: 0,
      };
      simulados.forEach((rec) => {
        const err = rec.areas[key]?.erros;
        if (!err) return;
        counts.descuido += err.descuido;
        counts.conteudo += err.conteudo;
        counts.interpretacao += err.interpretacao;
        counts.emocional += err.emocional;
      });
      const total = counts.descuido + counts.conteudo + counts.interpretacao + counts.emocional;
      if (total > 0) {
        const top = SIMULADO_ERRO_CATEGORIAS.reduce((best, cat) =>
          counts[cat.key] > counts[best.key] ? cat : best,
        );
        result[key] = { key: top.key, count: counts[top.key], total };
      }
    });
    return result;
  }, [simulados]);

  // Consolidated error analysis for the active filter (Geral or single area)
  const errorAnalytics = useMemo(() => {
    const totals: Record<SimuladoErroCategoriaKey, number> = {
      descuido: 0,
      conteudo: 0,
      interpretacao: 0,
      emocional: 0,
    };
    const naturezasSub = { biologia: 0, quimica: 0, fisica: 0 };
    let recordsWithErros = 0;

    const targetAreas: EnemAreaKey[] =
      activeTab === 'geral' ? ENEM_AREAS.map((a) => a.key) : [activeTab];

    simulados.forEach((rec) => {
      let hasInRec = false;
      targetAreas.forEach((areaKey) => {
        const entry = rec.areas[areaKey];
        if (!entry) return;
        if (entry.erros) {
          totals.descuido += entry.erros.descuido;
          totals.conteudo += entry.erros.conteudo;
          totals.interpretacao += entry.erros.interpretacao;
          totals.emocional += entry.erros.emocional;
          hasInRec = true;
        }
        if (areaKey === 'naturezas' && entry.subareasNaturezas) {
          naturezasSub.biologia += entry.subareasNaturezas.biologia;
          naturezasSub.quimica += entry.subareasNaturezas.quimica;
          naturezasSub.fisica += entry.subareasNaturezas.fisica;
        }
      });
      if (hasInRec) recordsWithErros += 1;
    });

    const totalErros = totals.descuido + totals.conteudo + totals.interpretacao + totals.emocional;
    const natTotal = naturezasSub.biologia + naturezasSub.quimica + naturezasSub.fisica;

    const breakdown = SIMULADO_ERRO_CATEGORIAS.map((cat) => ({
      ...cat,
      count: totals[cat.key],
      pct: totalErros > 0 ? Math.round((totals[cat.key] / totalErros) * 100) : 0,
    }));

    const topCategory =
      totalErros > 0
        ? breakdown.reduce((best, item) => (item.count > best.count ? item : best))
        : null;

    return {
      totals,
      totalErros,
      recordsWithErros,
      breakdown,
      topCategory,
      naturezasSub,
      natTotal,
    };
  }, [simulados, activeTab]);

  // Panorama: Acertos / Faixas por período
  const panoramaData = useMemo(() => {
    const buckets = new Map<
      string,
      {
        label: string;
        count: number;
        totalSum: number;
        areaSums: Partial<Record<EnemAreaKey, { sum: number; count: number }>>;
      }
    >();

    ascRecords.forEach((rec) => {
      const present = ENEM_AREAS.filter((a) => Boolean(rec.areas[a.key]));
      if (present.length === 0) return;
      const { key, label } = getPeriodBucket(rec.dataAplicacao, rec.semanaRef, periodoPanorama);
      const bucket = buckets.get(key) ?? { label, count: 0, totalSum: 0, areaSums: {} };
      bucket.count += 1;
      const recSum = present.reduce((acc, a) => acc + (rec.areas[a.key]?.acertos ?? 0), 0);
      bucket.totalSum += recSum;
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
      periodoPanorama === 'semanal'
        ? 'Nesta semana'
        : periodoPanorama === 'mensal'
          ? 'Neste mês'
          : 'Neste ano';

    const last = sorted[sorted.length - 1]?.[1];
    const prev = sorted.length > 1 ? sorted[sorted.length - 2][1] : null;
    const avgLast = last ? Math.round(last.totalSum / last.count) : null;
    const avgPrev = prev ? Math.round(prev.totalSum / prev.count) : null;
    const delta = avgLast !== null && avgPrev !== null ? avgLast - avgPrev : null;

    let summaryText = 'Registre simulados para visualizar o panorama curvilíneo por período.';
    if (last) {
      summaryText = `${periodWord} (${last.label}): você fez ${last.count} simulado${last.count === 1 ? '' : 's'}`;
      if (delta !== null) {
        summaryText +=
          delta > 0
            ? ` e variou +${delta} acertos na média total.`
            : delta < 0
              ? ` e variou ${delta} acertos na média total.`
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
  }, [ascRecords, periodoPanorama]);

  // Panorama: Distribuição dos 4 tipos de erro por período
  const errosPanoramaData = useMemo(() => {
    const targetAreas: EnemAreaKey[] =
      activeTab === 'geral' ? ENEM_AREAS.map((a) => a.key) : [activeTab];

    const buckets = new Map<
      string,
      {
        label: string;
        descuido: number;
        conteudo: number;
        interpretacao: number;
        emocional: number;
      }
    >();

    ascRecords.forEach((rec) => {
      let hasErros = false;
      const sumRec = { descuido: 0, conteudo: 0, interpretacao: 0, emocional: 0 };
      targetAreas.forEach((areaKey) => {
        const err = rec.areas[areaKey]?.erros;
        if (!err) return;
        sumRec.descuido += err.descuido;
        sumRec.conteudo += err.conteudo;
        sumRec.interpretacao += err.interpretacao;
        sumRec.emocional += err.emocional;
        hasErros = true;
      });
      if (!hasErros) return;

      const { key, label } = getPeriodBucket(rec.dataAplicacao, rec.semanaRef, periodoPanorama);
      const curr = buckets.get(key) ?? {
        label,
        descuido: 0,
        conteudo: 0,
        interpretacao: 0,
        emocional: 0,
      };
      curr.descuido += sumRec.descuido;
      curr.conteudo += sumRec.conteudo;
      curr.interpretacao += sumRec.interpretacao;
      curr.emocional += sumRec.emocional;
      buckets.set(key, curr);
    });

    const sorted = Array.from(buckets.entries()).sort(([a], [b]) => a.localeCompare(b));
    let maxVal = 0;
    sorted.forEach(([, b]) => {
      maxVal = Math.max(maxVal, b.descuido, b.conteudo, b.interpretacao, b.emocional);
    });
    const yMax = Math.max(5, Math.ceil(maxVal / 5) * 5);
    const yTicks = [0, Math.round(yMax * 0.25), Math.round(yMax * 0.5), Math.round(yMax * 0.75), yMax].filter(
      (v, i, arr) => arr.indexOf(v) === i,
    );

    const periodWord =
      periodoPanorama === 'semanal'
        ? 'Nesta semana'
        : periodoPanorama === 'mensal'
          ? 'Neste mês'
          : 'Neste ano';

    const last = sorted[sorted.length - 1]?.[1];
    let summaryText =
      'Ao registrar simulados com os erros detalhados, a curva dos 4 motivos aparece aqui.';
    if (last) {
      const totalLast = last.descuido + last.conteudo + last.interpretacao + last.emocional;
      if (totalLast === 0) {
        summaryText = `${periodWord} (${last.label}): nenhum erro registrado neste recorte.`;
      } else {
        const top = SIMULADO_ERRO_CATEGORIAS.reduce((best, cat) =>
          last[cat.key] > last[best.key] ? cat : best,
        );
        summaryText = `${periodWord} (${last.label}): ${totalLast} erro${totalLast === 1 ? '' : 's'} distribuído${totalLast === 1 ? '' : 's'}, com maior foco em ${top.label} (${last[top.key]}).`;
      }
    }

    const series =
      sorted.length === 0
        ? []
        : SIMULADO_ERRO_CATEGORIAS.map((cat) => ({
            id: cat.key,
            label: cat.shortLabel,
            strokeHex: cat.hex,
            dotHex: cat.dotHex,
            points: sorted.map(([key, b]) => ({
              key,
              label: b.label,
              value: b[cat.key],
              detail: cat.label,
            })),
          }));

    return { series, yMax, yTicks, summaryText };
  }, [ascRecords, activeTab, periodoPanorama]);

  const filteredHistory = useMemo(() => {
    if (activeTab === 'geral') return simulados;
    return simulados.filter((record) => Boolean(record.areas[activeTab]));
  }, [simulados, activeTab]);

  const openNewModal = (area?: EnemAreaKey) => {
    if (area) {
      const currentWeekRef = getIsoWeekRef(getTodayIsoDate());
      const currentWeekRecord = simulados.find(
        (rec) => !rec.isLegacy && rec.semanaRef === currentWeekRef && !rec.areas[area],
      );
      if (currentWeekRecord) {
        setEditingRecord(currentWeekRecord);
        setFocusedArea(area);
        setModalOpen(true);
        return;
      }
    }
    setEditingRecord(null);
    setFocusedArea(area ?? null);
    setModalOpen(true);
  };

  const openEditModal = (record: SimuladoRegistro, area?: EnemAreaKey) => {
    setEditingRecord(record);
    setFocusedArea(area ?? null);
    setModalOpen(true);
  };

  const toggleLine = (key: EnemAreaKey) => {
    setVisibleLines((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) return prev;
      return next;
    });
  };

  // Compute SVG chart points (Acertos / Faixas)
  const chartData = useMemo(() => {
    if (activeTab === 'geral') {
      const relevant = ascRecords.filter((rec) =>
        ENEM_AREAS.some((a) => Boolean(rec.areas[a.key])),
      );
      const count = relevant.length;
      const xForIdx = (idx: number) =>
        count <= 1 ? PAD_L + PLOT_W / 2 : PAD_L + (idx / (count - 1)) * PLOT_W;

      const series = ENEM_AREAS.filter((area) => visibleLines[area.key]).map((area) => {
        const points = relevant
          .map((rec, idx) => {
            const entry = rec.areas[area.key];
            if (!entry) return null;
            return {
              x: xForIdx(idx),
              y: yForScore(entry.acertos),
              idx,
              acertos: entry.acertos,
              faixa: FAIXA_MAP[entry.faixa],
              label: formatSemanaLabel(rec),
              title: rec.tituloSemana,
              date: formatShortDate(rec.dataAplicacao),
              area,
            };
          })
          .filter((p): p is NonNullable<typeof p> => p !== null);
        return { area, points };
      });

      const xLabels = relevant.map((rec, idx) => ({
        idx,
        x: xForIdx(idx),
        label: formatSemanaLabel(rec),
      }));

      return { series, xLabels, count };
    }

    const single = summaryMap[activeTab];
    const count = single.history.length;
    const xForIdx = (idx: number) =>
      count <= 1 ? PAD_L + PLOT_W / 2 : PAD_L + (idx / (count - 1)) * PLOT_W;

    const points = single.history.map((item, idx) => ({
      x: xForIdx(idx),
      y: yForScore(item.acertos),
      idx,
      acertos: item.acertos,
      delta: item.delta,
      faixa: item.faixa,
      label: item.label,
      title: item.record.tituloSemana,
      date: formatShortDate(item.record.dataAplicacao),
      area: single.area,
    }));

    return {
      series: [{ area: single.area, points }],
      xLabels: points.map((p) => ({ idx: p.idx, x: p.x, label: p.label })),
      count,
    };
  }, [activeTab, ascRecords, summaryMap, visibleLines]);

  const activePoint =
    selectedPointIdx !== null && chartData.xLabels.some((l) => l.idx === selectedPointIdx)
      ? selectedPointIdx
      : chartData.count > 0
        ? chartData.count - 1
        : null;

  return (
    <section
      aria-label="Sistema de Faixas · Simulados Semanais"
      className="mt-8 space-y-6"
    >
      {/* Header */}
      <div className="rounded-[2.25rem] bg-white p-6 shadow-soft sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
              <Award className="h-3.5 w-3.5 text-[#D97872]" />
              Sistema de Faixas & Revisão de Erros integrada
            </p>
            <h2 className="mt-1.5 text-2xl font-normal tracking-tight text-[#292524] sm:text-[1.75rem]">
              Evolução nas{' '}
              <span className="font-hand text-[1.28em] text-[#D97872]">4 áreas</span> do ENEM
              {isMentora && alunoNome ? (
                <span className="ml-2 text-sm font-normal text-[#78716C]">· {alunoNome}</span>
              ) : null}
            </h2>
            <p className="mt-1 text-sm text-[#78716C]">
              Ao lançar cada caderno (0–45), distribua obrigatoriamente os erros (45 − acertos) entre os 4 motivos.
              {totalLatest && (
                <span className="ml-2 font-medium tabular-nums text-[#292524]">
                  Última soma: {totalLatest.sum}/{totalLatest.max}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLegend((prev) => !prev)}
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-stone-200 bg-[#FDFCF8] px-4 text-xs font-medium text-[#292524] transition-colors hover:bg-stone-50"
            >
              Regra das faixas
            </button>
            {canLog && (
              <button
                type="button"
                onClick={() => openNewModal()}
                className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#292524] px-5 text-xs font-medium text-white shadow-soft transition-transform hover:scale-[1.02]"
              >
                <Plus className="h-4 w-4" />
                Registrar simulado
              </button>
            )}
          </div>
        </div>

        {/* Belt rules legend */}
        {showLegend && (
          <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-stone-100 pt-5 sm:grid-cols-3 lg:grid-cols-6">
            {FAIXA_TIERS.map((tier) => (
              <div
                key={tier.id}
                className="rounded-2xl bg-[#FDFCF8] p-3 ring-1 ring-stone-200/60"
              >
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tier.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${tier.dotClass}`} />
                  {tier.shortLabel}
                </span>
                <p className="mt-2 text-xs font-medium tabular-nums text-[#292524]">
                  {tier.min}–{tier.max} acertos
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-[#78716C]">
                  {tier.description}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {errorMessage && (
        <p
          role="alert"
          className="rounded-2xl bg-[#FFE4E1]/75 px-5 py-3 text-sm text-[#7C3E3B]"
        >
          {errorMessage}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-[2.25rem] bg-white py-16 shadow-soft">
          <Loader2 className="h-6 w-6 animate-spin text-[#FFB7B2]" />
        </div>
      ) : (
        <>
          {/* 4 Independent Area Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaries.map(({ area, latestValue, delta, faixaProgress, history }) => {
              const isSelected = activeTab === area.key;
              const topErro = areaTopErroMap[area.key];

              return (
                <article
                  key={area.key}
                  onClick={() => {
                    setActiveTab(area.key);
                    setSelectedPointIdx(null);
                  }}
                  className={`group flex cursor-pointer flex-col justify-between rounded-[2rem] bg-white p-5 shadow-soft transition-all duration-300 hover:-translate-y-0.5 ${
                    isSelected ? 'ring-2 ring-[#FFB7B2]' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold ${area.surfaceClass} ${area.accentTextClass}`}
                        >
                          {area.shortLabel}
                        </span>
                        <div>
                          <h3 className="text-sm font-medium text-[#292524]">{area.label}</h3>
                          <p className="text-[11px] text-[#78716C]">
                            {history.length} registro{history.length === 1 ? '' : 's'}
                          </p>
                        </div>
                      </div>

                      {faixaProgress ? (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${faixaProgress.current.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${faixaProgress.current.dotClass}`}
                          />
                          {faixaProgress.current.shortLabel}
                        </span>
                      ) : (
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] text-stone-500">
                          Sem faixa
                        </span>
                      )}
                    </div>

                    <div className="mt-5 flex items-baseline justify-between gap-2">
                      <p className="text-3xl font-normal tracking-tight tabular-nums text-[#292524]">
                        {latestValue !== null ? latestValue : '—'}
                        <span className="ml-1 text-sm text-stone-400">/45</span>
                      </p>
                      {renderDeltaChip(delta)}
                    </div>

                    {faixaProgress ? (
                      <div className="mt-4">
                        <div
                          role="progressbar"
                          aria-valuenow={faixaProgress.progressPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`Progresso de ${area.label} na ${faixaProgress.current.label}`}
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
                      <p className="mt-4 text-xs leading-relaxed text-[#78716C]">
                        Lance o primeiro caderno de {area.label} para destravar sua faixa.
                      </p>
                    )}

                    {topErro && (
                      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[#78716C]">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: SIMULADO_ERRO_CATEGORIA_MAP[topErro.key].hex }}
                        />
                        Maior foco: {SIMULADO_ERRO_CATEGORIA_MAP[topErro.key].shortLabel} (
                        {topErro.count}/{topErro.total})
                      </p>
                    )}
                  </div>

                  {canLog && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openNewModal(area.key);
                      }}
                      className="mt-4 inline-flex h-8 w-full items-center justify-center gap-1 rounded-full bg-[#FDFCF8] text-xs font-medium text-[#292524] ring-1 ring-stone-200/80 transition-colors hover:bg-stone-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Lançar {area.label}
                    </button>
                  )}
                </article>
              );
            })}
          </div>

          {/* Filter Tabs + Acertos Evolution Chart + Error Analysis + History */}
          <div className="rounded-[2.25rem] bg-white p-5 shadow-soft sm:p-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
                {(
                  [
                    { id: 'geral', label: 'Geral' },
                    ...ENEM_AREAS.map((a) => ({ id: a.key, label: a.label })),
                  ] as Array<{ id: AreaTab; label: string }>
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setSelectedPointIdx(null);
                      }}
                      className={`h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-xs font-medium transition-all ${
                        active
                          ? 'bg-[#292524] text-white shadow-soft'
                          : 'bg-[#FDFCF8] text-[#78716C] hover:bg-stone-100 hover:text-[#292524]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {activeTab === 'geral' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {ENEM_AREAS.map((area) => {
                    const enabled = visibleLines[area.key];
                    return (
                      <button
                        key={area.key}
                        type="button"
                        onClick={() => toggleLine(area.key)}
                        className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-opacity ${
                          enabled
                            ? 'border-stone-200 bg-white text-[#292524]'
                            : 'border-stone-100 bg-stone-50 text-stone-400 opacity-60'
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: area.strokeHex }}
                        />
                        {area.shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Integrated Error Distribution Profile (for active filter) */}
            <div className="mt-6 rounded-3xl bg-[#FDFCF8] p-4 ring-1 ring-stone-200/50 sm:p-5">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
                    <AlertCircle className="h-3.5 w-3.5 text-[#D97872]" />
                    Revisão de Erros ·{' '}
                    {activeTab === 'geral' ? 'Todas as áreas' : ENEM_AREA_MAP[activeTab].label}
                  </p>
                  <p className="mt-1 text-sm text-[#292524]">
                    {errorAnalytics.totalErros > 0 ? (
                      <>
                        <strong className="font-medium tabular-nums">
                          {errorAnalytics.totalErros}
                        </strong>{' '}
                        erro{errorAnalytics.totalErros === 1 ? '' : 's'} distribuído
                        {errorAnalytics.totalErros === 1 ? '' : 's'}
                        {errorAnalytics.topCategory && (
                          <span className="text-[#78716C]">
                            {' '}
                            · principal motivo:{' '}
                            <strong className="font-medium text-[#292524]">
                              {errorAnalytics.topCategory.label}
                            </strong>{' '}
                            ({errorAnalytics.topCategory.pct}%)
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-[#78716C]">
                        Nenhum erro distribuído neste filtro ainda. Ao salvar um simulado, os 4 motivos são somados aqui automaticamente.
                      </span>
                    )}
                  </p>
                </div>

                {(activeTab === 'geral' || activeTab === 'naturezas') &&
                  errorAnalytics.natTotal > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-medium text-[#78716C]">Naturezas:</span>
                      {NATUREZAS_SUBAREAS.map((sub) => (
                        <span
                          key={sub.key}
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium tabular-nums ${sub.surfaceClass} ${sub.textClass}`}
                        >
                          {sub.shortLabel}: {errorAnalytics.naturezasSub[sub.key]}
                        </span>
                      ))}
                    </div>
                  )}
              </div>

              {errorAnalytics.totalErros > 0 && (
                <>
                  {/* Smooth pastel stacked distribution bar */}
                  <div className="mt-3.5 flex h-3 w-full overflow-hidden rounded-full bg-stone-100">
                    {errorAnalytics.breakdown.map((item) =>
                      item.pct > 0 ? (
                        <div
                          key={item.key}
                          title={`${item.label}: ${item.count} (${item.pct}%)`}
                          className="h-full transition-all duration-500"
                          style={{
                            width: `${item.pct}%`,
                            backgroundColor: item.hex,
                          }}
                        />
                      ) : null,
                    )}
                  </div>

                  {/* Category KPI mini-cards */}
                  <div className="mt-3.5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                    {errorAnalytics.breakdown.map((item) => (
                      <div
                        key={item.key}
                        className="rounded-2xl bg-white px-3.5 py-2.5 shadow-soft"
                      >
                        <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#78716C]">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: item.hex }}
                          />
                          <span className="truncate">{item.label}</span>
                        </p>
                        <p className="mt-1 flex items-baseline justify-between gap-2">
                          <span className="text-xl font-normal tabular-nums text-[#292524]">
                            {item.count}
                          </span>
                          <span className="text-xs tabular-nums text-[#78716C]">{item.pct}%</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* SVG Evolution Chart (Acertos / Faixas) */}
            <div className="mt-6 rounded-3xl bg-[#FDFCF8] p-4 sm:p-5">
              {chartData.count === 0 ? (
                <div className="py-10 text-center">
                  <p className="font-hand text-3xl text-stone-400">pronto para começar</p>
                  <p className="mt-2 text-xs text-[#78716C]">
                    {activeTab === 'geral'
                      ? 'Registre o primeiro simulado semanal para acompanhar a curva de evolução.'
                      : `Nenhum registro em ${ENEM_AREA_MAP[activeTab].label} ainda.`}
                  </p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                      className="h-auto w-full min-w-[500px]"
                      role="img"
                      aria-label="Gráfico de evolução dos simulados por área"
                    >
                      <defs>
                        {chartData.series.map(({ area }) => (
                          <linearGradient
                            key={`sim-grad-${area.key}`}
                            id={`sim-grad-${chartUid}-${area.key}`}
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop offset="0%" stopColor={area.strokeHex} stopOpacity="0.22" />
                            <stop offset="100%" stopColor={area.strokeHex} stopOpacity="0.02" />
                          </linearGradient>
                        ))}
                      </defs>

                      {/* Belt threshold grid lines */}
                      {BELT_THRESHOLDS.map((val) => {
                        const y = yForScore(val);
                        return (
                          <g key={val}>
                            <line
                              x1={PAD_L}
                              x2={CHART_W - PAD_R}
                              y1={y}
                              y2={y}
                              stroke="#E7E5E4"
                              strokeDasharray="4 4"
                              strokeWidth="1"
                            />
                            <text
                              x={PAD_L - 8}
                              y={y + 3.5}
                              textAnchor="end"
                              fontSize="10"
                              fill="#78716C"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}
                      {/* Baseline 0 & top 45 */}
                      <line
                        x1={PAD_L}
                        x2={CHART_W - PAD_R}
                        y1={yForScore(0)}
                        y2={yForScore(0)}
                        stroke="#D6D3D1"
                        strokeWidth="1"
                      />
                      <text x={PAD_L - 8} y={yForScore(45) + 3.5} textAnchor="end" fontSize="10" fill="#78716C">
                        45
                      </text>
                      <text x={PAD_L - 8} y={yForScore(0) + 3.5} textAnchor="end" fontSize="10" fill="#78716C">
                        0
                      </text>

                      {/* Smooth monotone spline lines & pastel gradient area */}
                      {chartData.series.map(({ area, points }) => {
                        if (points.length === 0) return null;
                        const pathD = buildMonotoneSplinePath(points);
                        const areaD =
                          activeTab !== 'geral' && points.length > 1
                            ? buildMonotoneAreaPath(points, yForScore(0))
                            : '';
                        return (
                          <g key={area.key}>
                            {areaD && (
                              <path
                                d={areaD}
                                fill={`url(#sim-grad-${chartUid}-${area.key})`}
                              />
                            )}
                            {points.length > 1 && (
                              <path
                                d={pathD}
                                fill="none"
                                stroke={area.strokeHex}
                                strokeWidth={activeTab === 'geral' ? 2.3 : 3}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            )}
                            {points.map((p) => {
                              const isHighlighted = activePoint === p.idx;
                              return (
                                <g
                                  key={`${area.key}-${p.idx}`}
                                  className="cursor-pointer"
                                  onClick={() => setSelectedPointIdx(p.idx)}
                                >
                                  <circle
                                    cx={p.x}
                                    cy={p.y}
                                    r={isHighlighted ? 9 : 6}
                                    fill={area.strokeHex}
                                    fillOpacity={isHighlighted ? 0.2 : 0}
                                  />
                                  <circle
                                    cx={p.x}
                                    cy={p.y}
                                    r={isHighlighted ? 5 : 4}
                                    fill={area.dotHex}
                                    stroke="#FFFFFF"
                                    strokeWidth="2"
                                  />
                                </g>
                              );
                            })}
                          </g>
                        );
                      })}

                      {/* X-axis week labels */}
                      {chartData.xLabels.map((lbl) => (
                        <text
                          key={lbl.idx}
                          x={lbl.x}
                          y={CHART_H - 12}
                          textAnchor="middle"
                          fontSize="10.5"
                          fill={activePoint === lbl.idx ? '#292524' : '#78716C'}
                          fontWeight={activePoint === lbl.idx ? 600 : 400}
                        >
                          {lbl.label}
                        </text>
                      ))}
                    </svg>
                  </div>

                  {/* Interactive selected point detail bar */}
                  {activePoint !== null && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-200/60 pt-3 text-xs">
                      <span className="font-medium text-[#292524]">
                        {chartData.xLabels.find((l) => l.idx === activePoint)?.label}:
                      </span>
                      {chartData.series.map(({ area, points }) => {
                        const pt = points.find((p) => p.idx === activePoint);
                        if (!pt) return null;
                        return (
                          <span
                            key={area.key}
                            className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 shadow-soft"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: area.strokeHex }}
                            />
                            <span className="text-[#78716C]">{area.shortLabel}</span>
                            <span className="font-medium tabular-nums text-[#292524]">
                              {pt.acertos}/45
                            </span>
                            <span
                              className={`rounded-full border px-1.5 py-0 text-[10px] font-medium ${pt.faixa.badgeClass}`}
                            >
                              {pt.faixa.shortLabel}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* History Timeline */}
            <div className="mt-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-[#292524]">
                  Histórico{' '}
                  {activeTab === 'geral'
                    ? 'semanal completo'
                    : `de ${ENEM_AREA_MAP[activeTab].label}`}
                </h3>
                <span className="text-xs tabular-nums text-stone-400">
                  {filteredHistory.length} semana{filteredHistory.length === 1 ? '' : 's'}
                </span>
              </div>

              {filteredHistory.length === 0 ? (
                <p className="rounded-3xl bg-[#FDFCF8] px-5 py-8 text-center text-sm text-[#78716C]">
                  Nenhum simulado registrado neste filtro ainda.
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredHistory.map((record) => {
                    const isConfirmingDelete = confirmDeleteId === record.id;
                    const singleEntry = activeTab !== 'geral' ? record.areas[activeTab] : null;
                    const presentAreas = ENEM_AREAS.filter((a) => Boolean(record.areas[a.key]));
                    const missingAreasCount = ENEM_AREAS.length - presentAreas.length;
                    const weekSum = presentAreas.reduce(
                      (acc, a) => acc + (record.areas[a.key]?.acertos ?? 0),
                      0,
                    );

                    return (
                      <article
                        key={record.id}
                        className="rounded-3xl border border-stone-200/60 bg-[#FDFCF8] p-4 transition-colors hover:bg-white sm:p-5"
                      >
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                              <span className="font-medium text-[#292524]">
                                {record.tituloSemana || formatSemanaLabel(record)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{record.semanaRef}</span>
                              {record.dataAplicacao && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">
                                    {formatShortDate(record.dataAplicacao)}
                                  </span>
                                </>
                              )}
                              {record.isLegacy && (
                                <span className="rounded-full bg-stone-200/70 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                                  Histórico anterior
                                </span>
                              )}
                              {activeTab === 'geral' && presentAreas.length > 0 && (
                                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#292524] shadow-soft">
                                  {weekSum}/{presentAreas.length * 45}
                                </span>
                              )}
                              {record.fotoGabaritoDataUrl && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewPhotoUrl(record.fotoGabaritoDataUrl ?? null)}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#E8EFE8] px-2.5 py-0.5 text-[10px] font-medium text-[#2F4A32] hover:opacity-90"
                                >
                                  <Camera className="h-3 w-3" />
                                  Ver gabarito
                                </button>
                              )}
                            </div>

                            {record.isLegacy && presentAreas.length === 0 && record.legacyResumo && (
                              <p className="mt-2 text-sm text-[#292524]">
                                Resultado anterior:{' '}
                                <strong className="tabular-nums">
                                  {record.legacyResumo.acertos}/{record.legacyResumo.totalQuestoes}
                                </strong>
                                {record.legacyResumo.observacao
                                  ? ` — ${record.legacyResumo.observacao}`
                                  : ''}
                              </p>
                            )}
                          </div>

                          {/* Row Actions */}
                          {canLog && !record.isLegacy && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              {isConfirmingDelete && onDeleteSimulado ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteSimulado(record.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="h-7 rounded-full bg-[#FFE4E1] px-3 text-[11px] font-medium text-[#7C3E3B]"
                                  >
                                    Excluir
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="h-7 rounded-full bg-stone-100 px-3 text-[11px] text-[#78716C]"
                                  >
                                    Não
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openEditModal(
                                        record,
                                        activeTab === 'geral' ? undefined : activeTab,
                                      )
                                    }
                                    className="inline-flex h-7 items-center gap-1 rounded-full bg-white px-3 text-[11px] font-medium text-[#292524] shadow-soft transition-colors hover:bg-stone-100"
                                  >
                                    <Pencil className="h-3 w-3 text-[#78716C]" />
                                    {isMentora
                                      ? 'Editar / Feedback'
                                      : missingAreasCount > 0
                                        ? 'Completar áreas'
                                        : 'Ajustar'}
                                  </button>

                                  {isMentora && onDeleteSimulado && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(record.id)}
                                      aria-label="Excluir simulado"
                                      className="flex h-7 w-7 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-[#FFE4E1]/70 hover:text-[#7C3E3B]"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Single-area focused row */}
                        {activeTab !== 'geral' && singleEntry && (
                          <div className="mt-3 space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="text-xl font-medium tabular-nums text-[#292524]">
                                {singleEntry.acertos}
                                <span className="text-sm font-normal text-stone-400">/45</span>
                              </span>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${FAIXA_MAP[singleEntry.faixa].badgeClass}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${FAIXA_MAP[singleEntry.faixa].dotClass}`}
                                />
                                {FAIXA_MAP[singleEntry.faixa].label}
                              </span>
                              <span className="text-xs tabular-nums text-[#78716C]">
                                {45 - singleEntry.acertos} erro
                                {45 - singleEntry.acertos === 1 ? '' : 's'}
                              </span>
                            </div>

                            {singleEntry.erros && sumErrosBreakdown(singleEntry.erros) > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {SIMULADO_ERRO_CATEGORIAS.map((cat) => {
                                  const count = singleEntry.erros?.[cat.key] ?? 0;
                                  if (count === 0) return null;
                                  return (
                                    <span
                                      key={cat.key}
                                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums ${cat.badgeClass}`}
                                    >
                                      {cat.shortLabel}: {count}
                                    </span>
                                  );
                                })}
                                {activeTab === 'naturezas' &&
                                  singleEntry.subareasNaturezas &&
                                  NATUREZAS_SUBAREAS.map((sub) => {
                                    const subCount = singleEntry.subareasNaturezas?.[sub.key] ?? 0;
                                    if (subCount === 0) return null;
                                    return (
                                      <span
                                        key={sub.key}
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums ${sub.surfaceClass} ${sub.textClass}`}
                                      >
                                        {sub.shortLabel}: {subCount}
                                      </span>
                                    );
                                  })}
                              </div>
                            )}

                            {singleEntry.observacaoErros && (
                              <p className="rounded-2xl bg-white px-3.5 py-2 text-xs leading-relaxed text-[#57534E] ring-1 ring-stone-200/60">
                                <span className="font-medium text-[#292524]">Revisar: </span>
                                {singleEntry.observacaoErros}
                              </p>
                            )}

                            {singleEntry.feedback && (
                              <p className="w-full rounded-2xl bg-[#E8EFE8]/55 px-3.5 py-2.5 text-xs leading-relaxed text-[#3F513F]">
                                <span className="mr-1.5 inline-flex items-center gap-1 font-medium">
                                  <MessageSquare className="h-3 w-3" />
                                  Mentora:
                                </span>
                                {singleEntry.feedback}
                              </p>
                            )}
                          </div>
                        )}

                        {/* General 4-area breakdown grid */}
                        {activeTab === 'geral' && presentAreas.length > 0 && (
                          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                            {ENEM_AREAS.map((area) => {
                              const entry = record.areas[area.key];
                              if (!entry) {
                                return (
                                  <div
                                    key={area.key}
                                    className="rounded-2xl border border-dashed border-stone-200 px-3 py-2.5 text-xs text-stone-400"
                                  >
                                    <span className="font-medium">{area.shortLabel}</span> · pendente
                                  </div>
                                );
                              }
                              const faixa = FAIXA_MAP[entry.faixa];
                              return (
                                <div
                                  key={area.key}
                                  className="rounded-2xl bg-white p-3 shadow-soft"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className={`text-xs font-medium ${area.accentTextClass}`}>
                                      {area.label}
                                    </span>
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0 text-[10px] font-medium ${faixa.badgeClass}`}
                                    >
                                      <span className={`h-1.5 w-1.5 rounded-full ${faixa.dotClass}`} />
                                      {faixa.shortLabel}
                                    </span>
                                  </div>
                                  <div className="mt-1.5 flex items-baseline justify-between gap-2">
                                    <p className="text-lg font-medium tabular-nums text-[#292524]">
                                      {entry.acertos}
                                      <span className="text-xs font-normal text-stone-400">/45</span>
                                    </p>
                                    <span className="text-[10px] tabular-nums text-[#78716C]">
                                      {45 - entry.acertos} erro{45 - entry.acertos === 1 ? '' : 's'}
                                    </span>
                                  </div>

                                  {entry.erros && sumErrosBreakdown(entry.erros) > 0 && (
                                    <div className="mt-2 flex flex-wrap gap-1">
                                      {SIMULADO_ERRO_CATEGORIAS.map((cat) => {
                                        const c = entry.erros?.[cat.key] ?? 0;
                                        if (c === 0) return null;
                                        return (
                                          <span
                                            key={cat.key}
                                            className={`rounded-full border px-1.5 py-0 text-[9.5px] font-medium tabular-nums ${cat.badgeClass}`}
                                          >
                                            {cat.shortLabel.slice(0, 4)}: {c}
                                          </span>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {area.key === 'naturezas' && entry.subareasNaturezas && (
                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                      {NATUREZAS_SUBAREAS.map((sub) => {
                                        const sc = entry.subareasNaturezas?.[sub.key] ?? 0;
                                        if (sc === 0) return null;
                                        return (
                                          <span
                                            key={sub.key}
                                            className={`rounded-full px-1.5 py-0 text-[9.5px] font-medium tabular-nums ${sub.surfaceClass} ${sub.textClass}`}
                                          >
                                            {sub.shortLabel} {sc}
                                          </span>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {entry.observacaoErros && (
                                    <p className="mt-1.5 border-t border-stone-100 pt-1.5 text-[11px] leading-snug text-[#78716C]">
                                      {entry.observacaoErros}
                                    </p>
                                  )}

                                  {entry.feedback && (
                                    <p className="mt-1.5 border-t border-stone-100 pt-1.5 text-[11px] leading-snug text-[#574E6B]">
                                      {entry.feedback}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Overall weekly feedback */}
                        {record.feedbackGeral && (
                          <div className="mt-3 rounded-2xl bg-[#EFEDF4]/80 px-4 py-3 text-xs leading-relaxed text-[#4E4661]">
                            <span className="mr-1.5 inline-flex items-center gap-1 font-medium text-[#292524]">
                              <Award className="h-3.5 w-3.5 text-[#7D6FA3]" />
                              Orientação da semana:
                            </span>
                            {record.feedbackGeral}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Curvilinear Panorama Geral: Acertos / Faixas (Semanal | Mensal | Anual) */}
          <PanoramaEvolucaoCard
            title="Evolução dos simulados por período"
            subtitle="Média de acertos (base 45) por área com curvas suaves"
            periodo={periodoPanorama}
            onChangePeriodo={setPeriodoPanorama}
            summaryText={panoramaData.summaryText}
            series={panoramaData.series}
            yMax={45}
            yTicks={[0, 15, 20, 25, 30, 35, 40, 45]}
            valueSuffix="/45"
            emptyMessage="Registre seus simulados para acompanhar a curva consolidada neste período."
          />

          {/* Curvilinear Panorama Geral: Distribuição dos 4 tipos de erro (Semanal | Mensal | Anual) */}
          <PanoramaEvolucaoCard
            title="Evolução dos tipos de erro"
            subtitle={`Descuido/Desatenção, Conteúdo, Interpretação e Emocional · ${activeTab === 'geral' ? 'Todas as áreas' : ENEM_AREA_MAP[activeTab].label}`}
            periodo={periodoPanorama}
            onChangePeriodo={setPeriodoPanorama}
            summaryText={errosPanoramaData.summaryText}
            series={errosPanoramaData.series}
            yMax={errosPanoramaData.yMax}
            yTicks={errosPanoramaData.yTicks}
            valueSuffix=" err."
            emptyMessage="Detalhe os erros ao lançar cada simulado para visualizar a curva dos 4 motivos neste período."
          />
        </>
      )}

      <SimuladoModal
        open={modalOpen}
        actorRole={actorRole}
        editingRecord={editingRecord}
        focusedArea={focusedArea}
        onClose={() => {
          setModalOpen(false);
          setEditingRecord(null);
          setFocusedArea(null);
        }}
        onSave={onSaveSimulado}
      />

      {/* Photo preview modal */}
      {previewPhotoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Visualizar foto do gabarito"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-[2rem] bg-white p-3 shadow-soft-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPhotoUrl(null)}
              aria-label="Fechar foto"
              className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#292524] shadow-soft hover:bg-stone-100"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={previewPhotoUrl}
              alt="Foto do gabarito do simulado"
              className="max-h-[82vh] w-full rounded-2xl object-contain bg-[#FDFCF8]"
            />
          </div>
        </div>
      )}
    </section>
  );
}
