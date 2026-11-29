import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Search, ShieldAlert } from 'lucide-react';
import { PublicCertificateRecord } from '../../lib/types';
import { lookupPublicCertificate } from './certificateService';

interface PublicVerifyPageProps {
  initialCode?: string;
  onBack: () => void;
}

export function PublicVerifyPage({ initialCode = '', onBack }: PublicVerifyPageProps) {
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<PublicCertificateRecord | null>(null);

  const runLookup = useCallback(async (targetCode: string) => {
    const clean = targetCode.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setSearched(true);
    try {
      const found = await lookupPublicCertificate(clean);
      setRecord(found);
    } catch (err) {
      setRecord(null);
      setError(err instanceof Error ? err.message : 'Unable to verify certificate.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode.trim()) {
      void runLookup(initialCode);
    }
  }, [initialCode, runLookup]);

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] text-[#1C1E1C] dark:text-[#F2EFE9] flex flex-col">
      <header className="border-b border-[#E5E0D8] dark:border-[#2A2F2A] bg-white dark:bg-[#181B18] px-4 sm:px-6 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#5C615C] hover:text-[#1C1E1C] dark:text-[#A1A69F] dark:hover:text-[#F2EFE9]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to CEMS</span>
        </button>
        <span className="text-sm font-semibold">Public Certificate Verification</span>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-10 space-y-6">
        <div className="cems-card p-6 space-y-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight">Verify a CEMS Certificate</h1>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
              Enter the verification code printed on the certificate or scan its QR code. Public
              verification exposes only certificate authenticity details — never email addresses or
              internal user IDs.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runLookup(code);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. CEMS_A1B2C_D3E4F"
              className="cems-input font-mono flex-1"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px] whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{loading ? 'Verifying...' : 'Verify Code'}</span>
            </button>
          </form>

          {error && <p className="text-xs text-[#DC2626]">{error}</p>}
        </div>

        {searched && !loading && !error && !record && (
          <div className="cems-card p-6 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Certificate Not Found</p>
              <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-1">
                No verified certificate matches code <span className="font-mono">{code}</span>.
              </p>
            </div>
          </div>
        )}

        {record && (
          <div className="cems-card p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              {record.status === 'valid' ? (
                <CheckCircle2 className="w-5 h-5 text-[#1F4A38] dark:text-[#3E8B6B]" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-[#DC2626]" />
              )}
              <h2 className="text-base font-semibold">
                {record.status === 'valid' ? 'Valid Certificate' : 'Certificate Revoked'}
              </h2>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
              <div>
                <dt className="text-[#5C615C] dark:text-[#A1A69F]">Student Name</dt>
                <dd className="font-semibold text-sm mt-0.5">{record.studentName}</dd>
              </div>
              <div>
                <dt className="text-[#5C615C] dark:text-[#A1A69F]">Status</dt>
                <dd
                  className={`font-semibold text-sm mt-0.5 ${
                    record.status === 'valid'
                      ? 'text-[#1F4A38] dark:text-[#3E8B6B]'
                      : 'text-[#DC2626]'
                  }`}
                >
                  {record.status === 'valid' ? 'Valid' : 'Revoked'}
                </dd>
              </div>
              <div>
                <dt className="text-[#5C615C] dark:text-[#A1A69F]">Event</dt>
                <dd className="font-medium mt-0.5">{record.eventTitle}</dd>
              </div>
              <div>
                <dt className="text-[#5C615C] dark:text-[#A1A69F]">Organising Club</dt>
                <dd className="font-medium mt-0.5">{record.clubName}</dd>
              </div>
              <div>
                <dt className="text-[#5C615C] dark:text-[#A1A69F]">College</dt>
                <dd className="font-medium mt-0.5">{record.collegeName}</dd>
              </div>
              <div>
                <dt className="text-[#5C615C] dark:text-[#A1A69F]">Issue Date</dt>
                <dd className="font-medium mt-0.5">
                  {record.issuedAt?.toDate ? record.issuedAt.toDate().toLocaleDateString() : '-'}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </main>
    </div>
  );
}
