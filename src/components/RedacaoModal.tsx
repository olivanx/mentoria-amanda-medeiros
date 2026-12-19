import { useEffect, useState } from 'react';
import { Calendar, Feather, Loader2, MessageSquare, X } from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type RedacaoRegistro,
  type RedacaoSaveInput,
  type UserRole,
} from '../types';
import { getIsoWeekRef, getTodayIsoDate } from '../utils/faixas';
import { COMPETENCIAS_ENEM } from '../utils/charts';

interface RedacaoModalProps {
  open: boolean;
  actorRole: UserRole;
  editingRecord: RedacaoRegistro | null;
  onClose: () => void;
  onSave: (input: RedacaoSaveInput, existingRecord: RedacaoRegistro | null) => Promise<void>;
}

type CompKey = 'c1' | 'c2' | 'c3' | 'c4' | 'c5';

export function RedacaoModal({
  open,
  actorRole,
  editingRecord,
  onClose,
  onSave,
}: RedacaoModalProps) {
  const [tema, setTema] = useState('');
  const [dataAplicacao, setDataAplicacao] = useState(getTodayIsoDate());
  const [semanaRef, setSemanaRef] = useState(getIsoWeekRef(getTodayIsoDate()));
  const [scores, setScores] = useState<Record<CompKey, string>>({
    c1: '',
    c2: '',
    c3: '',
    c4: '',
    c5: '',
  });
  const [feedbackMentora, setFeedbackMentora] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingRecord) {
      setTema(editingRecord.tema);
      setDataAplicacao(editingRecord.dataAplicacao);
      setSemanaRef(editingRecord.semanaRef);
      setScores({
        c1: String(editingRecord.c1),
        c2: String(editingRecord.c2),
        c3: String(editingRecord.c3),
        c4: String(editingRecord.c4),
        c5: String(editingRecord.c5),
      });
      setFeedbackMentora(editingRecord.feedbackMentora ?? '');
    } else {
      const today = getTodayIsoDate();
      setTema('');
      setDataAplicacao(today);
      setSemanaRef(getIsoWeekRef(today));
      setScores({ c1: '', c2: '', c3: '', c4: '', c5: '' });
      setFeedbackMentora('');
    }
  }, [open, editingRecord]);

  if (!open) return null;

  const isMentora = actorRole === 'mentora';

  const handleDateChange = (nextDate: string) => {
    setDataAplicacao(nextDate);
    if (!editingRecord && SCHEMA_LIMITS.datePattern.test(nextDate)) {
      setSemanaRef(getIsoWeekRef(nextDate));
    }
  };

  const handleScoreChange = (key: CompKey, raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    if (cleaned === '') {
      setScores((prev) => ({ ...prev, [key]: '' }));
      return;
    }
    const num = Math.min(SCHEMA_LIMITS.competenciaMax, Number(cleaned));
    setScores((prev) => ({ ...prev, [key]: String(num) }));
  };

  const parsedTotal = (['c1', 'c2', 'c3', 'c4', 'c5'] as CompKey[]).reduce((acc, k) => {
    const val = Number(scores[k]);
    return acc + (scores[k] !== '' && Number.isFinite(val) ? val : 0);
  }, 0);
  const allFilled = (['c1', 'c2', 'c3', 'c4', 'c5'] as CompKey[]).every(
    (k) => scores[k].trim() !== '',
  );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!tema.trim()) {
      setError('Informe o tema da redação.');
      return;
    }
    if (!SCHEMA_LIMITS.datePattern.test(dataAplicacao)) {
      setError('Informe uma data válida.');
      return;
    }
    if (!allFilled) {
      setError('Preencha todas as 5 competências (0 a 200 cada).');
      return;
    }

    const nums = {
      c1: Number(scores.c1),
      c2: Number(scores.c2),
      c3: Number(scores.c3),
      c4: Number(scores.c4),
      c5: Number(scores.c5),
    };

    for (const [k, v] of Object.entries(nums)) {
      if (!Number.isInteger(v) || v < 0 || v > 200) {
        setError(`Valor inválido para ${k.toUpperCase()}. Informe um inteiro entre 0 e 200.`);
        return;
      }
    }

    setSaving(true);
    try {
      await onSave(
        {
          tema: tema.trim(),
          dataAplicacao,
          semanaRef: semanaRef.trim() || getIsoWeekRef(dataAplicacao),
          ...nums,
          ...(isMentora ? { feedbackMentora: feedbackMentora.trim() } : {}),
        },
        editingRecord,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar esta redação agora.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/30 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="redacao-modal-title"
    >
      <div className="glass-modal relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[2.25rem]">
        <div className="flex items-start justify-between gap-4 border-b border-stone-200/70 bg-white px-6 py-5 sm:px-8">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
              <Feather className="h-3.5 w-3.5 text-[#D97872]" />
              Redação ENEM · Nota automática (0–1000)
            </p>
            <h2
              id="redacao-modal-title"
              className="mt-1 text-xl font-medium tracking-tight text-[#292524] sm:text-2xl"
            >
              {editingRecord ? 'Editar redação' : 'Adicionar redação'}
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

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-6 sm:px-8">
            {error && (
              <p
                role="alert"
                className="rounded-2xl bg-[#FFE4E1]/80 px-4 py-3 text-sm text-[#7C3E3B]"
              >
                {error}
              </p>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#78716C]">
                Tema da redação
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.temaRedacaoMax}
                value={tema}
                onChange={(e) => setTema(e.target.value)}
                placeholder="Ex.: Desafios para a valorização da saúde mental entre jovens no Brasil"
                className="h-11 w-full rounded-2xl border border-stone-200 bg-white px-4 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
                  <Calendar className="h-3.5 w-3.5" />
                  Data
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
                  onChange={(e) => setSemanaRef(e.target.value)}
                  placeholder="2026-W51"
                  className="h-11 w-full rounded-2xl border border-stone-200 bg-white px-3.5 text-sm text-[#292524] focus:border-[#FFB7B2] focus:outline-none"
                />
              </div>
            </div>

            {/* Automatic live total banner */}
            <div className="flex items-center justify-between rounded-3xl bg-[#EFEDF4] px-5 py-4">
              <div>
                <p className="text-xs font-medium text-[#4E4661]">Nota geral calculada</p>
                <p className="text-[11px] text-[#574E6B]">Soma automática de C1 + C2 + C3 + C4 + C5</p>
              </div>
              <p className="text-3xl font-medium tracking-tight tabular-nums text-[#292524]">
                {parsedTotal}
                <span className="ml-1 text-sm font-normal text-[#574E6B]">/1000</span>
              </p>
            </div>

            {/* 5 mandatory competency score inputs */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {COMPETENCIAS_ENEM.map((comp) => {
                const rawVal = scores[comp.key];
                const num = rawVal !== '' ? Number(rawVal) : 0;
                const pct = Math.min(100, Math.round((num / 200) * 100));
                return (
                  <div
                    key={comp.key}
                    className={`rounded-3xl bg-white p-4 shadow-soft ring-1 ring-stone-200/70 ${
                      comp.key === 'c5' ? 'sm:col-span-2' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#292524]">
                          {comp.label} <span className="font-normal text-stone-400">(0–200)</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#78716C]">{comp.hint}</p>
                      </div>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={200}
                        step={20}
                        required
                        value={rawVal}
                        onChange={(e) => handleScoreChange(comp.key, e.target.value)}
                        placeholder="0"
                        aria-label={`${comp.label} (0 a 200)`}
                        className="h-10 w-20 shrink-0 rounded-2xl border border-stone-200 bg-[#FDFCF8] px-2 text-center text-base font-medium tabular-nums text-[#292524] focus:border-[#FFB7B2] focus:outline-none"
                      />
                    </div>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-[#FFB7B2] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {isMentora && (
              <div className="rounded-3xl bg-[#E8EFE8]/50 p-4">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#2F4A32]">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Feedback da mentora (visível para o aluno)
                </label>
                <textarea
                  rows={3}
                  maxLength={SCHEMA_LIMITS.feedbackMentoraMax}
                  value={feedbackMentora}
                  onChange={(e) => setFeedbackMentora(e.target.value)}
                  placeholder="Elogios, pontos para lapidar e sugestão de repertório ou conectivo..."
                  className="w-full resize-none rounded-2xl border border-[#C6D8C6]/80 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-stone-200/70 bg-white px-6 py-4 sm:px-8">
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
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#292524] px-6 text-sm font-medium text-white shadow-soft transition-colors hover:bg-stone-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingRecord ? 'Salvar alterações' : 'Salvar redação'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
