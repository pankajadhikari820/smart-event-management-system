import React, { useState } from 'react';
import {
  Bell,
  Building2,
  Calendar,
  Compass,
  Home,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  ScanLine,
  Sun,
  X,
} from 'lucide-react';
import { ClubMember, Institution, NotificationItem, UserProfile } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { MediaFrame } from '../ui/MediaFrame';

export type WorkspacePortal = 'institution_head' | 'club' | 'student';

export interface NavItem {
  id: string;
  label: string;
  group?: string;
  icon: React.ReactNode;
  badge?: number;
}

interface AppShellProps {
  profile: UserProfile;
  institution: Institution | null;
  activePortal: WorkspacePortal;
  availablePortals: { id: WorkspacePortal; label: string }[];
  onSwitchPortal: (portal: WorkspacePortal) => void;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  notifications: NotificationItem[];
  pendingInvitations?: ClubMember[];
  onGoPublicHome: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export function AppShell({
  profile,
  institution,
  activePortal,
  availablePortals,
  onSwitchPortal,
  navItems,
  activeTab,
  onSelectTab,
  notifications,
  pendingInvitations = [],
  onGoPublicHome,
  onLogout,
  children,
}: AppShellProps) {
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length + pendingInvitations.length;

  // Group nav items cleanly
  const groupedItems = navItems.reduce<{ group: string; items: NavItem[] }[]>((acc, item) => {
    const groupName = item.group || 'Workspace';
    const found = acc.find((g) => g.group === groupName);
    if (found) {
      found.items.push(item);
    } else {
      acc.push({ group: groupName, items: [item] });
    }
    return acc;
  }, []);

  const SidebarBody = ({ isMobile = false }: { isMobile?: boolean }) => (
    <div className="flex flex-col h-full bg-white dark:bg-[#181B18] border-r border-[#E5E0D8] dark:border-[#2A2F2A]">
      {/* Institution Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#E5E0D8] dark:border-[#2A2F2A] shrink-0">
        <button
          type="button"
          onClick={onGoPublicHome}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
        >
          {institution?.logoUrl ? (
            <MediaFrame
              src={institution.logoUrl}
              alt={institution.name}
              className="w-8 h-8 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-[#1F4A38] dark:bg-[#3E8B6B] text-[#FAF8F5] dark:text-[#111311] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
          )}
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="text-xs font-extrabold font-display tracking-tight text-[#1C1E1C] dark:text-[#F2EFE9] truncate group-hover:text-[#1F4A38] dark:group-hover:text-[#86C4A6]">
                {institution?.name || profile.institutionName || 'CEMS Campus'}
              </p>
              <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] truncate">
                {institution?.type || 'Centralized Portal'}
              </p>
            </div>
          )}
        </button>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="p-2 rounded-lg text-[#5C615C] hover:bg-[#F3EFE9] dark:hover:bg-[#202420]"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-[#5C615C] hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] hover:bg-[#F3EFE9] dark:hover:bg-[#202420] cursor-pointer"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Portal Switcher */}
      {availablePortals.length > 1 && (!collapsed || isMobile) && (
        <div className="p-3 border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#5C615C] dark:text-[#A1A69F] mb-1.5 px-1">
            Workspace View
          </label>
          <select
            aria-label="Switch workspace portal"
            value={activePortal}
            onChange={(e) => {
              onSwitchPortal(e.target.value as WorkspacePortal);
              setMobileOpen(false);
            }}
            className="cems-input text-xs font-medium bg-[#FAF8F5] dark:bg-[#111311] py-1.5"
          >
            {availablePortals.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Grouped Navigation Items */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-5" aria-label="Workspace navigation">
        {groupedItems.map((section) => (
          <div key={section.group} className="space-y-1">
            {(!collapsed || isMobile) && (
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-[#5C615C] dark:text-[#A1A69F]">
                {section.group}
              </p>
            )}
            {section.items.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    setMobileOpen(false);
                  }}
                  title={collapsed && !isMobile ? item.label : undefined}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1F4A38] text-[#FAF8F5] dark:bg-[#3E8B6B] dark:text-[#111311] shadow-xs'
                      : 'text-[#464B46] dark:text-[#C4C8C2] hover:bg-[#F3EFE9] dark:hover:bg-[#202420]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </span>
                  {(!collapsed || isMobile) && item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-md tabular-nums ${
                        active
                          ? 'bg-white/20 text-white dark:bg-[#111311]/20 dark:text-[#111311]'
                          : 'bg-[#C86442] text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Profile Footer */}
      <div className="p-3 border-t border-[#E5E0D8] dark:border-[#2A2F2A] space-y-2 shrink-0">
        {(!collapsed || isMobile) && (
          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A]">
            <div className="w-8 h-8 rounded-full bg-[#EAE6F5] dark:bg-[#272336] text-[#4A3E73] dark:text-[#CFC6EE] flex items-center justify-center text-xs font-bold shrink-0">
              {profile.fullName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#1C1E1C] dark:text-[#F2EFE9] truncate">
                {profile.fullName}
              </p>
              <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] truncate">
                {profile.role}
              </p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#9E2A22] dark:text-[#E98A84] hover:bg-[#FBECEB] dark:hover:bg-[#311716] transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF8F5] dark:bg-[#111311] text-[#1C1E1C] dark:text-[#F2EFE9]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <SidebarBody />
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div className="fixed inset-0 bg-[#111311]/55" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            <SidebarBody isMobile />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 bg-[#FAF8F5]/90 dark:bg-[#111311]/90 backdrop-blur border-b border-[#E5E0D8] dark:border-[#2A2F2A] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#5C615C] hover:bg-[#F3EFE9] dark:hover:bg-[#202420]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1F4A38] dark:text-[#86C4A6] truncate">
                {institution?.name || profile.institutionName || 'CEMS Institutional Portal'}
              </p>
              <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] truncate hidden sm:block">
                {availablePortals.find((p) => p.id === activePortal)?.label || 'Workspace'} · Academic Year{' '}
                {institution?.academicYear || '2026-2027'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab('notifications')}
              aria-label="Notifications"
              className="relative p-2 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] bg-white dark:bg-[#181B18] text-[#5C615C] dark:text-[#A1A69F] hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#C86442] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] bg-white dark:bg-[#181B18] text-[#5C615C] dark:text-[#A1A69F] hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onGoPublicHome}
              className="hidden sm:inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] bg-white dark:bg-[#181B18] hover:bg-[#F3EFE9] dark:hover:bg-[#202420] cursor-pointer"
            >
              Public Portal
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-24 lg:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Navigation for Frequent Student Actions */}
        {activePortal === 'student' && (
          <nav
            aria-label="Mobile quick actions"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-15 bg-white/95 dark:bg-[#181B18]/95 backdrop-blur border-t border-[#E5E0D8] dark:border-[#2A2F2A] grid grid-cols-5 px-1"
          >
            {[
              { id: 'overview', label: 'Home', icon: <Home className="w-4 h-4" /> },
              { id: 'explore', label: 'Events', icon: <Compass className="w-4 h-4" /> },
              { id: 'qr_pass', label: 'QR Pass', icon: <QrCode className="w-4 h-4" /> },
              { id: 'attendance', label: 'Scan QR', icon: <ScanLine className="w-4 h-4" /> },
              { id: 'registrations', label: 'Passes', icon: <Calendar className="w-4 h-4" /> },
            ].map((item) => {
              const isAct = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                    isAct
                      ? 'text-[#1F4A38] dark:text-[#86C4A6]'
                      : 'text-[#5C615C] dark:text-[#A1A69F]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
