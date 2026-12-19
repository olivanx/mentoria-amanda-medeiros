import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  Camera,
  Check,
  Loader2,
  Lock,
  MessageSquare,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type EnemAreaKey,
  type NaturezasSubareaKey,
  type SimuladoErroCategoriaKey,
  type SimuladoErrosBreakdown,
  type SimuladoNaturezasBreakdown,
  type SimuladoRegistro,
  type SimuladoSaveInput,
  type UserRole,
} from '../types';
import {
  ENEM_AREAS,
  createEmptyErrosBreakdown,
  createEmptyNaturezasBreakdown,
  getFaixaProgress,
  getIsoWeekRef,
  getTodayIsoDate,
  sumErrosBreakdown,
  sumNaturezasBreakdown,
} from '../utils/faixas';
import { NATUREZAS_SUBAREAS, SIMULADO_ERRO_CATEGORIAS } from '../utils/charts';
import { compressImageToDataUrl } from '../utils/imageUpload';

interface SimuladoModalProps {
  open: boolean;
  actorRole: UserRole;
  editingRecord: SimuladoRegistro | null;
  focusedArea?: EnemAreaKey | null;
  onClose: () => void;
  onSave: (input: SimuladoSaveInput, existingRecord: SimuladoRegistro | null) => Promise<void>;
}

interface AreaDraft {
  score: string;
  erros: SimuladoErrosBreakdown;
  subareasNaturezas: SimuladoNaturezasBreakdown;
  observacaoErros: string;
  feedback: string;
}

type DraftMap = Record<EnemAreaKey, AreaDraft>;

function buildEmptyDraft(): DraftMap {
  const make = (): AreaDraft => ({
    score: '',
    erros: createEmptyErrosBreakdown(),
    subareasNaturezas: createEmptyNaturezasBreakdown(),
    observacaoErros: '',
    feedback: '',
  });
  return {
    matematica: make(),
    naturezas: make(),
    humanas: make(),
    linguagens: make(),
  };
}

export function SimuladoModal({
  open,
  actorRole,
  editingRecord,
  focusedArea,
  onClose,
  onSave,
}: SimuladoModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dataAplicacao, setDataAplicacao] = useState(getTodayIsoDate());
  const [semanaRef, setSemanaRef] = useState(getIsoWeekRef(getTodayIsoDate()));
  const [tituloSemana, setTituloSemana] = useState('');
  const [feedbackGeral, setFeedbackGeral] = useState('');
  const [fotoGabaritoDataUrl, setFotoGabaritoDataUrl] = useState<string | undefined>(undefined);
  const [fotoRemoved, setFotoRemoved] = useState(false);
  const [uploadingFoto, setUploadingFoto] = useState(false);

  const [drafts, setDrafts] = useState<DraftMap>(buildEmptyDraft());
  const [showOnlyFocused, setShowOnlyFocused] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setFotoRemoved(false);

    if (editingRecord) {
      const dateVal = editingRecord.dataAplicacao ?? getTodayIsoDate();
      setDataAplicacao(dateVal);
      setSemanaRef(editingRecord.semanaRef);
      setTituloSemana(editingRecord.tituloSemana ?? '');
      setFeedbackGeral(editingRecord.feedbackGeral ?? '');
      setFotoGabaritoDataUrl(editingRecord.fotoGabaritoDataUrl);

      const next = buildEmptyDraft();
      ENEM_AREAS.forEach(({ key }) => {
        const entry = editingRecord.areas[key];
        if (entry) {
          next[key] = {
            score: String(entry.acertos),
            erros: entry.erros ? { ...entry.erros } : createEmptyErrosBreakdown(),
            subareasNaturezas: entry.subareasNaturezas
              ? { ...entry.subareasNaturezas }
              : createEmptyNaturezasBreakdown(),
            observacaoErros: entry.observacaoErros ?? '',
            feedback: entry.feedback ?? '',
          };
        }
      });
      setDrafts(next);
      setShowOnlyFocused(Boolean(focusedArea));
    } else {
      const today = getTodayIsoDate();
      setDataAplicacao(today);
      setSemanaRef(getIsoWeekRef(today));
      setTituloSemana('');
      setFeedbackGeral('');
      setFotoGabaritoDataUrl(undefined);
      setDrafts(buildEmptyDraft());
      setShowOnlyFocused(Boolean(focusedArea));
    }
  }, [open, editingRecord, focusedArea]);

  const isMentora = actorRole === 'mentora';
  const visibleAreas = useMemo(
    () =>
      showOnlyFocused && focusedArea
        ? ENEM_AREAS.filter((a) => a.key === focusedArea)
        : ENEM_AREAS,
    [showOnlyFocused, focusedArea],
  );

  // Real-time validation across all visible areas with a filled score
  const validation = useMemo(() => {
    const perArea = {} as Record<
      EnemAreaKey,
      {
        hasScore: boolean;
        acertos: number;
        totalErros: number;
        distributed: number;
        remaining: number;
        isComplete: boolean;
      }
    >;

    let filledVisibleCount = 0;
    let totalRequiredErros = 0;
    let totalDistributedErros = 0;
    let allValid = true;
    const incompleteLabels: string[] = [];

    ENEM_AREAS.forEach(({ key, label }) => {
      const raw = drafts[key].score.trim();
      const isVisible = visibleAreas.some((a) => a.key === key);
      const hasScore = raw !== '';
      const acertos = hasScore ? Math.min(45, Math.max(0, Math.round(Number(raw)))) : 0;
      const totalErros = hasScore ? 45 - acertos : 0;
      const distributed = sumErrosBreakdown(drafts[key].erros);
      const remaining = totalErros - distributed;
      const isComplete = !hasScore || remaining === 0;

      perArea[key] = { hasScore, acertos, totalErros, distributed, remaining, isComplete };

      if (isVisible && hasScore) {
        filledVisibleCount += 1;
        totalRequiredErros += totalErros;
        totalDistributedErros += distributed;
        if (!isComplete) {
          allValid = false;
          incompleteLabels.push(label);
        }
      }
    });

    const canSubmit = filledVisibleCount > 0 && allValid;
    const remainingTotal = totalRequiredErros - totalDistributedErros;

    return {
      perArea,
      filledVisibleCount,
      totalRequiredErros,
      totalDistributedErros,
      remainingTotal,
      incompleteLabels,
      canSubmit,
    };
  }, [drafts, visibleAreas]);

  if (!open) return null;

  const handleDateChange = (nextDate: string) => {
    setDataAplicacao(nextDate);
    if (!editingRecord && SCHEMA_LIMITS.datePattern.test(nextDate)) {
      setSemanaRef(getIsoWeekRef(nextDate));
    }
  };

  const handleScoreChange = (key: EnemAreaKey, raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    if (cleaned === '') {
      setDrafts((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          score: '',
          erros: createEmptyErrosBreakdown(),
          subareasNaturezas: createEmptyNaturezasBreakdown(),
        },
      }));
      return;
    }
    const num = Math.min(SCHEMA_LIMITS.totalPorArea, Number(cleaned));
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        score: String(num),
        ...(num === SCHEMA_LIMITS.totalPorArea
          ? {
              erros: createEmptyErrosBreakdown(),
              subareasNaturezas: createEmptyNaturezasBreakdown(),
            }
          : {}),
      },
    }));
  };

  const handleErroStep = (
    key: EnemAreaKey,
    categoria: SimuladoErroCategoriaKey,
    delta: number,
  ) => {
    setDrafts((prev) => {
      const areaDraft = prev[key];
      const currentVal = areaDraft.erros[categoria];
      const maxTotal = validation.perArea[key].totalErros;
      const nextVal = Math.max(0, Math.min(maxTotal, currentVal + delta));
      return {
        ...prev,
        [key]: {
          ...areaDraft,
          erros: { ...areaDraft.erros, [categoria]: nextVal },
        },
      };
    });
  };

  const handleErroInput = (
    key: EnemAreaKey,
    categoria: SimuladoErroCategoriaKey,
    raw: string,
  ) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    const parsed = cleaned === '' ? 0 : Math.min(SCHEMA_LIMITS.totalPorArea, Number(cleaned));
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        erros: { ...prev[key].erros, [categoria]: parsed },
      },
    }));
  };

  const handleNaturezasSubChange = (
    sub: NaturezasSubareaKey,
    nextRaw: number | string,
  ) => {
    const parsed =
      typeof nextRaw === 'number'
        ? nextRaw
        : nextRaw.replace(/[^0-9]/g, '') === ''
          ? 0
          : Number(nextRaw.replace(/[^0-9]/g, ''));
    const safe = Math.max(0, Math.min(SCHEMA_LIMITS.totalPorArea, Math.round(parsed)));
    setDrafts((prev) => ({
      ...prev,
      naturezas: {
        ...prev.naturezas,
        subareasNaturezas: {
          ...prev.naturezas.subareasNaturezas,
          [sub]: safe,
        },
      },
    }));
  };

  const handleObsChange = (key: EnemAreaKey, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        observacaoErros: value.slice(0, SCHEMA_LIMITS.observacaoErrosMax),
      },
    }));
  };

  const handleFeedbackChange = (key: EnemAreaKey, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...prev[key], feedback: value.slice(0, SCHEMA_LIMITS.areaFeedbackMax) },
    }));
  };

  const handlePhotoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !validation.canSubmit) return;

    setUploadingFoto(true);
    setError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setFotoGabaritoDataUrl(compressed);
      setFotoRemoved(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível anexar a foto do gabarito.',
      );
    } finally {
      setUploadingFoto(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!validation.canSubmit) {
      setError(
        validation.filledVisibleCount === 0
          ? 'Preencha pelo menos uma área (0 a 45) para salvar o simulado.'
          : 'Distribua exatamente todos os erros (45 - acertos) antes de salvar.',
      );
      return;
    }

    const areasPayload: SimuladoSaveInput['areas'] = {};
    for (const area of visibleAreas) {
      const draft = drafts[area.key];
      const rawScore = draft.score.trim();
      if (rawScore === '') continue;
      const parsed = Number(rawScore);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > SCHEMA_LIMITS.totalPorArea) {
        setError(`Informe um valor inteiro entre 0 e 45 para ${area.label}.`);
        return;
      }

      const subSum = sumNaturezasBreakdown(draft.subareasNaturezas);
      areasPayload[area.key] = {
        acertos: parsed,
        erros: { ...draft.erros },
        ...(area.key === 'naturezas' && subSum > 0
          ? { subareasNaturezas: { ...draft.subareasNaturezas } }
          : {}),
        ...(draft.observacaoErros.trim()
          ? { observacaoErros: draft.observacaoErros.trim() }
          : {}),
        ...(isMentora ? { feedback: draft.feedback.trim() } : {}),
      };
    }

    const cleanRef = semanaRef.trim() || getIsoWeekRef(dataAplicacao);
    setSaving(true);
    try {
      await onSave(
        {
          semanaRef: cleanRef,
          tituloSemana: tituloSemana.trim(),
          dataAplicacao: SCHEMA_LIMITS.datePattern.test(dataAplicacao) ? dataAplicacao : undefined,
          fotoGabaritoDataUrl: fotoRemoved ? '' : fotoGabaritoDataUrl,
          areas: areasPayload,
          ...(isMentora ? { feedbackGeral: feedbackGeral.trim() } : {}),
        },
        editingRecord,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar este simulado agora. Tente novamente.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/30 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="simulado-modal-title"
    >
      <div className="glass-modal relative flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-[2.25rem]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-stone-200/70 bg-white px-5 py-4 sm:px-8 sm:py-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
              <Award className="h-3.5 w-3.5 text-[#D97872]" />
              Simulados & Revisão de Erros · Base 45 por área
            </p>
            <h2
              id="simulado-modal-title"
              className="mt-1 text-xl font-medium tracking-tight text-[#292524] sm:text-2xl"
            >
              {editingRecord
                ? isMentora
                  ? 'Editar simulado, erros e feedback'
                  : 'Atualizar simulado e erros'
                : focusedArea
                  ? `Lançar ${ENEM_AREAS.find((a) => a.key === focusedArea)?.label}`
                  : 'Registrar simulado semanal'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-stone-100 hover:text-[#292524]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-8 sm:py-6">
            {error && (
              <p
                role="alert"
                className="rounded-2xl bg-[#FFE4E1]/85 px-4 py-3 text-sm text-[#7C3E3B]"
              >
                {error}
              </p>
            )}

            {/* Week metadata */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
                  <Calendar className="h-3.5 w-3.5" />
                  Data da prova
                </label>
                <input
                  type="date"
                  value={dataAplicacao}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="h-11 w-full rounded-2xl border border-stone-200 bg-white px-3.5 text-sm text-[#292524] focus:border-[#FFB7B2] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#78716C]">
                  Semana (ref.)
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.semanaRefMax}
                  value={semanaRef}
                  disabled={!isMentora && Boolean(editingRecord)}
                  onChange={(e) => setSemanaRef(e.target.value)}
                  placeholder="2026-W51"
                  className="h-11 w-full rounded-2xl border border-stone-200 bg-white px-3.5 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none disabled:bg-stone-50 disabled:text-stone-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#78716C]">
                  Nome (opcional)
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.tituloSemanaMax}
                  value={tituloSemana}
                  onChange={(e) => setTituloSemana(e.target.value)}
                  placeholder="Ex.: SAS #4"
                  className="h-11 w-full rounded-2xl border border-stone-200 bg-white px-3.5 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
                />
              </div>
            </div>

            {/* Toggle between single-area and full 4-area entry */}
            {focusedArea && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-4 py-2.5 shadow-soft">
                <span className="text-xs text-[#78716C]">
                  {showOnlyFocused
                    ? 'Modo simulado fatiado (uma área por vez).'
                    : 'Mostrando os 4 cadernos da semana.'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowOnlyFocused((prev) => !prev)}
                  className="text-xs font-medium text-[#292524] underline decoration-[#FFB7B2] underline-offset-4"
                >
                  {showOnlyFocused ? 'Preencher as 4 áreas' : 'Focar só nesta área'}
                </button>
              </div>
            )}

            {/* Area inputs + mandatory error breakdown */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#78716C]">
                  Informe os acertos (0–45) e distribua todos os erros (45 − acertos) para liberar o salvamento.
                </p>
                <span className="text-xs tabular-nums text-stone-400">
                  {validation.filledVisibleCount}/{visibleAreas.length} preenchida
                  {validation.filledVisibleCount === 1 ? '' : 's'}
                </span>
              </div>

              <div className="space-y-4">
                {visibleAreas.map((area) => {
                  const draft = drafts[area.key];
                  const stats = validation.perArea[area.key];
                  const progress = stats.hasScore ? getFaixaProgress(stats.acertos) : null;
                  const natSubSum =
                    area.key === 'naturezas'
                      ? sumNaturezasBreakdown(draft.subareasNaturezas)
                      : 0;

                  return (
                    <div
                      key={area.key}
                      className={`rounded-3xl border bg-white p-4 shadow-soft transition-colors sm:p-5 ${
                        stats.hasScore && !stats.isComplete
                          ? 'border-[#FFB7B2]'
                          : stats.hasScore && stats.isComplete
                            ? 'border-[#C6D8C6]'
                            : 'border-stone-200/70'
                      }`}
                    >
                      {/* Top row: Area + Score + Faixa */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold ${area.surfaceClass} ${area.accentTextClass}`}
                          >
                            {area.shortLabel}
                          </span>
                          <div>
                            <h3 className="text-sm font-medium text-[#292524]">{area.label}</h3>
                            <p className="text-[11px] text-[#78716C]">{area.subtitle}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={45}
                              step={1}
                              value={draft.score}
                              onChange={(e) => handleScoreChange(area.key, e.target.value)}
                              placeholder="—"
                              aria-label={`Acertos em ${area.label} (0 a 45)`}
                              className="h-10 w-20 rounded-2xl border border-stone-200 bg-[#FDFCF8] px-2.5 text-center text-base font-medium tabular-nums text-[#292524] placeholder:text-stone-300 focus:border-[#FFB7B2] focus:outline-none"
                            />
                            <span className="text-xs tabular-nums text-[#78716C]">/ 45</span>
                          </div>

                          {progress ? (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${progress.current.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${progress.current.dotClass}`}
                              />
                              {progress.current.shortLabel}
                            </span>
                          ) : (
                            <span className="text-[11px] text-stone-400">Opcional</span>
                          )}
                        </div>
                      </div>

                      {/* Belt mini progress bar */}
                      {progress && (
                        <div className="mt-3">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${progress.current.barClass}`}
                              style={{ width: `${progress.progressPercent}%` }}
                            />
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#78716C]">
                            <span>
                              <span className="font-medium text-[#292524]">
                                {progress.current.label}
                              </span>
                              {progress.next
                                ? ` · faltam ${progress.pointsToNext} para ${progress.next.label}`
                                : ' · nível máximo alcançado'}
                            </span>
                            <span className="font-medium tabular-nums text-[#292524]">
                              {stats.totalErros} erro{stats.totalErros === 1 ? '' : 's'} (45 −{' '}
                              {stats.acertos})
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Mandatory Error Distribution */}
                      {stats.hasScore && (
                        <div className="mt-4 space-y-3 rounded-2xl bg-[#FDFCF8] p-3.5 ring-1 ring-stone-200/60">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-medium text-[#292524]">
                              Distribua os {stats.totalErros} erro
                              {stats.totalErros === 1 ? '' : 's'} desta área
                            </p>

                            {stats.totalErros === 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#E8EFE8] px-2.5 py-0.5 text-[11px] font-medium text-[#2F4A32]">
                                <Check className="h-3 w-3" />
                                Gabaritou! Sem erros para detalhar
                              </span>
                            ) : stats.remaining === 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#E8EFE8] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[#2F4A32]">
                                <Check className="h-3 w-3" />
                                Todos os {stats.totalErros} erros detalhados ✓
                              </span>
                            ) : stats.remaining > 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFE4E1]/85 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[#7C3E3B]">
                                Faltam {stats.remaining} erro{stats.remaining === 1 ? '' : 's'} para
                                detalhar
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFE4E1] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[#7C3E3B]">
                                Passou {Math.abs(stats.remaining)} erro
                                {Math.abs(stats.remaining) === 1 ? '' : 's'} — ajuste a soma
                              </span>
                            )}
                          </div>

                          {stats.totalErros > 0 && (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {SIMULADO_ERRO_CATEGORIAS.map((cat) => {
                                const val = draft.erros[cat.key];
                                return (
                                  <div
                                    key={cat.key}
                                    className="flex items-center justify-between gap-2 rounded-2xl bg-white px-3 py-2 ring-1 ring-stone-200/70"
                                  >
                                    <div className="min-w-0">
                                      <p className="flex items-center gap-1.5 text-xs font-medium text-[#292524]">
                                        <span
                                          className="h-2 w-2 shrink-0 rounded-full"
                                          style={{ backgroundColor: cat.hex }}
                                        />
                                        <span className="truncate">{cat.label}</span>
                                      </p>
                                      <p className="truncate text-[10px] text-[#78716C]">
                                        {cat.description}
                                      </p>
                                    </div>

                                    <div className="flex shrink-0 items-center gap-1">
                                      <button
                                        type="button"
                                        aria-label={`Diminuir ${cat.label} em ${area.label}`}
                                        disabled={val <= 0}
                                        onClick={() => handleErroStep(area.key, cat.key, -1)}
                                        className="flex h-7 w-7 items-center justify-center rounded-full bg-stone-100 text-[#292524] transition-colors hover:bg-stone-200 disabled:opacity-40"
                                      >
                                        <Minus className="h-3 w-3" />
                                      </button>
                                      <input
                                        type="number"
                                        inputMode="numeric"
                                        min={0}
                                        max={stats.totalErros}
                                        value={val}
                                        aria-label={`${cat.label} em ${area.label}`}
                                        onChange={(e) =>
                                          handleErroInput(area.key, cat.key, e.target.value)
                                        }
                                        className="h-7 w-10 rounded-xl border border-stone-200 bg-[#FDFCF8] text-center text-xs font-medium tabular-nums text-[#292524] focus:border-[#FFB7B2] focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        aria-label={`Aumentar ${cat.label} em ${area.label}`}
                                        disabled={val >= stats.totalErros}
                                        onClick={() => handleErroStep(area.key, cat.key, 1)}
                                        className="flex h-7 w-7 items-center justify-center rounded-full bg-stone-100 text-[#292524] transition-colors hover:bg-stone-200 disabled:opacity-40"
                                      >
                                        <Plus className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Optional Naturezas subdivision */}
                          {area.key === 'naturezas' && stats.totalErros > 0 && (
                            <div className="rounded-2xl bg-[#E8EFE8]/45 p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[11px] font-medium text-[#2F4A32]">
                                  Subdivisão em Naturezas (opcional)
                                </p>
                                <span
                                  className={`text-[10px] tabular-nums ${
                                    natSubSum > stats.totalErros
                                      ? 'font-medium text-[#7C3E3B]'
                                      : 'text-[#3F513F]'
                                  }`}
                                >
                                  {natSubSum}/{stats.totalErros} atribuídos
                                  {natSubSum > stats.totalErros ? ' (acima do total)' : ''}
                                </span>
                              </div>
                              <div className="mt-2 grid grid-cols-3 gap-2">
                                {NATUREZAS_SUBAREAS.map((sub) => {
                                  const subVal = draft.subareasNaturezas[sub.key];
                                  return (
                                    <div
                                      key={sub.key}
                                      className="flex flex-col items-center rounded-2xl bg-white px-2 py-2 ring-1 ring-[#C6D8C6]/70"
                                    >
                                      <span className="text-[11px] font-medium text-[#292524]">
                                        {sub.label}
                                      </span>
                                      <div className="mt-1.5 flex items-center gap-1">
                                        <button
                                          type="button"
                                          aria-label={`Diminuir erros de ${sub.label}`}
                                          disabled={subVal <= 0}
                                          onClick={() =>
                                            handleNaturezasSubChange(sub.key, subVal - 1)
                                          }
                                          className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-100 text-[#292524] hover:bg-stone-200 disabled:opacity-40"
                                        >
                                          <Minus className="h-2.5 w-2.5" />
                                        </button>
                                        <input
                                          type="number"
                                          inputMode="numeric"
                                          min={0}
                                          max={45}
                                          value={subVal}
                                          aria-label={`Erros de ${sub.label}`}
                                          onChange={(e) =>
                                            handleNaturezasSubChange(sub.key, e.target.value)
                                          }
                                          className="h-6 w-9 rounded-lg border border-stone-200 bg-[#FDFCF8] text-center text-xs font-medium tabular-nums text-[#292524] focus:border-[#FFB7B2] focus:outline-none"
                                        />
                                        <button
                                          type="button"
                                          aria-label={`Aumentar erros de ${sub.label}`}
                                          onClick={() =>
                                            handleNaturezasSubChange(sub.key, subVal + 1)
                                          }
                                          className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-100 text-[#292524] hover:bg-stone-200"
                                        >
                                          <Plus className="h-2.5 w-2.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Short weekly review observation per area */}
                          <div>
                            <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-[#78716C]">
                              <span>O que revisar em {area.label} nesta semana (opcional)</span>
                              <span className="tabular-nums text-stone-400">
                                {draft.observacaoErros.length}/{SCHEMA_LIMITS.observacaoErrosMax}
                              </span>
                            </label>
                            <input
                              type="text"
                              maxLength={SCHEMA_LIMITS.observacaoErrosMax}
                              value={draft.observacaoErros}
                              onChange={(e) => handleObsChange(area.key, e.target.value)}
                              placeholder="Ex.: Refazer logaritmo e prestar atenção na unidade de medida..."
                              className="h-9 w-full rounded-2xl border border-stone-200 bg-white px-3.5 text-xs text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
                            />
                          </div>
                        </div>
                      )}

                      {/* Mentora feedback per area */}
                      {isMentora && stats.hasScore && (
                        <div className="mt-3 border-t border-stone-100 pt-3">
                          <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[#78716C]">
                            <MessageSquare className="h-3 w-3" />
                            Feedback da mentora em {area.label} (opcional)
                          </label>
                          <textarea
                            rows={2}
                            maxLength={SCHEMA_LIMITS.areaFeedbackMax}
                            value={draft.feedback}
                            onChange={(e) => handleFeedbackChange(area.key, e.target.value)}
                            placeholder={`Observação para ${area.label}...`}
                            className="w-full resize-none rounded-2xl border border-stone-200 bg-[#FDFCF8] px-3 py-2 text-xs leading-relaxed text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Optional Gabarito / Prova Photo (LOCKED until all errors are distributed) */}
            <div className="rounded-3xl border border-stone-200/70 bg-white p-4 shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[#292524]">
                    {validation.canSubmit ? (
                      <Camera className="h-3.5 w-3.5 text-[#5F8762]" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-[#D97872]" />
                    )}
                    Foto do gabarito ou caderno (opcional)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#78716C]">
                    {validation.canSubmit
                      ? 'Liberado! Envie JPG, PNG ou WebP (compactada automaticamente).'
                      : 'Bloqueado até que todos os erros das áreas preenchidas sejam detalhados.'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={!validation.canSubmit || uploadingFoto}
                    onChange={handlePhotoSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={!validation.canSubmit || uploadingFoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-stone-200 bg-[#FDFCF8] px-4 text-xs font-medium text-[#292524] transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {uploadingFoto ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : validation.canSubmit ? (
                      <Camera className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    {fotoGabaritoDataUrl && !fotoRemoved ? 'Trocar foto' : 'Anexar foto'}
                  </button>

                  {fotoGabaritoDataUrl && !fotoRemoved && (
                    <button
                      type="button"
                      onClick={() => {
                        setFotoGabaritoDataUrl(undefined);
                        setFotoRemoved(true);
                      }}
                      aria-label="Remover foto do gabarito"
                      className="flex h-9 w-9 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-[#FFE4E1]/70 hover:text-[#7C3E3B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {fotoGabaritoDataUrl && !fotoRemoved && (
                <div className="mt-3 overflow-hidden rounded-2xl bg-[#FDFCF8] ring-1 ring-stone-200/70">
                  <img
                    src={fotoGabaritoDataUrl}
                    alt="Prévia do gabarito anexado"
                    className="max-h-48 w-full object-contain"
                  />
                </div>
              )}
            </div>

            {/* Mentora weekly overall feedback */}
            {isMentora && (
              <div className="rounded-3xl bg-[#E8EFE8]/50 p-4">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#3F513F]">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Feedback geral da semana (visível para o aluno)
                </label>
                <textarea
                  rows={3}
                  maxLength={SCHEMA_LIMITS.feedbackGeralMax}
                  value={feedbackGeral}
                  onChange={(e) => setFeedbackGeral(e.target.value)}
                  placeholder="Destaque evoluções, pontos de atenção e o foco para o próximo simulado..."
                  className="w-full resize-none rounded-2xl border border-[#C6D8C6]/70 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Sticky Footer with real-time error distribution lock indicator */}
          <div className="flex flex-col gap-3 border-t border-stone-200/70 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div className="text-xs">
              {validation.filledVisibleCount === 0 ? (
                <span className="text-[#78716C]">
                  Preencha ao menos uma área (0–45) para começar.
                </span>
              ) : validation.canSubmit ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8EFE8] px-3 py-1 font-medium text-[#2F4A32]">
                  <Check className="h-3.5 w-3.5" />
                  {validation.totalRequiredErros === 0
                    ? 'Sem erros para detalhar ✓'
                    : `Todos os ${validation.totalRequiredErros} erros detalhados ✓`}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFE4E1]/90 px-3 py-1 font-medium text-[#7C3E3B]">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  {validation.remainingTotal > 0
                    ? `Faltam ${validation.remainingTotal} erro${validation.remainingTotal === 1 ? '' : 's'} para detalhar (${validation.incompleteLabels.join(', ')})`
                    : `Ajuste a soma em ${validation.incompleteLabels.join(', ')}`}
                </span>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="h-10 rounded-full px-5 text-sm font-medium text-[#78716C] transition-colors hover:bg-stone-100 hover:text-[#292524] disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || uploadingFoto || !validation.canSubmit}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[#292524] px-6 text-sm font-medium text-white shadow-soft transition-colors hover:bg-stone-700 disabled:cursor-not-allowed disabled:bg-stone-300"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingRecord ? 'Salvar alterações' : 'Salvar simulado'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
