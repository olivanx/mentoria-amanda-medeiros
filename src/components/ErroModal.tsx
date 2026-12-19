import { useEffect, useState } from 'react';
import { AlertCircle, Calendar, Loader2, MessageSquare, X } from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type EnemAreaKey,
  type ErroRegistro,
  type ErroSaveInput,
  type NaturezasSubareaKey,
  type TipoErroKey,
  type UserRole,
} from '../types';
import { ENEM_AREAS, getIsoWeekRef, getTodayIsoDate } from '../utils/faixas';
import { NATUREZAS_SUBAREAS, TIPOS_ERRO } from '../utils/charts';

interface ErroModalProps {
  open: boolean;
  actorRole: UserRole;
  editingRecord: ErroRegistro | null;
  defaultArea?: EnemAreaKey;
  defaultSubarea?: NaturezasSubareaKey;
  onClose: () => void;
  onSave: (input: ErroSaveInput, existingRecord: ErroRegistro | null) => Promise<void>;
}

export function ErroModal({
  open,
  actorRole,
  editingRecord,
  defaultArea = 'matematica',
  defaultSubarea = 'biologia',
  onClose,
  onSave,
}: ErroModalProps) {
  const [dataAplicacao, setDataAplicacao] = useState(getTodayIsoDate());
  const [semanaRef, setSemanaRef] = useState(getIsoWeekRef(getTodayIsoDate()));
  const [area, setArea] = useState<EnemAreaKey>(defaultArea);
  const [subareaNaturezas, setSubareaNaturezas] = useState<NaturezasSubareaKey>(defaultSubarea);
  const [tipoErro, setTipoErro] = useState<TipoErroKey>('conteudo');
  const [assunto, setAssunto] = useState('');
  const [anotacao, setAnotacao] = useState('');
  const [revisado, setRevisado] = useState(false);
  const [feedbackMentora, setFeedbackMentora] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingRecord) {
      setDataAplicacao(editingRecord.dataAplicacao);
      setSemanaRef(editingRecord.semanaRef);
      setArea(editingRecord.area);
      setSubareaNaturezas(editingRecord.subareaNaturezas ?? 'biologia');
      setTipoErro(editingRecord.tipoErro);
      setAssunto(editingRecord.assunto);
      setAnotacao(editingRecord.anotacao);
      setRevisado(Boolean(editingRecord.revisado));
      setFeedbackMentora(editingRecord.feedbackMentora ?? '');
    } else {
      const today = getTodayIsoDate();
      setDataAplicacao(today);
      setSemanaRef(getIsoWeekRef(today));
      setArea(defaultArea);
      setSubareaNaturezas(defaultSubarea);
      setTipoErro('conteudo');
      setAssunto('');
      setAnotacao('');
      setRevisado(false);
      setFeedbackMentora('');
    }
  }, [open, editingRecord, defaultArea, defaultSubarea]);

  if (!open) return null;

  const isMentora = actorRole === 'mentora';

  const handleDateChange = (nextDate: string) => {
    setDataAplicacao(nextDate);
    if (!editingRecord && SCHEMA_LIMITS.datePattern.test(nextDate)) {
      setSemanaRef(getIsoWeekRef(nextDate));
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!assunto.trim()) {
      setError('Informe o assunto ou tópico da questão.');
      return;
    }
    if (!SCHEMA_LIMITS.datePattern.test(dataAplicacao)) {
      setError('Escolha uma data válida.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          dataAplicacao,
          semanaRef: semanaRef.trim() || getIsoWeekRef(dataAplicacao),
          area,
          ...(area === 'naturezas' ? { subareaNaturezas } : {}),
          tipoErro,
          assunto: assunto.trim(),
          anotacao: anotacao.trim(),
          revisado,
          ...(isMentora ? { feedbackMentora: feedbackMentora.trim() } : {}),
        },
        editingRecord,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar este registro de erro agora.',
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
      aria-labelledby="erro-modal-title"
    >
      <div className="glass-modal relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-[2.25rem]">
        <div className="flex items-start justify-between gap-4 border-b border-stone-200/70 bg-white px-6 py-5 sm:px-8">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
              <AlertCircle className="h-3.5 w-3.5 text-[#D97872]" />
              Revisão de Erros
            </p>
            <h2
              id="erro-modal-title"
              className="mt-1 text-xl font-medium tracking-tight text-[#292524] sm:text-2xl"
            >
              {editingRecord ? 'Editar erro registrado' : 'Registrar erro do simulado'}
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

            {/* Date & week */}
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

            {/* Area selector */}
            <div>
              <p className="mb-2 text-xs font-medium text-[#78716C]">Área do ENEM</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ENEM_AREAS.map((item) => {
                  const active = area === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setArea(item.key)}
                      className={`h-10 rounded-full px-3 text-xs font-medium transition-all ${
                        active
                          ? 'bg-[#292524] text-white shadow-soft'
                          : 'bg-white text-[#78716C] ring-1 ring-stone-200/80 hover:text-[#292524]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mandatory Naturezas subarea selector */}
            {area === 'naturezas' && (
              <div className="rounded-3xl bg-[#E8EFE8]/45 p-4">
                <p className="mb-2 text-xs font-medium text-[#2F4A32]">
                  Subárea de Naturezas (obrigatória)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {NATUREZAS_SUBAREAS.map((sub) => {
                    const active = subareaNaturezas === sub.key;
                    return (
                      <button
                        key={sub.key}
                        type="button"
                        onClick={() => setSubareaNaturezas(sub.key)}
                        className={`h-10 rounded-full px-3 text-xs font-medium transition-all ${
                          active
                            ? 'bg-[#292524] text-white shadow-soft'
                            : 'bg-white text-[#292524] ring-1 ring-[#C6D8C6] hover:bg-stone-50'
                        }`}
                      >
                        {sub.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4 error categories */}
            <div>
              <p className="mb-2 text-xs font-medium text-[#78716C]">Tipo de erro</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {TIPOS_ERRO.map((tipo) => {
                  const active = tipoErro === tipo.key;
                  return (
                    <button
                      key={tipo.key}
                      type="button"
                      onClick={() => setTipoErro(tipo.key)}
                      className={`rounded-2xl border p-3 text-left transition-all ${
                        active
                          ? 'border-[#292524] bg-white ring-1 ring-[#292524]'
                          : 'border-stone-200/80 bg-white hover:border-stone-300'
                      }`}
                    >
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${tipo.badgeClass}`}
                      >
                        {tipo.shortLabel}
                      </span>
                      <p className="mt-1.5 text-[11px] leading-snug text-[#78716C]">
                        {tipo.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Topic / subject */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#78716C]">
                Assunto / tópico da questão
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.assuntoErroMax}
                value={assunto}
                onChange={(e) => setAssunto(e.target.value)}
                placeholder="Ex.: Probabilidade condicional, Estequiometria, Crase..."
                className="h-11 w-full rounded-2xl border border-stone-200 bg-white px-4 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
              />
            </div>

            {/* Brief review note */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#78716C]">
                Como revisar (breve anotação)
              </label>
              <textarea
                rows={3}
                maxLength={SCHEMA_LIMITS.anotacaoErroMax}
                value={anotacao}
                onChange={(e) => setAnotacao(e.target.value)}
                placeholder="O que causou o erro e qual passo evita repetir na próxima prova..."
                className="w-full resize-none rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm leading-relaxed text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
              />
            </div>

            {/* Reviewed status toggle */}
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-soft">
              <input
                type="checkbox"
                checked={revisado}
                onChange={(e) => setRevisado(e.target.checked)}
                className="h-4 w-4 accent-[#292524]"
              />
              <span className="text-sm text-[#292524]">
                Marcar este erro como <strong className="font-medium">revisado</strong>
              </span>
            </label>

            {/* Mentora comment */}
            {isMentora && (
              <div className="rounded-3xl bg-[#EFEDF4]/80 p-4">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#4E4661]">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Comentário da mentora (visível para o aluno)
                </label>
                <textarea
                  rows={2}
                  maxLength={SCHEMA_LIMITS.feedbackMentoraMax}
                  value={feedbackMentora}
                  onChange={(e) => setFeedbackMentora(e.target.value)}
                  placeholder="Dica direta para destravar esse tópico..."
                  className="w-full resize-none rounded-2xl border border-[#DDD7EA] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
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
              {editingRecord ? 'Salvar alterações' : 'Registrar erro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
