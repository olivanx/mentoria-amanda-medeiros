import type { TaskInput } from '../types';

export interface ScenarioCardItem {
  timeLabel: string;
  description: string;
}

export const SCENARIO_CARDS: ScenarioCardItem[] = [
  {
    timeLabel: 'Segunda, 07:00',
    description: 'Começar a semana sabendo exatamente o que estudar',
  },
  {
    timeLabel: 'Terça, 14:30',
    description: 'Encaixar teoria e pausa real sem culpa na agenda',
  },
  {
    timeLabel: 'Quarta, 19:30',
    description: 'Chegar da escola ou trabalho com o bloco já pronto',
  },
  {
    timeLabel: 'Sexta, 16:00',
    description: 'Revisar os pontos certos antes do fim de semana',
  },
  {
    timeLabel: 'Sábado, 09:00',
    description: 'Fazer prática tranquila e ter a tarde inteira livre',
  },
  {
    timeLabel: 'Domingo, 18:00',
    description: 'Olhar a semana concluída e respirar em paz',
  },
];

export const MENTOR_RESULTS = [
  {
    value: '94%',
    label: 'de constância semanal',
    detail: 'Média nas primeiras 12 semanas de acompanhamento.',
  },
  {
    value: '180+',
    label: 'cronogramas guiados',
    detail: 'Rotinas moldadas para quem estuda, trabalha ou recomeça.',
  },
  {
    value: '+140',
    label: 'pontos em redação',
    detail: 'Evolução média entre o primeiro e o quarto ciclo.',
  },
  {
    value: '7 dias',
    label: 'incluindo fim de semana',
    detail: 'Sábado planejado com leveza e domingo de descanso real.',
  },
];

export const MINI_SCHEDULE_PREVIEW = [
  { day: 'Seg', time: '08:00', subject: 'Biologia', task: 'Fisiologia humana', tone: 'bg-white/90' },
  { day: 'Qua', time: '19:30', subject: 'Redação', task: 'Esqueleto argumentativo', tone: 'bg-white/80' },
  { day: 'Sex', time: '15:00', subject: 'Matemática', task: 'Lista comentada de funções', tone: 'bg-white/80' },
  { day: 'Sáb', time: '09:00', subject: 'Simulado', task: 'Correção de erros leves', tone: 'bg-white/75' },
  { day: 'Dom', time: '18:00', subject: 'Planejamento', task: 'Checklist da semana', tone: 'bg-white/75' },
];

export const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    title: 'Mapeamos sua rotina real',
    body: 'Em vez de metas impossíveis, partimos das horas que você realmente tem — respeitando sono, trabalho, escola e descanso.',
  },
  {
    number: '02',
    title: 'Cronograma semana a semana',
    body: 'Todo domingo você recebe blocos claros de segunda a domingo, com horário, matéria e orientação prática do que fazer.',
  },
  {
    number: '03',
    title: 'Ajustes leves sem culpa',
    body: 'Perdeu um dia? Não vira bola de neve. Reorganizamos os blocos na conversa e seguimos mantendo a constância.',
  },
];

export interface TestimonialItem {
  quote: string;
  author: string;
  context: string;
  rotation: string;
}

export const DIARY_TESTIMONIALS: TestimonialItem[] = [
  {
    quote:
      'Antes eu passava mais tempo montando planilhas coloridas do que estudando de verdade. Hoje abro o portal, vejo meu bloco do dia e termino com a sensação de dever cumprido.',
    author: 'Beatriz S.',
    context: 'Aprovada em Medicina · UFC',
    rotation: 'md:-rotate-[1deg]',
  },
  {
    quote:
      'Eu trabalho o dia inteiro e achava que não ia dar conta de estudar para o vestibular. Ter sábados e domingos equilibrados mudou completamente minha ansiedade.',
    author: 'Lucas M.',
    context: 'Mentorado há 8 meses',
    rotation: 'md:rotate-[1deg]',
  },
  {
    quote:
      'A maior diferença foi o tom humano. Quando tive uma semana difícil na escola, a Amanda ajustou tudo comigo sem aquela cobrança que me fazia desistir.',
    author: 'Mariana L.',
    context: '3º ano do Ensino Médio',
    rotation: 'md:rotate-[1deg]',
  },
  {
    quote:
      'Marcar cada tarefa concluída virou meu ritual favorito da noite. Pela primeira vez na vida sinto que tenho direção e ainda consigo descansar aos domingos.',
    author: 'Clara R.',
    context: 'Vestibulanda · 2º ciclo',
    rotation: 'md:-rotate-[1deg]',
  },
];

export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Como funciona a atualização do meu cronograma?',
    answer:
      'Seu cronograma fica disponível aqui no portal de segunda a domingo. A cada semana revisamos o que foi concluído, ajustamos prioridades e reorganizamos os blocos conforme sua disponibilidade real.',
  },
  {
    question: 'A mentoria serve para quem tem pouco tempo por dia?',
    answer:
      'Sim. A proposta nasceu exatamente para evitar rotinas irreais de 12 horas. Trabalhamos com blocos objetivos de 45 a 90 minutos para que você consiga avançar mesmo trabalhando ou cursando o ensino médio.',
  },
  {
    question: 'E se eu não conseguir cumprir um dia da semana?',
    answer:
      'Nada de acumular culpa. Você pode editar ou reagendar qualquer bloco diretamente no painel, e nas revisões semanais realinhamos o que ficou pendente de forma tranquila.',
  },
  {
    question: 'Como entro na área do aluno pela primeira vez?',
    answer:
      'Clique em "Entrar" no topo da página ou no formulário abaixo. Você pode acessar com sua conta de e-mail e senha (ou com Google em um clique) e já carregar sua semana modelo para começar.',
  },
  {
    question: 'Os fins de semana também entram no planejamento?',
    answer:
      'Sim. Sábado e domingo aparecem explicitamente no cronograma, equilibrando prática leve, revisão de erros e momentos protegidos de descanso para começar a segunda-feira renovado.',
  },
];

/** Exactly 10 starter blocks spanning Monday through Sunday (respects <= 10 doc batch seed budget). */
export const STARTER_WEEKLY_TASKS: TaskInput[] = [
  {
    day: 'seg',
    startTime: '08:00',
    endTime: '09:30',
    subject: 'Biologia',
    title: 'Fisiologia humana: sistema nervoso',
    description: 'Ler resumo curto e anotar os principais neurotransmissores em flashcards.',
    category: 'estudo',
  },
  {
    day: 'seg',
    startTime: '19:00',
    endTime: '20:00',
    subject: 'Matemática',
    title: 'Razão, proporção e escala',
    description: 'Resolver 10 questões recentes marcando apenas o erro de interpretação.',
    category: 'pratica',
  },
  {
    day: 'ter',
    startTime: '08:30',
    endTime: '10:00',
    subject: 'Química',
    title: 'Estequiometria básica aplicada',
    description: 'Revisar balanceamento e fazer 8 exercícios progressivos com calma.',
    category: 'estudo',
  },
  {
    day: 'qua',
    startTime: '19:30',
    endTime: '21:00',
    subject: 'Redação',
    title: 'Rascunho e projeto de texto',
    description: 'Montar introdução e dois argumentos com repertório sociocultural simples.',
    category: 'pratica',
  },
  {
    day: 'qui',
    startTime: '09:00',
    endTime: '10:30',
    subject: 'Física',
    title: 'Cinemática e leitura de gráficos',
    description: 'Resolver exercícios focando em área sob o gráfico e unidades no SI.',
    category: 'estudo',
  },
  {
    day: 'qui',
    startTime: '16:30',
    endTime: '17:30',
    subject: 'História',
    title: 'Revisão ativa: Brasil República',
    description: 'Fazer mapa mental de uma página e checar lacunas com 6 questões.',
    category: 'revisao',
  },
  {
    day: 'sex',
    startTime: '15:00',
    endTime: '16:15',
    subject: 'Linguagens',
    title: 'Interpretação de textos literários',
    description: 'Praticar 12 questões sem pressa, grifando o comando antes das alternativas.',
    category: 'pratica',
  },
  {
    day: 'sex',
    startTime: '17:00',
    endTime: '17:45',
    subject: 'Revisão geral',
    title: 'Caderno de erros da semana',
    description: 'Rever os 3 pontos que mais exigiram atenção entre segunda e quinta.',
    category: 'revisao',
  },
  {
    day: 'sab',
    startTime: '09:00',
    endTime: '10:45',
    subject: 'Simulado leve',
    title: 'Bloco cronometrado de 25 questões',
    description: 'Escolher uma área com mais dificuldade e corrigir logo em seguida. Tarde livre.',
    category: 'pratica',
  },
  {
    day: 'dom',
    startTime: '18:00',
    endTime: '18:45',
    subject: 'Planejamento & pausa',
    title: 'Checklist suave da próxima semana',
    description: 'Anotar compromissos fixos, ajustar horários e descansar cedo.',
    category: 'descanso',
  },
];
