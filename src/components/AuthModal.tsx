import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import {
  registerWithEmail,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  translateAuthError,
} from '../services/authService';

export type AuthMode = 'login' | 'signup' | 'reset';

interface AuthModalProps {
  open: boolean;
  initialMode?: AuthMode;
  onClose: () => void;
  onAuthenticated: () => void;
}

const inputClassName =
  'w-full rounded-full border border-stone-200/80 bg-white px-5 py-2.5 text-base/5 text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1] sm:h-12 sm:text-sm';

export function AuthModal({
  open,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const overlayRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');
      setFeedback('');
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    const overlay = overlayRef.current;
    const viewport = window.visualViewport;
    if (!open || !overlay || !viewport) return;

    const syncViewport = () => {
      overlay.style.top = `${viewport.offsetTop}px`;
      overlay.style.height = `${viewport.height}px`;
    };
    const handleViewportResize = () => {
      syncViewport();
      const field = document.activeElement;
      if (field instanceof HTMLInputElement && fieldsRef.current?.contains(field)) {
        field.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
    };

    syncViewport();
    viewport.addEventListener('resize', handleViewportResize);
    viewport.addEventListener('scroll', syncViewport);
    return () => {
      viewport.removeEventListener('resize', handleViewportResize);
      viewport.removeEventListener('scroll', syncViewport);
    };
  }, [open]);

  useEffect(() => {
    if (!error && !feedback) return;
    fieldsRef.current
      ?.querySelector('[role="alert"], [role="status"]')
      ?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [error, feedback]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setFeedback('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Informe um e-mail válido para continuar.');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setError('Sua senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    if (mode === 'signup' && name.trim().length < 2) {
      setError('Como podemos te chamar? Informe seu nome.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(trimmedEmail, password);
        onAuthenticated();
      } else if (mode === 'signup') {
        await registerWithEmail(name, trimmedEmail, password);
        setFeedback(
          'Conta criada! Enviamos um link de confirmação para o seu e-mail antes de salvar seus blocos.',
        );
        onAuthenticated();
      } else {
        await requestPasswordReset(trimmedEmail);
        setFeedback('Pronto! Se este e-mail estiver cadastrado, você receberá um link para redefinir a senha.');
      }
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setFeedback('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      onAuthenticated();
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setFeedback('');
  };

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-x-0 top-0 z-50 flex h-dvh flex-col items-center justify-center bg-[#292524]/30 px-4 py-2 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="glass-modal flex max-h-[90dvh] min-h-0 w-full max-w-md flex-col rounded-[2.5rem] p-5 sm:p-6"
      >
        <div className="relative mb-2 flex shrink-0 items-center justify-center sm:mb-3">
          <div className="flex size-9 items-center justify-center rounded-2xl bg-[#292524] shadow-soft sm:size-12">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FFB7B2]" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de acesso"
            className="absolute right-0 top-0 flex size-10 items-center justify-center rounded-full text-[#78716C] transition-colors hover:bg-stone-200/60 hover:text-[#292524]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div ref={fieldsRef} className="-mx-1 min-h-0 space-y-3 overflow-y-auto overscroll-contain px-1 pb-0.5 sm:space-y-4">
          <div className="text-center">
            <h2
              id="auth-modal-title"
              className="text-xl font-medium tracking-tight text-[#292524] sm:text-2xl"
            >
              {mode === 'login' && 'Entrar na área do aluno'}
              {mode === 'signup' && 'Criar seu acesso'}
              {mode === 'reset' && 'Recuperar senha'}
            </h2>
            <p className="mt-1 text-xs/4 text-[#78716C] sm:text-sm">
              {mode === 'login' && 'Seu cronograma de segunda a domingo te espera aqui.'}
              {mode === 'signup' && 'Prepare sua rotina em um espaço calmo e só seu.'}
              {mode === 'reset' && 'Enviamos um link seguro para você escolher uma nova senha.'}
            </p>
          </div>

          {mode !== 'reset' && (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-full bg-stone-100 p-1">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`h-8 rounded-full text-sm font-medium transition-all duration-200 sm:h-9 ${
                    mode === 'login'
                      ? 'bg-white text-[#292524] shadow-soft'
                      : 'text-[#78716C] hover:text-[#292524]'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`h-8 rounded-full text-sm font-medium transition-all duration-200 sm:h-9 ${
                    mode === 'signup'
                      ? 'bg-white text-[#292524] shadow-soft'
                      : 'text-[#78716C] hover:text-[#292524]'
                  }`}
                >
                  Criar conta
                </button>
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={submitting || googleLoading}
                className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-stone-200 bg-white text-sm font-medium text-[#292524] transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-70 sm:h-12"
              >
                {googleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#78716C]" />
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FFE4E1] text-xs font-semibold text-[#7C3E3B]">
                    G
                  </span>
                )}
                {googleLoading ? 'Conectando...' : 'Continuar com Google'}
              </button>

              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-stone-200/80" />
                <span className="text-xs leading-none text-stone-400">ou</span>
                <span className="h-px flex-1 bg-stone-200/80" />
              </div>
            </>
          )}

          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="mb-1 block pl-4 text-xs font-medium text-[#78716C]">
                Seu nome
              </label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                maxLength={120}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex.: Clara Ribeiro"
                className={inputClassName}
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1 block pl-4 text-xs font-medium text-[#78716C]">
              E-mail
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              maxLength={200}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="voce@email.com"
              className={inputClassName}
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="mb-1 flex items-center justify-between px-4">
                <label htmlFor="auth-password" className="text-xs font-medium text-[#78716C]">
                  Senha
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-xs text-[#78716C] underline-offset-4 transition-colors hover:text-[#292524] hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Mínimo de 6 caracteres"
                className={inputClassName}
              />
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-2xl bg-[#FFE4E1]/70 px-4 py-3 text-xs leading-relaxed text-[#7C3E3B]"
            >
              {error}
            </p>
          )}

          {feedback && (
            <p
              role="status"
              className="rounded-2xl bg-[#E8EFE8] px-4 py-3 text-xs leading-relaxed text-[#3F513F]"
            >
              {feedback}
            </p>
          )}
        </div>

        <div className="shrink-0 space-y-3 pt-3 sm:pt-4">
          <button
            type="submit"
            disabled={submitting || googleLoading}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#292524] text-sm font-medium text-white transition-all duration-200 hover:scale-[1.01] hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-70 sm:h-12"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'login' && (submitting ? 'Entrando...' : 'Entrar na área do aluno')}
            {mode === 'signup' && (submitting ? 'Criando conta...' : 'Criar conta')}
            {mode === 'reset' && (submitting ? 'Enviando...' : 'Enviar link de recuperação')}
          </button>
          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="block w-full text-center text-xs font-medium text-[#78716C] transition-colors hover:text-[#292524]"
            >
              Voltar para o login
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
