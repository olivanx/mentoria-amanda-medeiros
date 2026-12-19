import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { SCHEMA_LIMITS, type Mentorado, type MentoradoInput } from '../types';

interface MentoradoModalProps {
  open: boolean;
  editingMentorado: Mentorado | null;
  onClose: () => void;
  onSave: (
    input: MentoradoInput,
    options: { editingId?: string; seedStarter: boolean },
  ) => Promise<void>;
}

export function MentoradoModal({
  open,
  editingMentorado,
  onClose,
  onSave,
}: MentoradoModalProps) {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [meta, setMeta] = useState('');
  const [focoSemanal, setFocoSemanal] = useState('');
  const [status, setStatus] = useState<'ativo' | 'pausado'>('ativo');
  const [seedStarter, setSeedStarter] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingMentorado) {
      setNome(editingMentorado.nome);
      setEmail(editingMentorado.email);
      setMeta(editingMentorado.meta || '');
      setFocoSemanal(editingMentorado.focoSemanal || '');
      setStatus(editingMentorado.status);
      setSeedStarter(false);
    } else {
      setNome('');
      setEmail('');
      setMeta('');
      setFocoSemanal('');
      setStatus('ativo');
      setSeedStarter(true);
    }
    setError('');
  }, [open, editingMentorado]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    if (nome.trim().length < 2) {
      setError('Informe o nome do mentorado.');
      return;
    }
    if (!email.trim().includes('@')) {
      setError('Informe um e-mail válido para vincular a conta do aluno.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          nome: nome.trim().slice(0, SCHEMA_LIMITS.displayNameMax),
          email: email.trim().toLowerCase().slice(0, SCHEMA_LIMITS.emailMax),
          meta: meta.trim().slice(0, SCHEMA_LIMITS.metaMax),
          focoSemanal: focoSemanal.trim().slice(0, SCHEMA_LIMITS.focoSemanalMax),
          status,
        },
        {
          editingId: editingMentorado?.id,
          seedStarter: !editingMentorado && seedStarter,
        },
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não conseguimos salvar este aluno agora.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mentorado-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/30 px-4 py-8 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="glass-modal relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[2.5rem] p-7 sm:p-9">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar formulário de aluno"
          className="absolute top-5 right-5 flex h-10 w-10 items-center justify-center rounded-full text-[#78716C] transition-colors hover:bg-stone-200/60 hover:text-[#292524]"
        >
          <X className="h-5 w-5" />
        </button>

        <h2
          id="mentorado-modal-title"
          className="pr-10 text-2xl font-medium tracking-tight text-[#292524]"
        >
          {editingMentorado ? 'Editar mentorado' : 'Novo mentorado'}
        </h2>
        <p className="mt-1 text-sm text-[#78716C]">
          Quando o aluno entrar com este e-mail, verá automaticamente apenas o próprio cronograma.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="m-nome" className="mb-1.5 block pl-3 text-xs font-medium text-[#78716C]">
              Nome do aluno
            </label>
            <input
              id="m-nome"
              type="text"
              maxLength={SCHEMA_LIMITS.displayNameMax}
              value={nome}
              onChange={(event) => setNome(event.target.value)}
              placeholder="Ex.: Clara Ribeiro"
              className="h-11 w-full rounded-full border border-stone-200/80 bg-white px-4 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
            />
          </div>

          <div>
            <label htmlFor="m-email" className="mb-1.5 block pl-3 text-xs font-medium text-[#78716C]">
              E-mail de acesso do aluno
            </label>
            <input
              id="m-email"
              type="email"
              maxLength={SCHEMA_LIMITS.emailMax}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="aluno@email.com"
              className="h-11 w-full rounded-full border border-stone-200/80 bg-white px-4 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
            />
          </div>

          <div>
            <label htmlFor="m-meta" className="mb-1.5 block pl-3 text-xs font-medium text-[#78716C]">
              Objetivo (opcional)
            </label>
            <input
              id="m-meta"
              type="text"
              maxLength={SCHEMA_LIMITS.metaMax}
              value={meta}
              onChange={(event) => setMeta(event.target.value)}
              placeholder="Ex.: Medicina UFC · ENEM"
              className="h-11 w-full rounded-full border border-stone-200/80 bg-white px-4 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
            />
          </div>

          <div>
            <label htmlFor="m-foco" className="mb-1.5 block pl-3 text-xs font-medium text-[#78716C]">
              Recado da semana (opcional)
            </label>
            <textarea
              id="m-foco"
              rows={2}
              maxLength={SCHEMA_LIMITS.focoSemanalMax}
              value={focoSemanal}
              onChange={(event) => setFocoSemanal(event.target.value)}
              placeholder="Ex.: Priorize questões de natureza com correção calma."
              className="w-full resize-none rounded-3xl border border-stone-200/80 bg-white px-4 py-3 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
            />
          </div>

          <div>
            <span className="mb-2 block pl-3 text-xs font-medium text-[#78716C]">Status</span>
            <div className="grid grid-cols-2 gap-2 rounded-full bg-stone-100 p-1">
              {(['ativo', 'pausado'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setStatus(item)}
                  className={`h-9 rounded-full text-xs font-medium capitalize transition-all ${
                    status === item
                      ? 'bg-white text-[#292524] shadow-soft'
                      : 'text-[#78716C] hover:text-[#292524]'
                  }`}
                >
                  {item === 'ativo' ? 'Ativo' : 'Pausado'}
                </button>
              ))}
            </div>
          </div>

          {!editingMentorado && (
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-[#E8EFE8]/55 px-4 py-3 text-xs text-[#292524]">
              <input
                type="checkbox"
                checked={seedStarter}
                onChange={(event) => setSeedStarter(event.target.checked)}
                className="h-4 w-4 accent-[#292524]"
              />
              <span>Já iniciar com a semana modelo equilibrada (segunda a domingo)</span>
            </label>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-2xl bg-[#FFE4E1]/70 px-4 py-3 text-xs leading-relaxed text-[#7C3E3B]"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-full border border-stone-200 bg-white px-6 text-sm font-medium text-[#78716C] hover:text-[#292524]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#292524] px-7 text-sm font-medium text-white transition-transform hover:scale-[1.02] disabled:opacity-70"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? 'Salvando...' : editingMentorado ? 'Salvar aluno' : 'Vincular aluno'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
