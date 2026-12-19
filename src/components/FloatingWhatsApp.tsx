import { SOCIAL_LINKS } from '../types';
import { WhatsAppIcon } from './SocialLinks';

export function FloatingWhatsApp() {
  return (
    <a
      href={SOCIAL_LINKS.whatsapp}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar no WhatsApp da mentoria"
      className="glass-fab group fixed right-6 bottom-6 z-40 inline-flex h-12 min-h-[48px] items-center gap-2.5 rounded-full pr-4 pl-2 text-sm font-medium text-[#292524] transition-all duration-300 ease-out hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524]"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8EFE8] text-[#3F513F] transition-colors duration-300 group-hover:bg-white">
        <WhatsAppIcon className="h-4 w-4" />
      </span>
      <span className="whitespace-nowrap text-[13px] sm:text-sm">WhatsApp</span>
    </a>
  );
}
