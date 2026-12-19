import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  DEFAULT_DESK_PHOTO,
  DEFAULT_MENTOR_PHOTO,
  SCHEMA_LIMITS,
  type SiteMediaItem,
  type SiteMediaMap,
  type SiteMediaSlotId,
} from '../types';
import { savePortalMentorPhoto } from './mentoriaService';

const SITE_MEDIA_CACHE_KEY = 'amanda_mentoria_site_media_v1';

export interface SiteMediaSlotMeta {
  id: SiteMediaSlotId;
  group: 'perfil' | 'landing';
  label: string;
  location: string;
  description: string;
  defaultUrl?: string;
  defaultFocusX: number;
  defaultFocusY: number;
  defaultAlt: string;
  aspectClass: string;
  isCircle?: boolean;
}

export const SITE_MEDIA_SLOTS: SiteMediaSlotMeta[] = [
  {
    id: 'perfil',
    group: 'perfil',
    label: 'Foto de perfil da mentora',
    location: 'Painel da Mentora + Card principal da Home',
    description:
      'Fonte única exibida tanto no topo do seu painel quanto na foto principal da tela inicial pública.',
    defaultUrl: DEFAULT_MENTOR_PHOTO,
    defaultFocusX: 50,
    defaultFocusY: 20,
    defaultAlt: 'Amanda Fernandes, estudante de Medicina na UFC e mentora com 805 de média no ENEM',
    aspectClass: 'aspect-[4/3.6]',
  },
  {
    id: 'hero',
    group: 'landing',
    label: 'Imagem do Hero / Capa',
    location: 'Topo da página inicial pública',
    description:
      'Foto editorial opcional exibida logo abaixo do subtítulo principal da capa. Remova se preferir o Hero minimalista.',
    defaultFocusX: 50,
    defaultFocusY: 50,
    defaultAlt: 'Ambiente acolhedor de estudos da mentoria Amanda Medeiros',
    aspectClass: 'aspect-[16/7]',
  },
  {
    id: 'resultados',
    group: 'landing',
    label: 'Card de Resultados / Prova Social',
    location: 'Card verde-sálvia "Resultados da mentoria"',
    description:
      'Imagem opcional no topo do card de métricas e resultados da mentoria na home.',
    defaultFocusX: 50,
    defaultFocusY: 50,
    defaultAlt: 'Resultados e aprovações dos mentorados',
    aspectClass: 'aspect-[16/10]',
  },
  {
    id: 'sobre',
    group: 'landing',
    label: 'Imagem da seção Sobre / Como funciona',
    location: 'Seção "Como funciona o seu acompanhamento"',
    description:
      'Foto vertical ao lado do passo a passo de como funciona a mentoria semanal.',
    defaultUrl: DEFAULT_DESK_PHOTO,
    defaultFocusX: 50,
    defaultFocusY: 50,
    defaultAlt: 'Mesa de estudos iluminada pela manhã com caderno aberto e xícara de chá',
    aspectClass: 'aspect-[4/5]',
  },
  {
    id: 'depoimento_1',
    group: 'landing',
    label: 'Foto do Diário · Beatriz S.',
    location: '1º card de depoimento',
    description: 'Retrato ou foto opcional no relato de Beatriz S. (Aprovada em Medicina · UFC).',
    defaultFocusX: 50,
    defaultFocusY: 30,
    defaultAlt: 'Foto de Beatriz S.',
    aspectClass: 'aspect-square',
    isCircle: true,
  },
  {
    id: 'depoimento_2',
    group: 'landing',
    label: 'Foto do Diário · Lucas M.',
    location: '2º card de depoimento',
    description: 'Retrato ou foto opcional no relato de Lucas M.',
    defaultFocusX: 50,
    defaultFocusY: 30,
    defaultAlt: 'Foto de Lucas M.',
    aspectClass: 'aspect-square',
    isCircle: true,
  },
  {
    id: 'depoimento_3',
    group: 'landing',
    label: 'Foto do Diário · Mariana L.',
    location: '3º card de depoimento',
    description: 'Retrato ou foto opcional no relato de Mariana L.',
    defaultFocusX: 50,
    defaultFocusY: 30,
    defaultAlt: 'Foto de Mariana L.',
    aspectClass: 'aspect-square',
    isCircle: true,
  },
  {
    id: 'depoimento_4',
    group: 'landing',
    label: 'Foto do Diário · Clara R.',
    location: '4º card de depoimento',
    description: 'Retrato ou foto opcional no relato de Clara R.',
    defaultFocusX: 50,
    defaultFocusY: 30,
    defaultAlt: 'Foto de Clara R.',
    aspectClass: 'aspect-square',
    isCircle: true,
  },
];

export const SITE_MEDIA_SLOT_MAP = SITE_MEDIA_SLOTS.reduce(
  (acc, item) => ({ ...acc, [item.id]: item }),
  {} as Record<SiteMediaSlotId, SiteMediaSlotMeta>,
);

export const TESTIMONIAL_SLOT_IDS: SiteMediaSlotId[] = [
  'depoimento_1',
  'depoimento_2',
  'depoimento_3',
  'depoimento_4',
];

function isValidSlotId(value: string): value is SiteMediaSlotId {
  return value in SITE_MEDIA_SLOT_MAP;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampZoom(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Number(Math.max(1, Math.min(2, n)).toFixed(2));
}

export function getCachedSiteMedia(): SiteMediaMap {
  try {
    const raw = window.localStorage.getItem(SITE_MEDIA_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: SiteMediaMap = {};
    Object.entries(parsed as Record<string, unknown>).forEach(([key, val]) => {
      if (!isValidSlotId(key) || !val || typeof val !== 'object') return;
      const obj = val as Record<string, unknown>;
      if (typeof obj.imageDataUrl !== 'string' || !obj.imageDataUrl) return;
      const meta = SITE_MEDIA_SLOT_MAP[key];
      result[key] = {
        slotId: key,
        imageDataUrl: obj.imageDataUrl,
        focusX: clampInt(obj.focusX, 0, 100, meta.defaultFocusX),
        focusY: clampInt(obj.focusY, 0, 100, meta.defaultFocusY),
        zoom: clampZoom(obj.zoom),
        altText: typeof obj.altText === 'string' ? obj.altText.slice(0, 200) : meta.defaultAlt,
        ...(typeof obj.legenda === 'string' && obj.legenda.trim()
          ? { legenda: obj.legenda.trim().slice(0, 160) }
          : {}),
      };
    });
    return result;
  } catch {
    return {};
  }
}

function persistSiteMediaCache(map: SiteMediaMap): void {
  try {
    window.localStorage.setItem(SITE_MEDIA_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors (Firestore remains source of truth)
  }
}

export function subscribeSiteMedia(
  onData: (media: SiteMediaMap) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const q = query(collection(db, 'site_midia'), limit(12));
  return onSnapshot(
    q,
    (snapshot) => {
      const next: SiteMediaMap = {};
      snapshot.docs.forEach((docSnap) => {
        if (!isValidSlotId(docSnap.id)) return;
        const raw = docSnap.data() as Record<string, unknown>;
        if (typeof raw.imageDataUrl !== 'string' || !raw.imageDataUrl) return;
        const meta = SITE_MEDIA_SLOT_MAP[docSnap.id];
        next[docSnap.id] = {
          slotId: docSnap.id,
          imageDataUrl: raw.imageDataUrl,
          focusX: clampInt(raw.focusX, 0, 100, meta.defaultFocusX),
          focusY: clampInt(raw.focusY, 0, 100, meta.defaultFocusY),
          zoom: clampZoom(raw.zoom),
          altText: typeof raw.altText === 'string' ? raw.altText.slice(0, 200) : meta.defaultAlt,
          ...(typeof raw.legenda === 'string' && raw.legenda.trim()
            ? { legenda: raw.legenda.trim().slice(0, 160) }
            : {}),
          updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
          updatedAt: raw.updatedAt,
        };
      });
      persistSiteMediaCache(next);
      onData(next);
    },
    (error) => {
      console.error('Firestore site_midia snapshot error:', error);
      onError?.(error);
    },
  );
}

export interface SaveSiteMediaInput {
  slotId: SiteMediaSlotId;
  imageDataUrl: string;
  focusX: number;
  focusY: number;
  zoom: number;
  altText: string;
  legenda?: string;
}

export async function saveSiteMediaSlot(
  mentorUid: string,
  input: SaveSiteMediaInput,
): Promise<void> {
  if (!input.imageDataUrl || input.imageDataUrl.length > SCHEMA_LIMITS.maxPhotoDataUrlLength) {
    throw new Error('A imagem comprimida ultrapassa o limite permitido (tente uma foto menor).');
  }

  const focusX = clampInt(input.focusX, 0, 100, 50);
  const focusY = clampInt(input.focusY, 0, 100, 50);
  const zoom = clampZoom(input.zoom);
  const altText = input.altText.trim().slice(0, 200);
  const legenda = (input.legenda ?? '').trim().slice(0, 160);

  const payload: Record<string, unknown> = {
    slotId: input.slotId,
    imageDataUrl: input.imageDataUrl,
    focusX,
    focusY,
    zoom,
    altText,
    ...(legenda ? { legenda } : {}),
    updatedBy: mentorUid,
    updatedAt: serverTimestamp(),
  };

  const path = `site_midia/${input.slotId}`;
  try {
    await setDoc(doc(db, 'site_midia', input.slotId), payload);
    // Keep legacy configuracoes/portal synchronized when updating the mentor profile photo
    if (input.slotId === 'perfil' && input.imageDataUrl.startsWith('data:image/')) {
      await savePortalMentorPhoto(mentorUid, input.imageDataUrl).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeSiteMediaSlot(
  slotId: SiteMediaSlotId,
): Promise<void> {
  const path = `site_midia/${slotId}`;
  try {
    await deleteDoc(doc(db, 'site_midia', slotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function getMediaTransformStyle(item?: Pick<SiteMediaItem, 'focusX' | 'focusY' | 'zoom'> | null, fallbackX = 50, fallbackY = 50) {
  const fx = item?.focusX ?? fallbackX;
  const fy = item?.focusY ?? fallbackY;
  const zoom = item?.zoom ?? 1;
  return {
    objectPosition: `${fx}% ${fy}%`,
    transform: zoom > 1 ? `scale(${zoom})` : undefined,
    transformOrigin: `${fx}% ${fy}%`,
  };
}
