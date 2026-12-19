import { useEffect, useState, type FormEvent } from 'react';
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
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/30 px-4 py-8 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="glass-modal relative w-full max-w-md rounded-[2.5rem] p-7 sm:p-9">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela de acesso"
          className="absolute top-5 right-5 flex h-10 w-10 items-center justify-center rounded-full text-[#78716C] transition-colors hover:bg-stone-200/60 hover:text-[#292524]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#292524] shadow-soft">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FFB7B2]" />
          </div>
          <h2
            id="auth-modal-title"
            className="text-2xl font-medium tracking-tight text-[#292524]"
          >
            {mode === 'login' && 'Entrar na área do aluno'}
            {mode === 'signup' && 'Criar seu acesso'}
            {mode === 'reset' && 'Recuperar senha'}
          </h2>
          <p className="mt-1.5 text-sm text-[#78716C]">
            {mode === 'login' && 'Seu cronograma de segunda a domingo te espera aqui.'}
            {mode === 'signup' && 'Prepare sua rotina em um espaço calmo e só seu.'}
            {mode === 'reset' && 'Enviamos um link seguro para você escolher uma nova senha.'}
          </p>
        </div>

        {/* Segmented mode selector */}
        {mode !== 'reset' && (
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`h-9 rounded-full text-sm font-medium transition-all duration-200 ${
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
              className={`h-9 rounded-full text-sm font-medium transition-all duration-200 ${
                mode === 'signup'
                  ? 'bg-white text-[#292524] shadow-soft'
                  : 'text-[#78716C] hover:text-[#292524]'
              }`}
            >
              Criar conta
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="mb-1.5 block pl-4 text-xs font-medium text-[#78716C]">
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
                className="h-12 w-full rounded-full border border-stone-200/80 bg-white px-5 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1.5 block pl-4 text-xs font-medium text-[#78716C]">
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
              className="h-12 w-full rounded-full border border-stone-200/80 bg-white px-5 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="mb-1.5 flex items-center justify-between px-4">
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
                className="h-12 w-full rounded-full border border-stone-200/80 bg-white px-5 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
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

          <button
            type="submit"
            disabled={submitting || googleLoading}
            className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#292524] text-sm font-medium text-white transition-all duration-200 hover:scale-[1.01] hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'login' && (submitting ? 'Entrando...' : 'Entrar na área do aluno')}
            {mode === 'signup' && (submitting ? 'Criando conta...' : 'Criar conta')}
            {mode === 'reset' && (submitting ? 'Enviando...' : 'Enviar link de recuperação')}
          </button>
        </form>

        {mode === 'reset' ? (
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="mt-4 w-full text-center text-xs font-medium text-[#78716C] transition-colors hover:text-[#292524]"
          >
            Voltar para o login
          </button>
        ) : (
          <>
            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-stone-200/80" />
              <span className="text-xs text-stone-400">ou</span>
              <span className="h-px flex-1 bg-stone-200/80" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={submitting || googleLoading}
              className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full border border-stone-200 bg-white text-sm font-medium text-[#292524] transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-70"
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
          </>
        )}
      </div>
    </div>
  );
}
