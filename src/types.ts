export type UserRole = 'mentora' | 'aluno';

export const ADMIN_EMAIL = 'amanda.med.fernandes@gmail.com';

export const DEFAULT_MENTOR_PHOTO = '/src/assets/images/mentor_amanda_portrait_1797709982691.jpg';
export const DEFAULT_DESK_PHOTO = '/src/assets/images/calm_study_corner_1797709982674.jpg';

export type SiteMediaSlotId =
  | 'perfil'
  | 'hero'
  | 'resultados'
  | 'sobre'
  | 'depoimento_1'
  | 'depoimento_2'
  | 'depoimento_3'
  | 'depoimento_4';

export interface SiteMediaItem {
  slotId: SiteMediaSlotId;
  imageDataUrl: string;
  focusX: number; // 0..100
  focusY: number; // 0..100
  zoom: number; // 1.0..2.0
  altText: string;
  legenda?: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export type SiteMediaMap = Partial<Record<SiteMediaSlotId, SiteMediaItem>>;

export type DayKey = 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab' | 'dom';

export type TaskCategory = 'estudo' | 'pratica' | 'revisao' | 'descanso';

export interface DayMeta {
  key: DayKey;
  shortLabel: string;
  label: string;
  moodNote: string;
}

export const DAYS_OF_WEEK: DayMeta[] = [
  { key: 'seg', shortLabel: 'Seg', label: 'Segunda-feira', moodNote: 'Abertura leve e foco claro' },
  { key: 'ter', shortLabel: 'Ter', label: 'Terça-feira', moodNote: 'Bloco denso com pausas reais' },
  { key: 'qua', shortLabel: 'Qua', label: 'Quarta-feira', moodNote: 'Equilíbrio entre teoria e prática' },
  { key: 'qui', shortLabel: 'Qui', label: 'Quinta-feira', moodNote: 'Consolidação e questões' },
  { key: 'sex', shortLabel: 'Sex', label: 'Sexta-feira', moodNote: 'Revisão ativa da semana' },
  { key: 'sab', shortLabel: 'Sáb', label: 'Sábado', moodNote: 'Prática calma e tarde livre' },
  { key: 'dom', shortLabel: 'Dom', label: 'Domingo', moodNote: 'Organização suave e descanso' },
];

export const CATEGORY_META: Record<
  TaskCategory,
  { label: string; surfaceClass: string; textClass: string }
> = {
  estudo: {
    label: 'Teoria',
    surfaceClass: 'bg-[#E8EFE8]/70',
    textClass: 'text-[#3F513F]',
  },
  pratica: {
    label: 'Questões',
    surfaceClass: 'bg-[#FFE4E1]/70',
    textClass: 'text-[#7C3E3B]',
  },
  revisao: {
    label: 'Revisão',
    surfaceClass: 'bg-[#EFEDF4]',
    textClass: 'text-[#4E4661]',
  },
  descanso: {
    label: 'Pausa',
    surfaceClass: 'bg-stone-100',
    textClass: 'text-stone-600',
  },
};

/** Validation bounds kept strictly in sync with firebase-blueprint.json */
export const SCHEMA_LIMITS = {
  displayNameMax: 120,
  emailMax: 200,
  metaMax: 120,
  focoSemanalMax: 160,
  weeklyGoalLabelMax: 120,
  subjectMax: 80,
  titleMax: 140,
  descriptionMax: 400,
  semanaRefMax: 80,
  tituloSemanaMax: 120,
  areaFeedbackMax: 500,
  observacaoErrosMax: 280,
  feedbackGeralMax: 600,
  assuntoErroMax: 140,
  anotacaoErroMax: 500,
  temaRedacaoMax: 200,
  feedbackMentoraMax: 600,
  totalPorArea: 45,
  competenciaMax: 200,
  redacaoTotalMax: 1000,
  maxFocusLogMinutes: 180,
  maxPhotoDataUrlLength: 350000,
  googleIdMax: 200,
  timePattern: /^([01][0-9]|2[0-3]):[0-5][0-9]$/,
  datePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  idPattern: /^[a-zA-Z0-9_\-]+$/,
} as const;

export const SOCIAL_LINKS = {
  whatsapp:
    'https://wa.me/558594268664?text=Oi!%20Vi%20o%20site%20da%20mentoria%20e%20gostaria%20de%20saber%20mais',
  instagram: 'https://instagram.com/amanda_fernds',
} as const;

export const MENTOR_CREDENTIALS = {
  enemScore: '805 de média no ENEM',
  formation: 'Medicina · UFC',
} as const;

export interface Usuario {
  uid: string;
  nome: string;
  email: string;
  papel: UserRole;
  alunoId?: string;
  weeklyGoalLabel?: string;
  totalFocusMinutes?: number;
  totalFocusSessions?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Mentorado {
  id: string;
  nome: string;
  email: string;
  meta?: string;
  focoSemanal?: string;
  status: 'ativo' | 'pausado';
  hasSeededSchedule: boolean;
  usuarioUid?: string;
  criadoPor: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MentoradoInput {
  nome: string;
  email: string;
  meta?: string;
  focoSemanal?: string;
  status: 'ativo' | 'pausado';
}

export interface ScheduleTask {
  id: string;
  alunoId: string;
  day: DayKey;
  startTime: string;
  endTime: string;
  subject: string;
  title: string;
  description: string;
  category: TaskCategory;
  completed: boolean;
  googleEventId?: string;
  googleCalendarId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TaskInput {
  day: DayKey;
  startTime: string;
  endTime: string;
  subject: string;
  title: string;
  description: string;
  category: TaskCategory;
}

export type EnemAreaKey = 'matematica' | 'naturezas' | 'humanas' | 'linguagens';

export type NaturezasSubareaKey = 'biologia' | 'quimica' | 'fisica';

export type TipoErroKey = 'desatencao' | 'descuido' | 'conteudo' | 'interpretacao';

export type SimuladoErroCategoriaKey = 'descuido' | 'conteudo' | 'interpretacao' | 'emocional';

export interface SimuladoErrosBreakdown {
  descuido: number;
  conteudo: number;
  interpretacao: number;
  emocional: number;
}

export interface SimuladoNaturezasBreakdown {
  biologia: number;
  quimica: number;
  fisica: number;
}

export type FaixaId = 'iniciante' | 'branca' | 'verde' | 'azul' | 'marrom' | 'preta';

export type PeriodoPanorama = 'semanal' | 'mensal' | 'anual';

export interface SimuladoAreaEntry {
  acertos: number;
  faixa: FaixaId;
  erros?: SimuladoErrosBreakdown;
  subareasNaturezas?: SimuladoNaturezasBreakdown;
  observacaoErros?: string;
  feedback?: string;
}

export type SimuladoAreasMap = Partial<Record<EnemAreaKey, SimuladoAreaEntry>>;

export interface SimuladoRegistro {
  id: string;
  alunoId: string;
  semanaRef: string;
  tituloSemana?: string;
  dataAplicacao?: string;
  totalPorArea: number;
  areas: SimuladoAreasMap;
  fotoGabaritoDataUrl?: string;
  feedbackGeral?: string;
  criadoPorUid?: string;
  criadoPorPapel?: UserRole;
  isLegacy?: boolean;
  legacyResumo?: {
    acertos: number;
    totalQuestoes: number;
    observacao?: string;
  };
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SimuladoSaveInput {
  semanaRef: string;
  tituloSemana?: string;
  dataAplicacao?: string;
  fotoGabaritoDataUrl?: string;
  areas: Partial<
    Record<
      EnemAreaKey,
      {
        acertos: number;
        erros: SimuladoErrosBreakdown;
        subareasNaturezas?: SimuladoNaturezasBreakdown;
        observacaoErros?: string;
        feedback?: string;
      }
    >
  >;
  feedbackGeral?: string;
}

export interface ErroRegistro {
  id: string;
  alunoId: string;
  dataAplicacao: string;
  semanaRef: string;
  area: EnemAreaKey;
  subareaNaturezas?: NaturezasSubareaKey;
  tipoErro: TipoErroKey;
  assunto: string;
  anotacao: string;
  revisado: boolean;
  feedbackMentora?: string;
  criadoPorUid?: string;
  criadoPorPapel?: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ErroSaveInput {
  dataAplicacao: string;
  semanaRef: string;
  area: EnemAreaKey;
  subareaNaturezas?: NaturezasSubareaKey;
  tipoErro: TipoErroKey;
  assunto: string;
  anotacao: string;
  revisado: boolean;
  feedbackMentora?: string;
}

export interface RedacaoRegistro {
  id: string;
  alunoId: string;
  tema: string;
  dataAplicacao: string;
  semanaRef: string;
  c1: number;
  c2: number;
  c3: number;
  c4: number;
  c5: number;
  notaTotal: number;
  feedbackMentora?: string;
  criadoPorUid?: string;
  criadoPorPapel?: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RedacaoSaveInput {
  tema: string;
  dataAplicacao: string;
  semanaRef: string;
  c1: number;
  c2: number;
  c3: number;
  c4: number;
  c5: number;
  feedbackMentora?: string;
}
