import React, { useState } from 'react';
import { LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { useTheme } from './ThemeContext';
import { ROLE_LABELS, UserRole } from '../lib/types';

export interface NavSectionItem {
  id: string;
  label: string;
}

interface AppShellProps {
  workspaceTitle: string;
  userName: string;
  userEmail: string;
  role: UserRole;
  collegeName?: string;
  navItems: NavSectionItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  onGoHome: () => void;
  onLogout: () => Promise<void>;
  children: React.ReactNode;
}

export function AppShell({
  workspaceTitle,
  userName,
  userEmail,
  role,
  collegeName,
  navItems,
  activeNavId,
  onSelectNav,
  onGoHome,
  onLogout,
  children,
}: AppShellProps) {
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <button
            type="button"
            onClick={onGoHome}
            className="text-left text-lg font-bold tracking-tight text-[#1C1E1C] dark:text-[#F2EFE9] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F4A38] rounded"
          >
            CEMS
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-2 rounded-lg text-[#5C615C] hover:bg-[#F3EFE9] dark:text-[#A1A69F] dark:hover:bg-[#202420]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-2 space-y-1 border-b border-[#E5E0D8] dark:border-[#2A2F2A] pb-4">
          <p className="text-xs font-medium text-[#5C615C] dark:text-[#A1A69F] truncate">
            {collegeName || 'Platform Governance'}
          </p>
          <p className="text-sm font-semibold text-[#1C1E1C] dark:text-[#F2EFE9] truncate">
            {ROLE_LABELS[role]}
          </p>
        </div>

        <nav aria-label="Workspace navigation" className="space-y-1">
          {navItems.map((item) => {
            const active = item.id === activeNavId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F4A38] ${
                  active
                    ? 'bg-[#1F4A38] text-white dark:bg-[#3E8B6B]'
                    : 'text-[#5C615C] hover:text-[#1C1E1C] hover:bg-[#F3EFE9] dark:text-[#A1A69F] dark:hover:text-[#F2EFE9] dark:hover:bg-[#202420]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-[#E5E0D8] dark:border-[#2A2F2A] pt-4">
        <div className="px-2">
          <p className="text-sm font-medium text-[#1C1E1C] dark:text-[#F2EFE9] truncate">
            {userName}
          </p>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] truncate">{userEmail}</p>
        </div>
        <button
          type="button"
          onClick={() => void onLogout()}
          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-[#5C615C] hover:text-[#DC2626] hover:bg-[#F3EFE9] dark:text-[#A1A69F] dark:hover:text-[#F87171] dark:hover:bg-[#202420] transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] text-[#1C1E1C] dark:text-[#F2EFE9] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#E5E0D8] dark:border-[#2A2F2A] bg-white dark:bg-[#181B18]">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw] bg-white dark:bg-[#181B18] border-r border-[#E5E0D8] dark:border-[#2A2F2A] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-[#E5E0D8] dark:border-[#2A2F2A] bg-white/95 dark:bg-[#181B18]/95 backdrop-blur-sm px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-[#5C615C] hover:bg-[#F3EFE9] dark:text-[#A1A69F] dark:hover:bg-[#202420] min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold truncate">{workspaceTitle}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              className="p-2.5 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-[#5C615C] dark:text-[#A1A69F] hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
