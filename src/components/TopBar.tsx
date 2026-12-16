import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppView, UserSession } from '../types.ts';

interface TopBarProps {
  brandTitle: string;
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  session: UserSession | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'showcase', label: 'Showcase' },
  { id: 'nominate', label: 'Nominate' },
  { id: 'vote', label: 'Vote' },
  { id: 'jury', label: 'Jury' },
  { id: 'rsvp', label: 'RSVP' },
];

export function TopBar({
  brandTitle,
  activeView,
  onNavigate,
  session,
  onSignIn,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handlePrimaryAction = () => {
    if (session?.isAdmin) {
      onNavigate('admin');
      return;
    }
    if (session) {
      onNavigate('admin');
      return;
    }
    onSignIn();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#D4AF37]/20 bg-[#0B0B0D]/95 backdrop-blur-sm no-print">
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-8 px-6 py-4">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('showcase')}
          className="font-editorial text-xl md:text-2xl font-semibold tracking-tight text-[#F5F2EB] hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4AF37]"
        >
          {brandTitle}
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4AF37] ${
                  active
                    ? 'text-[#D4AF37]'
                    : 'text-[#A8A298] hover:text-[#F5F2EB]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#D4AF37]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action button + mobile drawer toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handlePrimaryAction}
            className={`px-4 py-2 text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37] ${
              activeView === 'admin'
                ? 'bg-[#E5C158] text-[#0B0B0D]'
                : 'bg-[#D4AF37] text-[#0B0B0D] hover:bg-[#E5C158]'
            }`}
          >
            {session ? (session.isAdmin ? 'Admin' : 'Account') : 'Sign In'}
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="flex h-10 w-10 items-center justify-center border border-white/15 text-[#F5F2EB] md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="border-t border-white/10 bg-[#111115] px-6 py-4 md:hidden"
        >
          <div className="flex flex-col gap-2">
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex min-h-[44px] items-center justify-between px-3 text-left text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#1D1D24] text-[#D4AF37]'
                      : 'text-[#F5F2EB] hover:bg-[#16161B]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && <span className="text-xs text-[#D4AF37]">Active</span>}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
