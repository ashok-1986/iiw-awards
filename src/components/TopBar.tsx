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

export function TopBar({
  brandTitle,
  activeView,
  onNavigate,
  session,
  onSignOut,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: AppView; label: string }[] = session?.isAdmin
    ? [
        { id: 'nominate', label: 'Nominate' },
        { id: 'jury', label: 'Jury' },
        { id: 'showcase', label: 'Showcase' },
        { id: 'vote', label: 'Vote' },
        { id: 'rsvp', label: 'RSVP' },
      ]
    : session?.isJury
      ? [
          { id: 'nominate', label: 'Nominate' },
          { id: 'jury', label: 'Jury' },
        ]
      : [{ id: 'nominate', label: 'Nominate' }];

  const handlePrimaryAction = () => {
    if (session?.isAdmin) {
      onNavigate('admin');
      return;
    }
    if (session?.isJury) {
      onNavigate('jury');
      return;
    }
    onNavigate('jury');
  };

  return (
    <header className="royal-gloss-header sticky top-0 z-40 border-b border-[#C59B27]/40 backdrop-blur-md no-print">
      <div className="h-[3px] w-full bg-gradient-to-r from-[#4A0E1B] via-[#E2BE57] to-[#4A0E1B]" />
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-3 px-4 py-2.5 sm:gap-6 sm:px-6">
        {/* Zone 1: Transparent client emblem logo */}
        <button
          type="button"
          onClick={() => onNavigate('nominate')}
          aria-label={brandTitle}
          className="flex items-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7A1426]"
        >
          <img
            src="/assets/aistudio/iiw-logo-transparent.png"
            alt="Inspiring Indian Women (IIW)"
            className="h-12 w-auto md:h-14 object-contain drop-shadow-[0_2px_4px_rgba(74,14,27,0.12)]"
          />
        </button>

        {/* Zone 2: Role-based navigation (solo Nominate for public visitors) */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7A1426] ${
                  active
                    ? 'text-[#7A1426] font-semibold'
                    : 'text-[#6E6164] hover:text-[#1E1619]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-gradient-to-r from-[#C59B27] via-[#E2BE57] to-[#C59B27]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button + optional sign out for non-admin jurors */}
        <div className="flex items-center gap-2 shrink-0 sm:gap-3">
          {session && !session.isAdmin && (
            <button
              type="button"
              onClick={onSignOut}
              className="hidden sm:inline-flex px-3 py-2 text-xs font-medium text-[#6E6164] hover:text-[#7A1426] cursor-pointer whitespace-nowrap"
            >
              Sign Out
            </button>
          )}

          <button
            type="button"
            onClick={handlePrimaryAction}
            className={`royal-gloss-btn-crimson px-3 py-2 text-xs sm:px-4 font-semibold tracking-wide text-[#FBF8F3] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A1426] ${
              activeView === 'admin' || activeView === 'jury'
                ? 'ring-1 ring-[#E2BE57]/70'
                : ''
            }`}
          >
            {session?.isAdmin
              ? 'Admin Console'
              : session?.isJury
                ? 'Jury Portal'
                : 'Jury / Admin Sign In'}
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="flex h-10 w-10 items-center justify-center border border-[#E0D4C1] bg-[#FFFDFA] text-[#4A0E1B] md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="border-t border-[#E0D4C1] bg-[#FAF6EE] px-6 py-4 md:hidden"
        >
          <div className="flex flex-col gap-2">
            {navItems.map((item) => {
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
                      ? 'bg-[#F1EAE0] text-[#7A1426] font-semibold'
                      : 'text-[#1E1619] hover:bg-[#F1EAE0]/60'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && <span className="text-xs text-[#8C6A12]">Active</span>}
                </button>
              );
            })}
            {session && !session.isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  setMobileMenuOpen(false);
                }}
                className="flex min-h-[44px] items-center px-3 text-left text-sm font-medium text-[#6E6164] hover:text-[#7A1426]"
              >
                Sign Out ({session.email})
              </button>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
