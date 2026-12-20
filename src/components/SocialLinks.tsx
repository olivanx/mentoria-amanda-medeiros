import { SOCIAL_LINKS } from '../types';

export function WhatsAppIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.5 11.7a8.5 8.5 0 0 1-12.5 7.5L3.5 20.5l1.3-4.3A8.5 8.5 0 1 1 20.5 11.7Z" />
      <path d="M9.4 9.2c.2-.4.5-.4.7-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4-.1.6l-.5.6c-.1.1-.1.3 0 .5.4.7 1.1 1.4 1.9 1.8.2.1.4.1.5 0l.6-.6c.2-.2.4-.2.6-.1l1.5.7c.3.1.4.3.4.5v.5c0 .3-.1.6-.5.8-.5.3-1.4.4-2.5-.1a9.2 9.2 0 0 1-3.8-3.6c-.6-1-.5-1.9-.2-2.6Z" />
    </svg>
  );
}

export function InstagramIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect width="18" height="18" x="3" y="3" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

interface SocialPillButtonsProps {
  variant?: 'default' | 'compact' | 'navbar';
  className?: string;
}

const pillSizes = {
  default: 'h-11 gap-2.5 px-6 text-sm',
  compact: 'h-10 gap-2 px-4 text-xs',
  navbar: 'h-11 min-w-11 gap-2 px-3 text-sm lg:px-0',
};

export function SocialPillButtons({ variant = 'default', className }: SocialPillButtonsProps) {
  const inNavbar = variant === 'navbar';
  const baseClass = `inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full font-medium shadow-soft transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 ${pillSizes[variant]}`;
  const iconSize = variant === 'compact' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  return (
    <div className={`flex-wrap items-center justify-center ${inNavbar ? 'gap-2' : 'gap-3'} ${className ?? 'flex'}`}>
      <a
        href={SOCIAL_LINKS.whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        title={inNavbar ? 'WhatsApp' : undefined}
        className={`${baseClass} bg-[#E8EFE8] text-[#292524] hover:bg-[#DAE5DA] focus-visible:outline-[#4F614F]`}
      >
        <WhatsAppIcon className={`${iconSize} text-[#3F513F]`} />
        <span className={inNavbar ? 'lg:sr-only' : undefined}>{inNavbar ? 'WhatsApp' : 'Falar no WhatsApp'}</span>
      </a>

      <a
        href={SOCIAL_LINKS.instagram}
        target="_blank"
        rel="noopener noreferrer"
        title={inNavbar ? 'Instagram' : undefined}
        className={`${baseClass} bg-[#EFEDF4] text-[#292524] hover:bg-[#E4E0ED] focus-visible:outline-[#574E6B]`}
      >
        <InstagramIcon className={`${iconSize} text-[#574E6B]`} />
        <span className={inNavbar ? 'lg:sr-only' : undefined}>{inNavbar ? 'Instagram' : 'Seguir no Instagram'}</span>
      </a>
    </div>
  );
}
