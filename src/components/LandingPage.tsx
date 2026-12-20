import { useRef, useState, type FormEvent } from 'react';
import { Camera, Loader2, Plus } from 'lucide-react';
import {
  DIARY_TESTIMONIALS,
  FAQ_ITEMS,
  HOW_IT_WORKS_STEPS,
  MENTOR_RESULTS,
  MINI_SCHEDULE_PREVIEW,
  SCENARIO_CARDS,
} from '../data/content';
import { signInWithEmail, signInWithGoogle, translateAuthError } from '../services/authService';
import { useRevealOnScroll } from '../hooks/useRevealOnScroll';
import {
  DEFAULT_DESK_PHOTO,
  MENTOR_CREDENTIALS,
  SOCIAL_LINKS,
  type SiteMediaMap,
} from '../types';
import { SocialPillButtons } from './SocialLinks';
import { compressImageToDataUrl } from '../utils/imageUpload';
import { TESTIMONIAL_SLOT_IDS, getMediaTransformStyle } from '../services/siteMediaService';

interface LandingPageProps {
  isAuthenticated: boolean;
  isMentora: boolean;
  mentorPhotoUrl: string;
  siteMedia: SiteMediaMap;
  onUploadMentorPhoto: (dataUrl: string) => Promise<void>;
  onOpenLogin: (mode?: 'login' | 'signup') => void;
  onAuthenticated: () => void;
}

export function LandingPage({
  isAuthenticated,
  isMentora,
  mentorPhotoUrl,
  siteMedia,
  onUploadMentorPhoto,
  onOpenLogin,
  onAuthenticated,
}: LandingPageProps) {
  useRevealOnScroll('landing');

  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [mentorImgFailed, setMentorImgFailed] = useState(false);
  const [deskImgFailed, setDeskImgFailed] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Final quick login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [formError, setFormError] = useState('');

  const handleQuickLogin = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFormError('Informe um e-mail válido para entrar.');
      return;
    }
    if (password.length < 6) {
      setFormError('Sua senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmail(trimmedEmail, password);
      onAuthenticated();
    } catch (err) {
      setFormError(translateAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickGoogle = async () => {
    setFormError('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      onAuthenticated();
    } catch (err) {
      setFormError(translateAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handlePrimaryCta = () => {
    if (isAuthenticated) {
      onAuthenticated();
    } else {
      onOpenLogin('login');
    }
  };

  const handlePhotoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadingPhoto(true);
    setPhotoFeedback('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      await onUploadMentorPhoto(dataUrl);
      setMentorImgFailed(false);
      setPhotoFeedback('Foto atualizada.');
      window.setTimeout(() => setPhotoFeedback(''), 3000);
    } catch (err) {
      setPhotoFeedback(
        err instanceof Error ? err.message : 'Não foi possível trocar a foto agora.',
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <main id="inicio" className="relative overflow-x-clip">
      {/* 1. Hero Section */}
      <section className="relative flex min-h-[92vh] items-center justify-center px-6 pt-32 pb-20 sm:pt-36">
        {/* Floating blurred ambient blobs */}
        <div
          aria-hidden="true"
          className="animate-float-blob pointer-events-none absolute top-20 -left-24 h-72 w-72 rounded-full bg-[#FFE4E1]/60 blur-[90px] sm:h-[420px] sm:w-[420px] lg:left-[8%]"
        />
        <div
          aria-hidden="true"
          className="animate-float-blob-delayed pointer-events-none absolute top-36 -right-24 h-72 w-72 rounded-full bg-[#E6E6FA]/60 blur-[90px] sm:h-[420px] sm:w-[420px] lg:right-[8%]"
        />

        <div className="relative z-10 mx-auto max-w-4xl text-center">
          <p className="mb-5 text-sm font-medium text-[#78716C]">
            <span className="text-[#292524]">{MENTOR_CREDENTIALS.enemScore}</span>
            <span aria-hidden="true" className="mx-2 text-stone-300">
              ·
            </span>
            <span>{MENTOR_CREDENTIALS.formation}</span>
          </p>

          <h1 className="mx-auto max-w-3xl text-[clamp(2.75rem,6vw,4.5rem)] leading-[1.06] font-normal tracking-[-0.025em] text-[#292524]">
            Sua preparação com mais{' '}
            <span className="font-hand inline-block px-1 text-[1.28em] leading-none text-[#E08A84]">
              calma
            </span>{' '}
            e direção.
          </h1>

          <p className="mx-auto mt-7 max-w-[500px] text-[16px] leading-[1.7] text-[#78716C] sm:text-[18px]">
            Acompanhamento próximo, rotina viável e cronograma personalizado semana a semana —
            pensado para você evoluir de verdade sem abrir mão do descanso.
          </p>

          <div className="mt-10 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="inline-flex h-12 min-h-[48px] w-full shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-[#FFB7B2] px-8 text-[15px] font-medium text-[#292524] shadow-soft transition-all duration-200 hover:scale-[1.02] hover:bg-[#FFA6A0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB7B2] sm:w-auto"
            >
              {isAuthenticated
                ? isMentora
                  ? 'Abrir painel da mentora'
                  : 'Abrir meu cronograma'
                : 'Acessar meu cronograma'}
            </button>

            <a
              href="#sobre"
              className="inline-flex h-12 min-h-[48px] w-full shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-stone-200 bg-white px-8 text-[15px] font-medium text-[#292524] transition-all duration-200 hover:border-stone-300 hover:bg-stone-50/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400 sm:w-auto"
            >
              Conhecer a mentora
            </a>
          </div>

          {/* Optional editorial Hero / Capa image managed via Painel da Mentora → Fotos */}
          {siteMedia.hero?.imageDataUrl && (
            <figure className="mx-auto mt-12 max-w-3xl overflow-hidden rounded-[2.25rem] border border-white/80 bg-white p-2 shadow-soft-lg">
              <div className="aspect-[16/7] w-full overflow-hidden rounded-[1.75rem] bg-[#FFE4E1]/30">
                <img
                  src={siteMedia.hero.imageDataUrl}
                  alt={
                    siteMedia.hero.altText ||
                    'Ambiente acolhedor de estudos da mentoria Amanda Medeiros'
                  }
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                  style={getMediaTransformStyle(siteMedia.hero, 50, 50)}
                />
              </div>
              {siteMedia.hero.legenda && (
                <figcaption className="px-4 py-2.5 text-center text-xs text-[#78716C]">
                  {siteMedia.hero.legenda}
                </figcaption>
              )}
            </figure>
          )}
        </div>
      </section>

      {/* 2. Horizontal Scenario Scroll */}
      <section aria-labelledby="momentos-titulo" className="py-10 sm:py-16">
        <div className="reveal mx-auto max-w-6xl px-6">
          <div className="mb-8 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2
                id="momentos-titulo"
                className="text-2xl font-normal tracking-[-0.025em] text-[#292524] sm:text-3xl"
              >
                Pequenos momentos da sua semana
              </h2>
              <p className="mt-2 text-sm text-[#78716C]">
                Uma rotina pensada para caber na sua vida real, da segunda ao domingo.
              </p>
            </div>
            <p className="hidden text-xs text-stone-400 sm:block">Deslize para explorar →</p>
          </div>
        </div>

        <div className="reveal no-scrollbar flex snap-x snap-mandatory gap-5 overflow-x-auto px-6 pb-6 lg:justify-start lg:px-[max(1.5rem,calc((100vw-72rem)/2+1.5rem))]">
          {SCENARIO_CARDS.map((card) => (
            <article
              key={card.timeLabel}
              className="group flex h-[160px] w-[288px] shrink-0 snap-start flex-col justify-between rounded-3xl bg-white p-6 shadow-soft transition-transform duration-300 hover:-translate-y-1"
            >
              <span className="text-[14px] tabular-nums text-stone-400">{card.timeLabel}</span>
              <p className="text-[20px] leading-[1.28] font-normal tracking-[-0.015em] text-stone-800 transition-colors duration-300 group-hover:text-[#D97872]">
                {card.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* 3. Sobre a Mentora & Resultados (3-Card Cascading Preview) */}
      <section
        id="sobre"
        className="relative mx-auto max-w-6xl px-6 py-24 sm:py-32"
      >
        <div className="reveal mx-auto mb-16 max-w-xl text-center">
          <h2 className="text-[clamp(2rem,4vw,3rem)] leading-[1.12] font-normal tracking-[-0.025em] text-[#292524]">
            Acompanhamento humano, com{' '}
            <span className="font-hand text-[1.25em] text-[#E08A84]">método</span> e leveza
          </h2>
          <p className="mt-4 text-[16px] leading-relaxed text-[#78716C]">
            Conheça quem vai caminhar com você e veja como a semana fica organizada dentro do
            portal.
          </p>
        </div>

        {/* Cascading 3-screen composition */}
        <div
          id="resultados"
          className="reveal flex flex-col items-center justify-center gap-8 lg:flex-row lg:items-start lg:gap-7 lg:pb-24"
        >
          {/* Left Screen: Sage #E8EFE8 Results (280x580px, 80% opaque, +48px offset) */}
          <div className="flex min-h-[580px] w-full max-w-[300px] flex-col justify-between rounded-[3rem] bg-[#E8EFE8] p-7 opacity-80 shadow-soft transition-opacity duration-300 hover:opacity-100 lg:mt-12 lg:w-[280px]">
            <div>
              <p className="text-xs font-medium text-[#4F614F]">Resultados da mentoria</p>
              <h3 className="mt-2 text-2xl leading-tight font-normal tracking-[-0.02em] text-[#292524]">
                Constância que vira aprovação
              </h3>
              {siteMedia.resultados?.imageDataUrl && (
                <figure className="mt-4 overflow-hidden rounded-2xl bg-white/60 p-1">
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-xl">
                    <img
                      src={siteMedia.resultados.imageDataUrl}
                      alt={siteMedia.resultados.altText || 'Resultados e aprovações dos mentorados'}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                      style={getMediaTransformStyle(siteMedia.resultados, 50, 50)}
                    />
                  </div>
                  {siteMedia.resultados.legenda && (
                    <figcaption className="px-2 pt-1.5 text-[11px] text-[#4F614F]">
                      {siteMedia.resultados.legenda}
                    </figcaption>
                  )}
                </figure>
              )}
            </div>

            <div className="my-8 space-y-6">
              {MENTOR_RESULTS.map((metric) => (
                <div key={metric.label} className="border-b border-[#292524]/10 pb-4 last:border-b-0 last:pb-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-medium tracking-tight tabular-nums text-[#292524]">
                      {metric.value}
                    </span>
                    <span className="text-xs font-medium text-[#4F614F]">{metric.label}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#57534E]">{metric.detail}</p>
                </div>
              ))}
            </div>

            <p className="font-hand text-2xl text-[#4F614F]">um passo por vez</p>
          </div>

          {/* Center Screen: White Mentor Presentation (300x620px, 100% opaque) */}
          <div className="relative z-10 flex min-h-[620px] w-full max-w-[320px] flex-col justify-between rounded-[3.25rem] bg-white p-6 shadow-soft-lg lg:w-[300px]">
            <div>
              <div className="relative overflow-hidden rounded-[2.25rem] bg-[#FFE4E1]/40">
                {mentorImgFailed ? (
                  <div className="flex h-[270px] w-full flex-col items-center justify-center bg-gradient-to-br from-[#FFE4E1] via-[#FDFCF8] to-[#E8EFE8] p-6 text-center">
                    <span className="font-hand text-5xl text-[#D97872]">AF</span>
                    <span className="mt-2 text-xs text-[#78716C]">
                      Amanda Fernandes · {MENTOR_CREDENTIALS.formation}
                    </span>
                  </div>
                ) : (
                  <img
                    src={mentorPhotoUrl}
                    alt={
                      siteMedia.perfil?.altText ||
                      'Amanda Fernandes, estudante de Medicina na UFC e mentora com 805 de média no ENEM'
                    }
                    referrerPolicy="no-referrer"
                    onError={() => setMentorImgFailed(true)}
                    className="h-[270px] w-full object-cover"
                    style={getMediaTransformStyle(siteMedia.perfil, 50, 20)}
                  />
                )}

                {isMentora && (
                  <>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={uploadingPhoto}
                      className="absolute right-3 bottom-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-white/90 px-3.5 text-xs font-medium text-[#292524] shadow-soft backdrop-blur-sm transition-colors hover:bg-white disabled:opacity-70"
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Camera className="h-3.5 w-3.5 text-[#78716C]" />
                      )}
                      {uploadingPhoto ? 'Enviando...' : 'Trocar foto'}
                    </button>
                  </>
                )}
              </div>

              {photoFeedback && (
                <p className="mt-2 text-center text-xs text-[#4F614F]">{photoFeedback}</p>
              )}

              <div className="mt-5 px-1">
                <h3 className="text-2xl font-medium tracking-[-0.02em] text-[#292524]">
                  Amanda Fernandes
                </h3>
                <p className="mt-1 text-xs font-medium text-[#78716C]">
                  {MENTOR_CREDENTIALS.formation}
                </p>
                <p className="mt-2 text-sm font-medium text-[#292524]">
                  {MENTOR_CREDENTIALS.enemScore}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#57534E]">
                  Eu sei como é estudar sentindo que nunca dá tempo de tudo. Criei esta mentoria
                  para transformar semanas cheias de ansiedade em planos claros, gentis e possíveis
                  de cumprir.
                </p>
              </div>
            </div>

            <div className="mt-6 px-1 pb-1">
              <button
                type="button"
                onClick={handlePrimaryCta}
                className="animate-soft-pulse inline-flex h-12 w-full items-center justify-center rounded-full bg-[#FFB7B2] px-6 text-sm font-medium text-[#292524] transition-colors duration-200 hover:bg-[#FFA6A0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB7B2]"
              >
                {isAuthenticated
                  ? isMentora
                    ? 'Ir para o painel da mentora'
                    : 'Ir para o meu cronograma'
                  : 'Começar agora'}
              </button>
            </div>
          </div>

          {/* Right Screen: Lavender #EFEDF4 Schedule Preview (280x580px, 80% opaque, +96px offset) */}
          <div className="flex min-h-[580px] w-full max-w-[300px] flex-col justify-between rounded-[3rem] bg-[#EFEDF4] p-7 opacity-80 shadow-soft transition-opacity duration-300 hover:opacity-100 lg:mt-24 lg:w-[280px]">
            <div>
              <p className="text-xs font-medium text-[#574E6B]">Prévia da semana</p>
              <h3 className="mt-2 text-2xl leading-tight font-normal tracking-[-0.02em] text-[#292524]">
                Seu ritmo organizado por dia
              </h3>
            </div>

            <div className="my-7 space-y-3">
              {MINI_SCHEDULE_PREVIEW.map((slot) => (
                <div
                  key={`${slot.day}-${slot.time}`}
                  className={`rounded-2xl ${slot.tone} px-4 py-3 shadow-soft`}
                >
                  <div className="flex items-center justify-between text-[11px] text-[#78716C]">
                    <span className="font-medium text-[#292524]">{slot.day}</span>
                    <span className="tabular-nums">{slot.time}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-[#292524]">{slot.task}</p>
                  <p className="text-xs text-[#78716C]">{slot.subject}</p>
                </div>
              ))}
            </div>

            <p className="text-xs text-[#574E6B]">Segunda a domingo, no seu ritmo.</p>
          </div>
        </div>

        {/* Direct contact pill buttons */}
        <div className="reveal mt-10 flex flex-col items-center gap-3">
          <p className="text-xs text-[#78716C]">Quer conversar antes de começar?</p>
          <SocialPillButtons />
        </div>
      </section>

      {/* 4. Como Funciona */}
      <section id="como-funciona" className="mx-auto max-w-6xl px-6 py-20 sm:py-28">
        <div className="reveal grid grid-cols-1 items-stretch gap-10 rounded-[2.5rem] bg-white p-7 shadow-soft sm:p-12 lg:grid-cols-12 lg:gap-14 lg:rounded-[3.5rem]">
          <div className="overflow-hidden rounded-[2rem] bg-[#E8EFE8]/50 lg:col-span-5">
            {deskImgFailed ? (
              <div className="flex h-full min-h-[280px] w-full flex-col items-center justify-center bg-gradient-to-br from-[#E8EFE8] via-[#FDFCF8] to-[#FFE4E1] p-8 text-center">
                <span className="font-hand text-4xl text-[#4F614F]">rotina leve</span>
              </div>
            ) : (
              <figure className="h-full">
                <img
                  src={siteMedia.sobre?.imageDataUrl || DEFAULT_DESK_PHOTO}
                  alt={
                    siteMedia.sobre?.altText ||
                    'Mesa de estudos iluminada pela manhã com caderno aberto e xícara de chá'
                  }
                  referrerPolicy="no-referrer"
                  onError={() => setDeskImgFailed(true)}
                  className={`w-full object-cover ${
                    siteMedia.sobre?.legenda ? 'h-[calc(100%-32px)] min-h-[260px]' : 'h-full min-h-[280px]'
                  }`}
                  style={getMediaTransformStyle(siteMedia.sobre, 50, 50)}
                />
                {siteMedia.sobre?.legenda && (
                  <figcaption className="bg-white/80 px-4 py-2 text-center text-[11px] text-[#78716C]">
                    {siteMedia.sobre.legenda}
                  </figcaption>
                )}
              </figure>
            )}
          </div>

          <div className="flex flex-col justify-center lg:col-span-7">
            <h2 className="text-[clamp(1.85rem,3.4vw,2.75rem)] leading-[1.14] font-normal tracking-[-0.025em] text-[#292524]">
              Como funciona o seu{' '}
              <span className="font-hand text-[1.22em] text-[#E08A84]">acompanhamento</span>
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#78716C] sm:text-base">
              Sem fórmulas rígidas. Cada semana é ajustada para manter seu foco sustentável até o
              dia da prova.
            </p>

            <div className="mt-9 divide-y divide-stone-100">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <div key={step.number} className="py-5 first:pt-0 last:pb-0">
                  <div className="flex items-baseline gap-4">
                    <span className="text-sm font-medium tabular-nums text-[#D97872]">
                      {step.number}.
                    </span>
                    <div>
                      <h3 className="text-lg font-medium text-[#292524]">{step.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#78716C]">{step.body}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Depoimentos em formato Diário */}
      <section className="mx-auto max-w-5xl px-6 py-20 sm:py-28">
        <div className="reveal mx-auto mb-14 max-w-xl text-center">
          <h2 className="text-[clamp(1.9rem,3.6vw,2.75rem)] leading-[1.14] font-normal tracking-[-0.025em] text-[#292524]">
            Páginas de quem já respira mais{' '}
            <span className="font-hand text-[1.25em] text-[#E08A84]">aliviado</span>
          </h2>
          <p className="mt-3 text-sm text-[#78716C] sm:text-base">
            Relatos reais escritos por alunos que organizaram sua rotina na mentoria.
          </p>
        </div>

        <div className="reveal grid grid-cols-1 gap-7 md:grid-cols-2">
          {DIARY_TESTIMONIALS.map((item, idx) => {
            const slotId = TESTIMONIAL_SLOT_IDS[idx];
            const avatar = slotId ? siteMedia[slotId] : undefined;
            return (
              <blockquote
                key={item.author}
                className={`flex flex-col justify-between rounded-[2rem] bg-white p-8 shadow-soft transition-transform duration-500 ease-out hover:rotate-0 sm:p-9 ${item.rotation}`}
              >
                <p className="text-[16px] leading-[1.7] text-[#292524]">“{item.quote}”</p>
                <footer className="mt-8 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {avatar?.imageDataUrl ? (
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full ring-2 ring-[#FFE4E1]">
                        <img
                          src={avatar.imageDataUrl}
                          alt={avatar.altText || `Foto de ${item.author}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                          style={getMediaTransformStyle(avatar, 50, 30)}
                        />
                      </div>
                    ) : (
                      <span aria-hidden="true" className="h-px w-8 bg-stone-300" />
                    )}
                    <span className="font-hand text-[24px] leading-none text-stone-500">
                      {item.author}
                    </span>
                  </div>
                  <span className="text-right text-xs text-stone-400">
                    {avatar?.legenda || item.context}
                  </span>
                </footer>
              </blockquote>
            );
          })}
        </div>
      </section>

      {/* 6. Dúvidas Frequentes (Interactive FAQ Accordion) */}
      <section id="duvidas" className="mx-auto max-w-3xl px-6 py-20 sm:py-28">
        <div className="reveal mb-12 text-center">
          <h2 className="text-[clamp(1.9rem,3.6vw,2.75rem)] leading-[1.14] font-normal tracking-[-0.025em] text-[#292524]">
            Dúvidas frequentes
          </h2>
          <p className="mt-3 text-sm text-[#78716C] sm:text-base">
            Tudo o que você precisa saber antes de abrir seu cronograma.
          </p>
        </div>

        <div className="reveal space-y-3.5">
          {FAQ_ITEMS.map((faq, index) => {
            const isOpen = openFaqIndex === index;
            return (
              <div
                key={faq.question}
                className="rounded-2xl border border-stone-100 bg-white shadow-soft"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                  className="flex w-full items-center justify-between gap-4 p-6 text-left text-[16px] font-medium text-[#292524] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FFB7B2]"
                >
                  <span>{faq.question}</span>
                  <span
                    aria-hidden="true"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-50 text-[#78716C] transition-transform duration-500 ease-in-out ${
                      isOpen ? 'rotate-45 text-[#292524]' : 'rotate-0'
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                  </span>
                </button>
                <div className="accordion-content" data-open={isOpen ? 'true' : 'false'}>
                  <div className="accordion-inner">
                    <p className="px-6 pb-6 text-[15px] leading-relaxed text-[#78716C]">
                      {faq.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="reveal mt-10 text-center text-sm text-[#78716C]">
          Ainda tem alguma dúvida?{' '}
          <a
            href={SOCIAL_LINKS.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#292524] underline decoration-[#FFB7B2] decoration-2 underline-offset-4 transition-colors hover:text-[#D97872]"
          >
            Converse comigo no WhatsApp
          </a>
        </p>
      </section>

      {/* 7. Final Access / Login Conversion Section */}
      <section className="relative overflow-hidden px-6 py-28 sm:py-36">
        <div
          aria-hidden="true"
          className="animate-float-blob pointer-events-none absolute bottom-0 left-[10%] h-72 w-72 rounded-full bg-[#FFE4E1]/55 blur-[100px] sm:h-96 sm:w-96"
        />
        <div
          aria-hidden="true"
          className="animate-float-blob-delayed pointer-events-none absolute top-10 right-[10%] h-72 w-72 rounded-full bg-[#E6E6FA]/60 blur-[100px] sm:h-96 sm:w-96"
        />

        <div className="reveal relative z-10 mx-auto max-w-md text-center">
          {/* Dark rounded square icon with coral dot on top */}
          <div className="mx-auto mb-7 flex h-16 w-16 items-start justify-center rounded-2xl bg-[#292524] pt-2.5 shadow-soft-lg">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FFB7B2]" />
          </div>

          <h2 className="text-[clamp(2rem,4vw,2.75rem)] leading-[1.12] font-normal tracking-[-0.025em] text-[#292524]">
            Pronto para organizar sua semana?
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#78716C] sm:text-base">
            Entre na sua área do aluno para ver os blocos de segunda a domingo e acompanhar seu
            progresso.
          </p>

          {isAuthenticated ? (
            <div className="mt-8">
              <button
                type="button"
                onClick={onAuthenticated}
                className="inline-flex h-12 items-center justify-center rounded-full bg-[#292524] px-8 text-sm font-medium text-white transition-transform duration-200 hover:scale-[1.03]"
              >
                Abrir meu cronograma
              </button>
            </div>
          ) : (
            <div className="mt-8 rounded-[2.5rem] bg-white/85 p-6 shadow-soft-lg backdrop-blur-md sm:p-8">
              <form onSubmit={handleQuickLogin} className="space-y-3" noValidate>
                <label htmlFor="final-email" className="sr-only">
                  Seu e-mail
                </label>
                <input
                  id="final-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Seu e-mail"
                  className="h-12 w-full rounded-full border border-stone-200/70 bg-stone-50 px-5 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
                />
                <label htmlFor="final-password" className="sr-only">
                  Sua senha
                </label>
                <input
                  id="final-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Sua senha"
                  className="h-12 w-full rounded-full border border-stone-200/70 bg-stone-50 px-5 text-sm text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FFE4E1]"
                />

                {formError && (
                  <p
                    role="alert"
                    className="rounded-2xl bg-[#FFE4E1]/70 px-4 py-2.5 text-left text-xs leading-relaxed text-[#7C3E3B]"
                  >
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || googleLoading}
                  className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#292524] text-sm font-medium text-white transition-transform duration-200 hover:scale-[1.03] hover:bg-stone-700 disabled:opacity-70"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Entrando...' : 'Entrar na área do aluno'}
                </button>
              </form>

              <button
                type="button"
                onClick={handleQuickGoogle}
                disabled={submitting || googleLoading}
                className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-stone-200 bg-white text-xs font-medium text-[#292524] transition-colors hover:bg-stone-50 disabled:opacity-70"
              >
                {googleLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#78716C]" />}
                Entrar com Google
              </button>

              <p className="mt-4 text-xs text-[#78716C]">
                Primeiro acesso?{' '}
                <button
                  type="button"
                  onClick={() => onOpenLogin('signup')}
                  className="font-medium text-[#292524] underline underline-offset-4 hover:text-[#D97872]"
                >
                  Criar sua conta
                </button>
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-stone-200/60 px-6 pt-12 pb-28 sm:pb-14">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-7 text-xs text-[#78716C]">
          <SocialPillButtons variant="compact" />

          <div className="flex w-full flex-col items-center justify-between gap-4 sm:flex-row">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FFB7B2]">
                <span className="h-1.5 w-1.5 rounded-full bg-white" />
              </span>
              <span className="font-medium text-[#292524]">Amanda Fernandes</span>
              <span aria-hidden="true">·</span>
              <span>Mentoria de Estudos</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6">
              <a href="#sobre" className="transition-colors hover:text-[#292524]">
                Sobre
              </a>
              <a href="#resultados" className="transition-colors hover:text-[#292524]">
                Resultados
              </a>
              <a href="#como-funciona" className="transition-colors hover:text-[#292524]">
                Como funciona
              </a>
              <a href="#duvidas" className="transition-colors hover:text-[#292524]">
                Dúvidas
              </a>
            </div>

            <span className="font-hand text-xl text-stone-400">feito para estudar em paz</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
