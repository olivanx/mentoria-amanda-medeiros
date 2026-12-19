import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { auth } from './lib/firebase';
import { DEFAULT_MENTOR_PHOTO, type SiteMediaMap, type Usuario } from './types';
import {
  ensureUsuarioProfile,
  getCachedMentorPhoto,
  isAdminEmail,
  loadPortalMentorPhoto,
} from './services/mentoriaService';
import {
  SITE_MEDIA_SLOT_MAP,
  getCachedSiteMedia,
  saveSiteMediaSlot,
  subscribeSiteMedia,
} from './services/siteMediaService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GrainOverlay } from './components/GrainOverlay';
import { Navbar } from './components/Navbar';
import { LandingPage } from './components/LandingPage';
import { MentorDashboard } from './components/MentorDashboard';
import { StudentDashboard } from './components/StudentDashboard';
import { AuthModal, type AuthMode } from './components/AuthModal';
import { FloatingWhatsApp } from './components/FloatingWhatsApp';

type ActiveView = 'landing' | 'dashboard';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [view, setView] = useState<ActiveView>('landing');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthMode>('login');
  const [legacyMentorPhotoUrl, setLegacyMentorPhotoUrl] = useState<string>(
    () => getCachedMentorPhoto() || DEFAULT_MENTOR_PHOTO,
  );
  const [siteMedia, setSiteMedia] = useState<SiteMediaMap>(() => getCachedSiteMedia());

  // Load legacy portal mentor photo as fallback if `site_midia/perfil` hasn't been saved yet
  useEffect(() => {
    let active = true;
    void loadPortalMentorPhoto().then((url) => {
      if (active && url) {
        setLegacyMentorPhotoUrl(url);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Real-time listener for public landing page & mentor profile media slots
  useEffect(() => {
    const unsubscribe = subscribeSiteMedia((liveMedia) => {
      setSiteMedia(liveMedia);
    });
    return () => unsubscribe();
  }, []);

  // Single source of truth for the mentor's profile photo across dashboard + public landing page
  const mentorPhotoUrl = siteMedia.perfil?.imageDataUrl || legacyMentorPhotoUrl || DEFAULT_MENTOR_PHOTO;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setUsuario(null);
        setLoadingProfile(false);
        setView('landing');
        return;
      }

      if (!currentUser.emailVerified) {
        setUsuario({
          uid: currentUser.uid,
          nome: currentUser.displayName || currentUser.email?.split('@')[0] || 'Mentorado',
          email: currentUser.email || '',
          papel: 'aluno',
        });
        setLoadingProfile(false);
        return;
      }

      setLoadingProfile(true);
      void ensureUsuarioProfile(currentUser)
        .then((profile) => {
          setUsuario(profile);
        })
        .catch((err) => {
          console.error(err);
          setUsuario({
            uid: currentUser.uid,
            nome: currentUser.displayName || currentUser.email?.split('@')[0] || 'Mentorado',
            email: currentUser.email || '',
            papel: isAdminEmail(currentUser.email, currentUser.emailVerified)
              ? 'mentora'
              : 'aluno',
          });
        })
        .finally(() => {
          setLoadingProfile(false);
        });
    });

    return unsubscribe;
  }, []);

  const isMentora = Boolean(
    user &&
      user.emailVerified &&
      (usuario?.papel === 'mentora' || isAdminEmail(user.email, user.emailVerified)),
  );

  const openLoginModal = (mode: AuthMode = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleAuthenticated = () => {
    setAuthModalOpen(false);
    setView('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUploadMentorPhoto = async (dataUrl: string) => {
    if (!user || !isMentora) return;
    const existingPerfil = siteMedia.perfil;
    const meta = SITE_MEDIA_SLOT_MAP.perfil;
    await saveSiteMediaSlot(user.uid, {
      slotId: 'perfil',
      imageDataUrl: dataUrl,
      focusX: existingPerfil?.focusX ?? meta.defaultFocusX,
      focusY: existingPerfil?.focusY ?? meta.defaultFocusY,
      zoom: existingPerfil?.zoom ?? 1,
      altText: existingPerfil?.altText ?? meta.defaultAlt,
      legenda: existingPerfil?.legenda,
    });
    setLegacyMentorPhotoUrl(dataUrl);
  };

  const handleUserRefreshed = (updated: User) => {
    setUser(updated);
    if (updated.emailVerified) {
      setLoadingProfile(true);
      void ensureUsuarioProfile(updated)
        .then((profile) => setUsuario(profile))
        .finally(() => setLoadingProfile(false));
    }
  };

  return (
    <ErrorBoundary>
      <div className="relative min-h-screen bg-[#F3EFE8] text-[#292524]">
        <GrainOverlay />

        {view === 'dashboard' && authReady && user ? (
          loadingProfile || !usuario ? (
            <div className="flex min-h-screen flex-col items-center justify-center bg-[#F3EFE8]">
              <Loader2 className="h-7 w-7 animate-spin text-[#FFB7B2]" />
              <p className="mt-4 text-sm text-[#78716C]">Preparando sua área...</p>
            </div>
          ) : isMentora ? (
            <MentorDashboard
              user={user}
              usuario={usuario}
              mentorPhotoUrl={mentorPhotoUrl}
              siteMedia={siteMedia}
              onMentorPhotoUpdated={(url) => setLegacyMentorPhotoUrl(url)}
              onBackToHome={() => {
                setView('landing');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onSignedOut={() => {
                setView('landing');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : (
            <StudentDashboard
              user={user}
              usuario={usuario}
              onUserRefreshed={handleUserRefreshed}
              onBackToHome={() => {
                setView('landing');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onSignedOut={() => {
                setView('landing');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )
        ) : (
          <>
            <Navbar
              isAuthenticated={Boolean(user)}
              primaryLabel={isMentora ? 'Painel da Mentora' : 'Área do aluno'}
              onOpenLogin={() => openLoginModal('login')}
              onGoToDashboard={() => {
                setView('dashboard');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
            <LandingPage
              isAuthenticated={Boolean(user)}
              isMentora={isMentora}
              mentorPhotoUrl={mentorPhotoUrl}
              siteMedia={siteMedia}
              onUploadMentorPhoto={handleUploadMentorPhoto}
              onOpenLogin={openLoginModal}
              onAuthenticated={handleAuthenticated}
            />
          </>
        )}

        <AuthModal
          open={authModalOpen}
          initialMode={authModalMode}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
        />

        <FloatingWhatsApp />
      </div>
    </ErrorBoundary>
  );
}
