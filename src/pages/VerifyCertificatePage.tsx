import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Building2,
  CheckCircle2,
  Download,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { CertificateRecord } from '../types';
import { verifyPublicCertificate } from '../services/firestoreService';
import { downloadCertificatePdf } from '../utils/pdfCertificate';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/StatusBadge';

interface VerifyCertificatePageProps {
  initialCode?: string;
  onBack: () => void;
}

export function VerifyCertificatePage({ initialCode = '', onBack }: VerifyCertificatePageProps) {
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [record, setRecord] = useState<CertificateRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const runLookup = async (targetCode: string) => {
    const clean = targetCode.trim();
    if (!clean) {
      setErrorMsg('Enter a valid Certificate ID (e.g. CEMS-2026-A9F2C1B8).');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    setSearched(true);
    try {
      const found = await verifyPublicCertificate(clean);
      setRecord(found);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify certificate.');
      setRecord(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode.trim()) {
      setCode(initialCode);
      runLookup(initialCode);
    }
  }, [initialCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runLookup(code);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] text-[#1C1E1C] dark:text-[#F2EFE9] py-10 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#5C615C] dark:text-[#A1A69F] hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Public Portal
        </button>

        <div className="cems-card p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#E9F2ED] dark:bg-[#182B22] text-[#1F4A38] dark:text-[#86C4A6] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold font-display">Public Certificate Verification</h1>
              <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-1">
                Verify the authenticity of any institution-issued digital certificate. Private student email and
                contact data are never exposed publicly.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5C615C] dark:text-[#A1A69F] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter Certificate ID (e.g. CEMS-2026-A9F2C1B8)"
                className="cems-input pl-9 font-mono"
              />
            </div>
            <Button type="submit" loading={loading}>
              Verify Credential
            </Button>
          </form>

          {errorMsg && <p className="text-xs text-[#B9382C] dark:text-[#E98A84]">{errorMsg}</p>}

          {searched && !loading && !record && !errorMsg && (
            <div className="p-5 rounded-xl border border-[#EFC3BF] dark:border-[#4F2523] bg-[#FBECEB] dark:bg-[#311716] flex items-start gap-3">
              <XCircle className="w-5 h-5 text-[#9E2A22] dark:text-[#E98A84] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-[#9E2A22] dark:text-[#E98A84]">
                  Certificate Not Found
                </h2>
                <p className="text-xs text-[#7B2822] dark:text-[#E98A84]/90 mt-1">
                  No credential matches ID <span className="font-mono">{code}</span>. Verify the code printed on
                  the archival PDF or QR URL.
                </p>
              </div>
            </div>
          )}

          {record && (
            <div
              className={`p-5 rounded-xl border space-y-4 ${
                record.status === 'valid'
                  ? 'border-[#C6DDD0] dark:border-[#284738] bg-[#E9F2ED]/50 dark:bg-[#182B22]/40'
                  : 'border-[#EFC3BF] dark:border-[#4F2523] bg-[#FBECEB]/70 dark:bg-[#311716]/40'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {record.status === 'valid' ? (
                    <CheckCircle2 className="w-5 h-5 text-[#1F4A38] dark:text-[#86C4A6]" />
                  ) : (
                    <ShieldAlert className="w-5 h-5 text-[#9E2A22] dark:text-[#E98A84]" />
                  )}
                  <span className="text-sm font-bold font-display">
                    {record.status === 'valid' ? 'Verified Authentic Certificate' : 'Certificate Revoked'}
                  </span>
                </div>
                <StatusBadge status={record.status} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-white dark:bg-[#181B18] p-4 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A]">
                <div className="sm:col-span-2 flex items-center gap-2 pb-2 border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
                  <Building2 className="w-4 h-4 text-[#1F4A38] dark:text-[#86C4A6]" />
                  <span className="font-semibold text-sm">{record.institutionName}</span>
                </div>
                <div>
                  <span className="text-[#5C615C] dark:text-[#A1A69F] block">Recipient Name</span>
                  <span className="font-semibold">{record.studentName}</span>
                </div>
                <div>
                  <span className="text-[#5C615C] dark:text-[#A1A69F] block">Certificate ID</span>
                  <span className="font-mono font-semibold text-[#1F4A38] dark:text-[#86C4A6]">
                    {record.certificateCode}
                  </span>
                </div>
                <div>
                  <span className="text-[#5C615C] dark:text-[#A1A69F] block">Event Title</span>
                  <span className="font-medium">{record.eventTitle}</span>
                </div>
                <div>
                  <span className="text-[#5C615C] dark:text-[#A1A69F] block">Organizing Club</span>
                  <span className="font-medium">{record.clubName}</span>
                </div>
                <div>
                  <span className="text-[#5C615C] dark:text-[#A1A69F] block">Issue Date</span>
                  <span className="font-mono">{record.issueDate}</span>
                </div>
                <div>
                  <span className="text-[#5C615C] dark:text-[#A1A69F] block">Verified Practice Attendance</span>
                  <span className="font-mono tabular-nums">{record.attendancePercentage}%</span>
                </div>
              </div>

              {record.status === 'revoked' && record.revokedReason && (
                <p className="text-xs text-[#9E2A22] dark:text-[#E98A84]">
                  Revocation Note: {record.revokedReason}
                </p>
              )}

              {record.status === 'valid' && (
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<Download className="w-4 h-4" />}
                    onClick={() => downloadCertificatePdf(record)}
                  >
                    Download Verified PDF
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
