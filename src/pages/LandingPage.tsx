import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Building2,
  Calendar,
  Compass,
  FileCheck2,
  MapPin,
  Moon,
  QrCode,
  ScanLine,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { CampusEvent, Club, Institution } from '../types';
import { useTheme } from '../context/ThemeContext';
import { Button } from '../components/ui/Button';
import { MediaFrame } from '../components/ui/MediaFrame';
import { StatusBadge } from '../components/ui/StatusBadge';

interface LandingPageProps {
  onGoAuth: (mode?: 'signin' | 'register_institution' | 'register_student') => void;
  onGoVerify: (code?: string) => void;
  onGoWorkspace?: () => void;
  isAuthenticated?: boolean;
  userRoleLabel?: string;
}

export function LandingPage({
  onGoAuth,
  onGoVerify,
  onGoWorkspace,
  isAuthenticated = false,
  userRoleLabel,
}: LandingPageProps) {
  const { theme, toggleTheme } = useTheme();
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [quickVerifyCode, setQuickVerifyCode] = useState('');

  useEffect(() => {
    const unsubInst = onSnapshot(
      query(collection(db, 'institutions'), where('status', '==', 'active')),
      (snap) => {
        setInstitutions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Institution, 'id'>) })));
      },
      () => {}
    );
    const unsubClubs = onSnapshot(
      query(collection(db, 'clubs'), where('status', '==', 'approved')),
      (snap) => {
        setClubs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Club, 'id'>) })));
      },
      () => {}
    );
    const unsubEvents = onSnapshot(
      query(
        collection(db, 'events'),
        where('status', 'in', ['approved', 'registration_open', 'registration_closed', 'ongoing', 'completed'])
      ),
      (snap) => {
        setEvents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CampusEvent, 'id'>) })));
      },
      () => {}
    );
    return () => {
      unsubInst();
      unsubClubs();
      unsubEvents();
    };
  }, []);

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] text-[#1C1E1C] dark:text-[#F2EFE9]">
      {/* Header Navigation */}
      <header className="sticky top-0 z-40 bg-[#FAF8F5]/92 dark:bg-[#111311]/92 backdrop-blur border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/src/assets/images/campus_crest_emblem_1795786385799.jpg"
              alt="CEMS Crest"
              className="w-9 h-9 rounded-lg object-cover border border-[#E5E0D8] dark:border-[#2A2F2A] shrink-0"
            />
            <div className="min-w-0">
              <span className="text-base font-extrabold font-display tracking-tight block leading-none">
                CEMS
              </span>
              <span className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] hidden sm:block">
                Centralized Event Management System
              </span>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-medium text-[#5C615C] dark:text-[#A1A69F]">
            <button
              type="button"
              onClick={() => scrollToSection('architecture')}
              className="hover:text-[#1F4A38] dark:hover:text-[#86C4A6] cursor-pointer"
            >
              Architecture
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('events-showcase')}
              className="hover:text-[#1F4A38] dark:hover:text-[#86C4A6] cursor-pointer"
            >
              Campus Events
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('clubs-directory')}
              className="hover:text-[#1F4A38] dark:hover:text-[#86C4A6] cursor-pointer"
            >
              Clubs
            </button>
            <button
              type="button"
              onClick={() => onGoVerify()}
              className="hover:text-[#1F4A38] dark:hover:text-[#86C4A6] cursor-pointer"
            >
              Verify Certificate
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] bg-white dark:bg-[#181B18] text-[#5C615C] dark:text-[#A1A69F] hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {isAuthenticated && onGoWorkspace ? (
              <Button size="sm" onClick={onGoWorkspace} icon={<ArrowRight className="w-3.5 h-3.5" />}>
                {userRoleLabel ? `Open ${userRoleLabel}` : 'Open Workspace'}
              </Button>
            ) : (
              <>
                <Button variant="outline" size="sm" onClick={() => onGoAuth('signin')}>
                  Sign In
                </Button>
                <Button
                  size="sm"
                  onClick={() => onGoAuth('register_institution')}
                  className="hidden sm:inline-flex"
                >
                  Register Institution
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Editorial Hero Section */}
      <section className="relative overflow-hidden border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#C6DDD0] dark:border-[#284738] bg-[#E9F2ED] dark:bg-[#182B22] text-[#1F4A38] dark:text-[#86C4A6] text-xs font-semibold">
                <Building2 className="w-3.5 h-3.5" />
                Multi-Institution Campus Operations Platform
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold font-display tracking-tight leading-[1.12] text-[#1C1E1C] dark:text-[#F2EFE9]">
                Institutional governance for{' '}
                <span className="font-editorial italic font-semibold text-[#1F4A38] dark:text-[#86C4A6]">
                  every club, session,
                </span>{' '}
                and verified credential.
              </h1>

              <p className="text-sm sm:text-base text-[#5C615C] dark:text-[#A1A69F] max-w-2xl leading-relaxed">
                CEMS unites Institution Heads, dynamically permissioned student clubs, dual QR attendance
                verification, FIFO waitlists, and cryptographic certificate validation under strict
                institutional isolation.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {isAuthenticated && onGoWorkspace ? (
                  <Button size="lg" onClick={onGoWorkspace} icon={<ArrowRight className="w-4 h-4" />}>
                    Enter My Institutional Workspace
                  </Button>
                ) : (
                  <>
                    <Button
                      size="lg"
                      onClick={() => onGoAuth('register_institution')}
                      icon={<Building2 className="w-4 h-4" />}
                    >
                      Register Institution
                    </Button>
                    <Button
                      size="lg"
                      variant="accent"
                      onClick={() => onGoAuth('register_student')}
                      icon={<Users className="w-4 h-4" />}
                    >
                      Join as Student
                    </Button>
                    <Button
                      size="lg"
                      variant="outline"
                      onClick={() => onGoVerify()}
                      icon={<Award className="w-4 h-4" />}
                    >
                      Verify Certificate
                    </Button>
                  </>
                )}
              </div>

              {/* Live Platform Counters */}
              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[#E5E0D8] dark:border-[#2A2F2A] max-w-xl">
                <div>
                  <p className="text-2xl font-bold font-display tabular-nums text-[#1F4A38] dark:text-[#86C4A6]">
                    {institutions.length}
                  </p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Active Institutions</p>
                </div>
                <div>
                  <p className="text-2xl font-bold font-display tabular-nums text-[#1C1E1C] dark:text-[#F2EFE9]">
                    {clubs.length}
                  </p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Chartered Clubs</p>
                </div>
                <div>
                  <p className="text-2xl font-bold font-display tabular-nums text-[#C86442] dark:text-[#DF7B57]">
                    {events.length}
                  </p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Published Events</p>
                </div>
              </div>
            </div>

            {/* Right Visual Showcase */}
            <div className="lg:col-span-5 space-y-4">
              <div className="cems-card overflow-hidden p-2">
                <MediaFrame
                  src="/src/assets/images/hero_campus_events_1795786383746.jpg"
                  alt="Campus auditorium technical and cultural symposium"
                  className="w-full h-64 sm:h-72 rounded-xl"
                />
                <div className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#1F4A38] dark:text-[#86C4A6]">
                      Dual QR Attendance Protocol
                    </p>
                    <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-0.5">
                      10-second rotating officer QR &amp; Student Opaque Pass scanner
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-[#1F4A38] dark:text-[#86C4A6]">
                    <QrCode className="w-5 h-5" />
                    <ScanLine className="w-5 h-5" />
                  </div>
                </div>
              </div>

              {/* Quick Certificate Verification Box */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onGoVerify(quickVerifyCode);
                }}
                className="cems-card p-4 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
              >
                <input
                  type="text"
                  value={quickVerifyCode}
                  onChange={(e) => setQuickVerifyCode(e.target.value)}
                  placeholder="Verify Certificate ID (e.g. CEMS-2026-A9F2C1B8)"
                  className="cems-input font-mono text-xs flex-1"
                />
                <Button type="submit" size="sm" variant="secondary" icon={<FileCheck2 className="w-3.5 h-3.5" />}>
                  Check ID
                </Button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Multi-Tenant Hierarchy & Core Capabilities */}
      <section id="architecture" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#C86442] dark:text-[#DF7B57]">
            Structured Campus Governance
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold font-display">
            Built around strict institutional isolation &amp;{' '}
            <span className="font-editorial italic font-semibold">granular club delegation</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: <Building2 className="w-5 h-5" />,
              title: '1. Institution Tenant',
              desc: 'Universities & colleges register an isolated tenant with custom join codes, attendance minimums, and approval rules.',
            },
            {
              icon: <Users className="w-5 h-5" />,
              title: '2. Dynamic Club Matrix',
              desc: 'Presidents define custom officer titles and delegate 30 exact permissions across members, finance, QR, and certificates.',
            },
            {
              icon: <QrCode className="w-5 h-5" />,
              title: '3. Dual QR Check-In',
              desc: 'Supports both 10-second HMAC rotating QR broadcasts (Method A) and club scanning of opaque student passes (Method B).',
            },
            {
              icon: <ShieldCheck className="w-5 h-5" />,
              title: '4. Verified Credentials',
              desc: 'Automatically checks practice session compliance + Event Day presence before issuing downloadable, publicly verifiable PDFs.',
            },
          ].map((card) => (
            <div key={card.title} className="cems-card p-5 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#E9F2ED] dark:bg-[#182B22] text-[#1F4A38] dark:text-[#86C4A6] flex items-center justify-center">
                {card.icon}
              </div>
              <h3 className="text-sm font-bold font-display">{card.title}</h3>
              <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">{card.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Published Events Showcase */}
      <section
        id="events-showcase"
        className="border-t border-[#E5E0D8] dark:border-[#2A2F2A] bg-white/60 dark:bg-[#151815]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1F4A38] dark:text-[#86C4A6]">
                Live Campus Schedule
              </p>
              <h2 className="text-2xl font-bold font-display mt-1">Published Institution Events</h2>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => (isAuthenticated && onGoWorkspace ? onGoWorkspace() : onGoAuth('register_student'))}
              icon={<Compass className="w-4 h-4" />}
            >
              {isAuthenticated ? 'Browse in Student Portal' : 'Sign In to Register'}
            </Button>
          </div>

          {events.length === 0 ? (
            <div className="cems-card p-8 text-center space-y-2">
              <Calendar className="w-7 h-7 mx-auto text-[#6E8F7B]" />
              <p className="text-sm font-semibold">No public events published yet</p>
              <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                Institution Heads can register a campus workspace and seed or create live events in seconds.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {events.slice(0, 6).map((ev) => (
                <article key={ev.id} className="cems-card overflow-hidden flex flex-col">
                  <MediaFrame
                    src={ev.bannerUrl}
                    alt={ev.title}
                    fallbackTitle={ev.title}
                    className="w-full h-44"
                  />
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#1F4A38] dark:text-[#86C4A6] uppercase tracking-wider">
                          {ev.category}
                        </span>
                        <StatusBadge status={ev.status} />
                      </div>
                      <h3 className="text-base font-bold font-display line-clamp-2">{ev.title}</h3>
                      <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] line-clamp-2">
                        {ev.description}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[#E5E0D8] dark:border-[#2A2F2A] text-xs text-[#5C615C] dark:text-[#A1A69F] space-y-1">
                      <p className="font-medium text-[#1C1E1C] dark:text-[#F2EFE9]">{ev.clubName}</p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          {ev.venue}
                        </span>
                        <span className="font-mono shrink-0">{ev.startDate}</span>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Chartered Clubs Directory */}
      <section id="clubs-directory" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#C86442] dark:text-[#DF7B57]">
              Recognized Student Organizations
            </p>
            <h2 className="text-2xl font-bold font-display mt-1">Approved Campus Clubs</h2>
          </div>
        </div>

        {clubs.length === 0 ? (
          <div className="cems-card p-8 text-center text-xs text-[#5C615C] dark:text-[#A1A69F]">
            Clubs approved by registered Institution Heads will appear here automatically.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {clubs.slice(0, 6).map((club) => (
              <div key={club.id} className="cems-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <MediaFrame
                      src={club.logoUrl}
                      alt={club.name}
                      fallbackTitle={club.name}
                      className="w-11 h-11 rounded-xl shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold font-display truncate">{club.name}</h3>
                      <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] truncate">
                        {club.institutionName || 'Partner Institution'} · {club.category}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={club.status} />
                </div>
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] line-clamp-2 leading-relaxed">
                  {club.description}
                </p>
                <div className="pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between text-[11px] text-[#5C615C] dark:text-[#A1A69F]">
                  <span>President: {club.presidentName}</span>
                  <span className="tabular-nums font-medium">{club.memberCount} Members</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E5E0D8] dark:border-[#2A2F2A] py-8 px-4 sm:px-6 lg:px-8 text-xs text-[#5C615C] dark:text-[#A1A69F]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="font-medium text-[#1C1E1C] dark:text-[#F2EFE9]">
            CEMS · Centralized Event Management System
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => onGoVerify()} className="hover:underline cursor-pointer">
              Certificate Verification
            </button>
            <button type="button" onClick={() => onGoAuth('signin')} className="hover:underline cursor-pointer">
              Institutional Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
