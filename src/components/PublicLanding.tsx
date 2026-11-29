import React from 'react';
import { ArrowRight, Award, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useTheme } from './ThemeContext';
import heroCampusImg from '../assets/images/hero_campus_events_1795786383746.jpg';
import crestEmblemImg from '../assets/images/campus_crest_emblem_1795786385799.jpg';

export type LandingAuthIntent = 'signin' | 'join' | 'register_college';

interface PublicLandingProps {
  isAuthenticated: boolean;
  onGoWorkspace: () => void;
  onGoAuth: (intent: LandingAuthIntent) => void;
  onGoVerify: () => void;
}

export function PublicLanding({
  isAuthenticated,
  onGoWorkspace,
  onGoAuth,
  onGoVerify,
}: PublicLandingProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] text-[#1C1E1C] dark:text-[#F2EFE9] flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="border-b border-[#E5E0D8] dark:border-[#2A2F2A] bg-white/95 dark:bg-[#181B18]/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#top"
            className="text-xl font-extrabold tracking-tight text-[#1C1E1C] dark:text-[#F2EFE9] whitespace-nowrap shrink-0"
          >
            CEMS
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5C615C] dark:text-[#A1A69F]">
            <a
              href="#capabilities"
              className="hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#security"
              className="hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] transition-colors whitespace-nowrap shrink-0"
            >
              Security Rules
            </a>
            <button
              type="button"
              onClick={onGoVerify}
              className="hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] transition-colors whitespace-nowrap shrink-0"
            >
              Verify Certificate
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              className="hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoVerify}
              className="md:hidden px-3 py-2 text-xs font-medium rounded-lg border border-[#D3CCC0] dark:border-[#394039] whitespace-nowrap"
            >
              Verify
            </button>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onGoWorkspace}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] dark:hover:bg-[#4CA37E] text-white transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                Open Workspace
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onGoAuth('signin')}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] dark:hover:bg-[#4CA37E] text-white transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Split Section */}
      <main id="top" className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="flex items-center gap-3 text-xs font-medium text-[#5C615C] dark:text-[#A1A69F]">
                <span>Campus Event &amp; Club Management System</span>
                <span aria-hidden="true">·</span>
                <span>Zero-Cost Multi-College Architecture</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight text-balance">
                Multi-college campus operations built on verified data structures.
              </h1>

              <p className="text-base text-[#5C615C] dark:text-[#A1A69F] leading-relaxed max-w-xl">
                Manage clubs, faculty-approved events, automatic Min-Heap waitlists, rotating
                geofenced QR attendance, verifiable PDF certificates, volunteer rosters, and
                campus analytics under strict institution isolation.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={onGoWorkspace}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] dark:hover:bg-[#4CA37E] text-white transition-colors whitespace-nowrap min-h-[44px]"
                  >
                    <span>Go to My Workspace</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onGoAuth('join')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] dark:hover:bg-[#4CA37E] text-white transition-colors whitespace-nowrap min-h-[44px]"
                    >
                      <span>Join with College Code</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onGoAuth('register_college')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-lg border border-[#D3CCC0] dark:border-[#394039] bg-white dark:bg-[#181B18] hover:bg-[#F3EFE9] dark:hover:bg-[#202420] text-[#1C1E1C] dark:text-[#F2EFE9] transition-colors whitespace-nowrap min-h-[44px]"
                    >
                      <span>Register a College</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden border border-[#E5E0D8] dark:border-[#2A2F2A] bg-[#F3EFE9] dark:bg-[#202420]">
                <img
                  src={heroCampusImg}
                  alt="University campus event courtyard and student activities"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex items-center gap-4 text-white">
                  <img
                    src={crestEmblemImg}
                    alt="Institutional crest"
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-lg object-cover border border-white/25 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">
                      College-Isolated Campus Operations
                    </p>
                    <p className="text-xs text-white/80 truncate">
                      Rotating QR · Waitlist Heap · Interval Clash Check · Verifiable PDFs
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Overview */}
        <section
          id="capabilities"
          className="border-t border-[#E5E0D8] dark:border-[#2A2F2A] bg-white dark:bg-[#181B18] py-14"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl font-bold tracking-tight">End-to-End Campus Workflows</h2>
              <p className="text-sm text-[#5C615C] dark:text-[#A1A69F]">
                Every module runs on Firestore Starter Tier rules and custom TypeScript data
                structures for predictable performance and verifiable integrity.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A] bg-[#FAF8F5] dark:bg-[#111311] space-y-2">
                <h3 className="text-base font-semibold">01. Clubs &amp; Event Lifecycles</h3>
                <p className="text-sm text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
                  Faculty-reviewed clubs and events, Interval Tree venue &amp; timetable clash
                  detection, transactional seat caps, and automatic Min-Heap waitlist promotion.
                </p>
              </div>
              <div className="p-6 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A] bg-[#FAF8F5] dark:bg-[#111311] space-y-2">
                <h3 className="text-base font-semibold">02. Rotating QR &amp; GPS Attendance</h3>
                <p className="text-sm text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
                  Organisers display 10-second rotating QR tokens stored out of student read reach,
                  enforcing server expiry, Haversine GPS radius, and faculty flagged review.
                </p>
              </div>
              <div className="p-6 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A] bg-[#FAF8F5] dark:bg-[#111311] space-y-2">
                <h3 className="text-base font-semibold">03. Certificates &amp; Transcripts</h3>
                <p className="text-sm text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
                  Rule-checked batch issuance, downloadable QR-stamped PDF certificates, official
                  co-curricular transcripts, and PII-free public verification codes.
                </p>
              </div>
            </div>

            <div
              id="security"
              className="p-6 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A] bg-[#FAF8F5] dark:bg-[#111311] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#1F4A38] dark:text-[#3E8B6B] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold">Public Certificate Verification</p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                    Verify any CEMS certificate code publicly with zero login required and zero
                    exposure of student emails or internal IDs.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onGoVerify}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-[#D3CCC0] dark:border-[#394039] hover:bg-white dark:hover:bg-[#181B18] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Verify Certificate</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E5E0D8] dark:border-[#2A2F2A] py-6 px-4 sm:px-6 text-xs text-[#5C615C] dark:text-[#A1A69F]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>CEMS – Campus Event and Club Management System</span>
          <span>Data Structures PBL · Multi-College Zero-Cost Architecture</span>
        </div>
      </footer>
    </div>
  );
}
