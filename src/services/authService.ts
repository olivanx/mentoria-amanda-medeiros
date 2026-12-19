import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth } from '../lib/firebase';

export const GOOGLE_CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
] as const;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory OAuth access token cache — never persisted in localStorage/sessionStorage
let cachedCalendarAccessToken: string | null = null;
let cachedCalendarEmail: string | null = null;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedCalendarAccessToken = null;
    cachedCalendarEmail = null;
  }
});

export function getGoogleCalendarToken(): string | null {
  return cachedCalendarAccessToken;
}

export function getGoogleCalendarEmail(): string | null {
  return cachedCalendarEmail;
}

export function clearGoogleCalendarToken(): void {
  cachedCalendarAccessToken = null;
  cachedCalendarEmail = null;
}

function buildCalendarProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  GOOGLE_CALENDAR_SCOPES.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters({ prompt: 'consent select_account' });
  return provider;
}

export interface CalendarConnectResult {
  accessToken: string;
  email: string;
}

export interface CalendarConnectError {
  kind: 'cancelled' | 'not_configured' | 'mismatch' | 'unavailable';
  message: string;
}

/**
 * Explicitly requests Google Calendar permissions for the currently signed-in user
 * without switching or terminating their active Firebase Auth session.
 * Access tokens are held strictly in memory.
 */
export async function connectGoogleCalendar(): Promise<
  { ok: true; data: CalendarConnectResult } | { ok: false; error: CalendarConnectError }
> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {
      ok: false,
      error: {
        kind: 'unavailable',
        message: 'Entre na sua conta antes de conectar o Google Agenda.',
      },
    };
  }

  const provider = buildCalendarProvider();
  const hasGoogleProvider = currentUser.providerData.some(
    (info) => info.providerId === 'google.com',
  );

  try {
    const result = hasGoogleProvider
      ? await reauthenticateWithPopup(currentUser, provider)
      : await linkWithPopup(currentUser, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      return {
        ok: false,
        error: {
          kind: 'unavailable',
          message:
            'Não recebemos permissão de agenda agora. Você pode usar a exportação em .ics enquanto isso.',
        },
      };
    }

    const email = result.user.email || currentUser.email || '';
    cachedCalendarAccessToken = credential.accessToken;
    cachedCalendarEmail = email;
    return {
      ok: true,
      data: {
        accessToken: credential.accessToken,
        email,
      },
    };
  } catch (error: unknown) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';

    // If an email/password user picks a Google account already registered in Firebase,
    // reuse the returned OAuth token in memory without switching sessions.
    if (code === 'auth/credential-already-in-use' || code === 'auth/provider-already-linked') {
      const cred = GoogleAuthProvider.credentialFromError(
        error as Parameters<typeof GoogleAuthProvider.credentialFromError>[0],
      );
      if (cred?.accessToken) {
        const email = currentUser.email || '';
        cachedCalendarAccessToken = cred.accessToken;
        cachedCalendarEmail = email;
        return {
          ok: true,
          data: {
            accessToken: cred.accessToken,
            email,
          },
        };
      }
    }

    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return {
        ok: false,
        error: {
          kind: 'cancelled',
          message: 'Janela de permissão fechada antes de concluir. Nenhuma alteração foi feita.',
        },
      };
    }

    if (code === 'auth/user-mismatch') {
      return {
        ok: false,
        error: {
          kind: 'mismatch',
          message:
            'Escolha a mesma conta Google usada no login do portal ou use o botão “Exportar semana (.ics)”.',
        },
      };
    }

    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/unauthorized-domain' ||
      code === 'auth/internal-error'
    ) {
      return {
        ok: false,
        error: {
          kind: 'not_configured',
          message:
            'A conexão direta com o Google Agenda ainda não está disponível neste ambiente. Use “Exportar semana (.ics)” para receber os alertas no celular agora mesmo.',
        },
      };
    }

    return {
      ok: false,
      error: {
        kind: 'unavailable',
        message:
          'Não conseguimos conectar o Google Agenda agora. Tente novamente ou use “Exportar semana (.ics)”.',
      },
    };
  }
}

export function translateAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Confira o formato do seu e-mail antes de continuar.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-mail ou senha não conferem. Tente novamente ou redefina sua senha.';
    case 'auth/email-already-in-use':
      return 'Já existe uma conta cadastrada com este e-mail.';
    case 'auth/weak-password':
      return 'Use uma senha com pelo menos 6 caracteres.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas em sequência. Aguarde um instante e tente novamente.';
    case 'auth/operation-not-allowed':
      return 'O login por e-mail e senha ainda precisa ser ativado no console do Firebase. Enquanto isso, você pode entrar com Google.';
    case 'auth/popup-closed-by-user':
      return 'A janela de acesso com Google foi fechada antes de concluir.';
    case 'auth/network-request-failed':
      return 'Não foi possível conectar agora. Verifique sua internet e tente novamente.';
    default:
      return 'Não conseguimos concluir seu acesso agora. Tente novamente em instantes.';
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<User> {
  const trimmedName = name.trim();
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (trimmedName) {
    await updateProfile(credential.user, { displayName: trimmedName.slice(0, 120) });
  }
  await sendEmailVerification(credential.user);
  return credential.user;
}

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function sendVerificationLink(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function reloadCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function signOutUser(): Promise<void> {
  clearGoogleCalendarToken();
  await signOut(auth);
}
