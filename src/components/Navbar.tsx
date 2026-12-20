import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { SocialPillButtons } from './SocialLinks';

interface NavbarProps {
  isAuthenticated: boolean;
  primaryLabel?: string;
  onOpenLogin: () => void;
  onGoToDashboard: () => void;
}

const NAV_LINKS = [
  { href: '#sobre', label: 'Sobre' },
  { href: '#resultados', label: 'Resultados' },
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#duvidas', label: 'Dúvidas' },
];

export function Navbar({
  isAuthenticated,
  primaryLabel,
  onOpenLogin,
  onGoToDashboard,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handlePrimaryClick = () => {
    setMobileMenuOpen(false);
    if (isAuthenticated) {
      onGoToDashboard();
    } else {
      onOpenLogin();
    }
  };

  return (
    <header className="fixed top-4 right-0 left-0 z-40 flex flex-col items-center px-2 min-[360px]:px-4">
      <nav
        aria-label="Navegação principal"
        className="glass-bar flex h-14 w-full max-w-4xl items-center justify-between gap-2 rounded-full px-2.5 sm:gap-4 sm:px-4 lg:gap-6"
      >
        {/* Zone 1: Circular coral dot logo + single-line wordmark */}
        <a
          href="#inicio"
          className="flex min-w-0 items-center gap-2 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFB7B2] sm:gap-2.5"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FFB7B2]"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-white" />
          </span>
          <span className="truncate text-sm font-medium tracking-tight text-[#292524] sm:text-[15px]">
            Amanda Medeiros
          </span>
        </a>

        {/* Zone 2: Desktop single-line nav links */}
        <div className="hidden items-center gap-5 lg:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="shrink-0 whitespace-nowrap text-[14px] font-medium text-[#57534E] transition-colors duration-200 hover:text-[#292524] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFB7B2]"
            >
              {link.label}
            </a>
          ))}
        </div>

        {/* Zone 3: Single primary pill action + mobile drawer trigger */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <SocialPillButtons variant="navbar" className="hidden lg:flex" />
          <button
            type="button"
            onClick={handlePrimaryClick}
            className="inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-[#292524] px-3 text-[14px] font-medium text-white transition-all duration-200 hover:scale-[1.03] hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524] sm:px-5"
          >
            {isAuthenticated ? (
              <>
                <span className="sm:hidden">Painel</span>
                <span className="hidden sm:inline">{primaryLabel || 'Meu cronograma'}</span>
              </>
            ) : 'Entrar'}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#292524] transition-colors hover:bg-stone-100/80 lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {/* Mobile navigation sheet */}
      {mobileMenuOpen && (
        <div className="glass-bar mt-2 max-h-[calc(100dvh-6rem)] w-full max-w-4xl overflow-y-auto rounded-[2rem] p-5 lg:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-2xl px-4 text-[15px] font-medium text-[#292524] transition-colors hover:bg-[#FDFCF8]"
              >
                {link.label}
              </a>
            ))}
          </div>
          <SocialPillButtons variant="navbar" className="mt-3 flex border-t border-stone-200/70 pt-3" />
        </div>
      )}
    </header>
  );
}
