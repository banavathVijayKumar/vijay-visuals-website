// ============================================================================
// src/components/customer/AndroidAppGenerator.tsx
// Generate a signed Android AAB from a customer website.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  Clock,
  Download,
  ExternalLink,
  Smartphone,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface AndroidAppJob {
  id: string;
  websiteId: string;
  status: string;
  appName: string;
  packageName: string;
  aabUrl: string | null;
  qrCodeUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
}

interface AndroidAppGeneratorProps {
  lang?: string;
  websiteId?: string;
}

export function AndroidAppGenerator({ lang = 'en', websiteId }: AndroidAppGeneratorProps) {
  const [job, setJob] = useState<AndroidAppJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [polling, setPolling] = useState(false);
  const [appName, setAppName] = useState('');
  const [packageName, setPackageName] = useState('');
  const [versionCode, setVersionCode] = useState('1');
  const [versionName, setVersionName] = useState('1.0');

  const loadJob = useCallback(async () => {
    if (!websiteId) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: true; job: AndroidAppJob | null; migrationRequired?: boolean }>(
        `/api/customer/android-app?jobId=latest_${websiteId}`
      );
      if (res.ok && res.job) {
        setJob(res.job);
      }
    } catch {
      // Ignore — job may not exist yet
    } finally {
      setLoading(false);
    }
  }, [websiteId]);

  useEffect(() => {
    loadJob();
  }, [loadJob]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!websiteId) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: true; job: { id: string; status: string; appName: string; packageName: string; message: string } }>(
        '/api/customer/android-app',
        {
          method: 'POST',
          body: {
            websiteId,
            appName: appName || 'My Store',
            packageName: packageName || `com.store.${websiteId.replace(/-/g, '_')}`,
            versionCode: Number(versionCode) || 1,
            versionName: versionName || '1.0',
          },
        }
      );
      if (res.ok && res.job) {
        setJob({
          id: res.job.id,
          websiteId,
          status: res.job.status,
          appName: res.job.appName,
          packageName: res.job.packageName,
          aabUrl: null,
          qrCodeUrl: null,
          errorMessage: null,
          createdAt: new Date().toISOString(),
          completedAt: null,
        });
        setGenerating(false);
        startPolling(res.job.id);
      } else {
        setError('Failed to start Android app generation.');
        setGenerating(false);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to start Android app generation.');
      setGenerating(false);
    }
  };

  const startPolling = (jobId: string) => {
    setPolling(true);
    const interval = setInterval(async () => {
      try {
        const res = await apiFetch<{ ok: true; job: AndroidAppJob | null }>(
          `/api/customer/android-app?jobId=${encodeURIComponent(jobId)}`
        );
        if (res.ok && res.job) {
          setJob(res.job);
          if (res.job.status === 'completed' || res.job.status === 'failed') {
            clearInterval(interval);
            setPolling(false);
          }
        }
      } catch {
        // Ignore polling errors
      }
    }, 5000);
    setTimeout(() => {
      clearInterval(interval);
      setPolling(false);
    }, 300000); // Stop polling after 5 minutes
  };

  const formatFileSize = (bytes: number | null) => {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const statusLabel = (s: string) => {
    switch (s) {
      case 'queued': return 'Queued';
      case 'building': return 'Building AAB';
      case 'completed': return 'Completed';
      case 'failed': return 'Failed';
      default: return s;
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-[#8E8EA2] text-sm">Loading...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-[#E8E8ED]">Android App (AAB)</h2>
          <p className="text-[#8E8EA2] text-sm">
            Generate a signed Android App Bundle from your website for Play Store publishing.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#4A1A1A] bg-[#2E1A1A]/30 p-4 text-[#F8AFAF] text-sm">
          {error}
        </div>
      )}

      {!job && (
        <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-6">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div>
              <label className="block text-xs text-[#6B6B80] uppercase mb-1">App Name</label>
              <input
                className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="My Store"
              />
            </div>
            <div>
              <label className="block text-xs text-[#6B6B80] uppercase mb-1">Package Name</label>
              <input
                className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                placeholder="com.mystore.app"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#6B6B80] uppercase mb-1">Version Code</label>
                <input
                  className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                  type="number"
                  value={versionCode}
                  onChange={(e) => setVersionCode(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs text-[#6B6B80] uppercase mb-1">Version Name</label>
                <input
                  className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                  value={versionName}
                  onChange={(e) => setVersionName(e.target.value)}
                />
              </div>
            </div>
            <div className="pt-4 border-t border-[#1A1A24]">
              <p className="text-xs text-[#6B6B80] mb-3">
                AAB generation requires Android SDK + Play Console integration (not available in local Preview).
                A job will be queued for processing when the build pipeline is configured.
              </p>
              <button
                type="submit"
                disabled={generating}
                className="w-full px-4 py-3 rounded-lg bg-[#D4AF37] text-[#08080A] font-semibold disabled:opacity-50 hover:bg-[#ECC86A] transition-colors"
              >
                {generating ? 'Queuing Build...' : 'Generate Android App'}
              </button>
            </div>
          </form>
        </div>
      )}

      {job && (
        <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded bg-[#08080A] border border-[#1A1A24] flex items-center justify-center text-[#D4AF37]">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-medium text-[#E8E8ED]">{job.appName}</div>
                <div className="text-xs text-[#8E8EA2]">{job.packageName}</div>
              </div>
            </div>
            <span className={`px-2 py-1 rounded text-xs font-semibold ${
              job.status === 'completed' ? 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/20' :
              job.status === 'failed' ? 'bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/20' :
              'bg-[#6B6B80]/10 text-[#6B6B80] border-[#6B6B80]/20'
            }`}>
              {statusLabel(job.status)}
            </span>
          </div>

          {job.status === 'completed' && job.aabUrl && (
            <div className="mt-4 flex items-center justify-between pt-4 border-t border-[#1A1A24]">
              <div>
                <div className="text-xs text-[#6B6B80] uppercase mb-1">Download AAB</div>
                <div className="flex items-center gap-2">
                  <a
                    href={job.aabUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#10B981] text-[#08080A] font-semibold hover:bg-[#34D399] transition-colors"
                  >
                    <Download className="w-4 h-4" /> Download AAB
                  </a>
                  {job.qrCodeUrl && (
                    <a
                      href={job.qrCodeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 p-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#D4AF37] hover:text-[#ECC86A] transition-colors"
                      title="QR Code"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>
              <div className="text-xs text-[#8E8EA2]">
                Completed: {new Date(job.completedAt || job.createdAt).toLocaleString()}
              </div>
            </div>
          )}

          {job.status === 'failed' && (
            <div className="mt-4 rounded-lg border border-[#EF4444]/20 bg-[#2E1A1A]/30 p-4 text-[#FCA5A5] text-sm">
              <AlertCircle className="w-4 h-4 mr-2" />
              {job.errorMessage || 'Build failed. Please try again.'}
            </div>
          )}

          {(job.status === 'queued' || job.status === 'building') && polling && (
            <div className="mt-4 flex items-center gap-3">
              <Clock className="w-4 h-4 animate-spin text-[#D4AF37]" />
              <span className="text-sm text-[#8E8EA2]">Build in progress... checking status automatically.</span>
            </div>
          )}
        </div>
      )}

      <div className="bg-[#08080A]/30 rounded-lg border border-[#1A1A24] p-4">
        <h3 className="text-sm font-semibold text-[#E8E8ED] mb-3">Important Notes</h3>
        <ul className="text-xs text-[#8E8EA2] space-y-2 list-disc pl-5">
          <li>Signed AAB files are required for Google Play Store publishing.</li>
          <li>Play Console integration is required for direct submission — not available in local Preview.</li>
          <li>You can download the AAB and upload it manually to Play Console.</li>
          <li>Razorpay Test Mode is active in Preview — live payments require Owner approval.</li>
        </ul>
      </div>
    </div>
  );
}
