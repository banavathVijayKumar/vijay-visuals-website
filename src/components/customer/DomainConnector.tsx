// ============================================================================
// src/components/customer/DomainConnector.tsx
// Custom domain connection UI for a customer website.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
  Globe,
  CheckCircle,
  AlertTriangle,
  Clock,
  Copy,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface Domain {
  id: number;
  domain: string;
  status: string;
  sslStatus: string;
  dnsStatus: string;
  isPrimary: boolean;
  expiryDate: string | null;
  verificationToken?: string;
  dnsTarget?: string;
}

interface DomainConnectorProps {
  lang?: string;
  websiteId?: string;
}

export function DomainConnector({ lang = 'en', websiteId }: DomainConnectorProps) {
  const [domains, setDomains] = useState<Domain[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [newDomain, setNewDomain] = useState('');
  const [verifying, setVerifying] = useState<number | null>(null);
  const [verifyMessage, setVerifyMessage] = useState<{ type: 'ok' | 'info' | 'err'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const loadDomains = useCallback(async () => {
    if (!websiteId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok?: boolean; domains?: any[]; cnameTarget?: string }>(
        `/api/domains/my`
      );
      if (res.ok || Array.isArray(res.domains)) {
        const siteDomains: Domain[] = (res.domains || [])
          .filter((d: any) => !d.website_id && !d.websiteId ? false : String(d.website_id || d.websiteId) === websiteId)
          .map((d: any) => ({
            id: Number(d.id),
            domain: String(d.domain || d.domain_name || ''),
            status: String(d.status || 'pending'),
            sslStatus: String(d.sslStatus || d.ssl_status || 'pending'),
            dnsStatus: String(d.dnsStatus || d.dns_status || 'pending'),
            isPrimary: Boolean(d.isPrimary ?? d.is_primary),
            expiryDate: d.expiryDate ?? d.expires_at ?? d.renewal_date ?? null,
            verificationToken: d.verificationToken || d.verification_token || '',
            dnsTarget: d.dnsTarget || res.cnameTarget || 'vijay-visuals-site.pages.dev',
          }));
        setDomains(siteDomains);
      } else {
        setError('Failed to load domains.');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load domains.');
    } finally {
      setLoading(false);
    }
  }, [websiteId]);

  useEffect(() => {
    loadDomains();
  }, [loadDomains]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDomain.trim() || !websiteId) return;
    setConnecting(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: true; domain: Domain }>('/api/domains/connect', {
        method: 'POST',
        body: { websiteId, domain: newDomain.trim(), isPrimary: domains.length === 0 },
      });
      if (res.ok && res.domain) {
        setNewDomain('');
        setDomains([...domains, res.domain]);
      } else {
        setError('Failed to connect domain.');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to connect domain.');
    } finally {
      setConnecting(false);
    }
  };

  const handleVerify = async (domainId: number) => {
    if (!websiteId || verifying !== null) return;
    setVerifying(domainId);
    setVerifyMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{
        verified?: boolean;
        live?: boolean;
        verification?: { errorSummary?: string; txtMatched?: boolean; cnameMatched?: boolean };
      }>(`/api/domains/websites/${encodeURIComponent(websiteId)}/${domainId}/verify`, {
        method: 'POST',
      });
      await loadDomains();
      if (res.live) {
        setVerifyMessage({ type: 'ok', text: 'DNS and HTTPS SSL verified live.' });
      } else if (res.verified) {
        setVerifyMessage({ type: 'info', text: 'DNS verified. Edge SSL provisioning is in progress.' });
      } else {
        setVerifyMessage({
          type: 'info',
          text: res.verification?.errorSummary || 'DNS records not detected yet. Allow propagation and re-check.',
        });
      }
    } catch (err: any) {
      setVerifyMessage({ type: 'err', text: err?.message || 'Unable to verify DNS status right now.' });
    } finally {
      setVerifying(null);
    }
  };

  const handleCopyToken = async (domainId: number, token: string) => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopiedId(domainId);
      setTimeout(() => setCopiedId((prev) => (prev === domainId ? null : prev)), 2000);
    } catch {}
  };

  const statusBadge = (status: string) => {
    const s = (status || '').toLowerCase();
    switch (s) {
      case 'live': return 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/20';
      case 'ssl_pending': return 'bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/20';
      case 'dns_error': case 'ssl_error': return 'bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/20';
      default: return 'bg-[#6B6B80]/10 text-[#6B6B80] border-[#6B6B80]/20';
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-[#8E8EA2] text-sm">Loading domains...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-[#E8E8ED]">Custom Domains</h2>
          <p className="text-[#8E8EA2] text-sm">
            Connect your own domain to your website. DNS verification and SSL are handled automatically.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#4A1A1A] bg-[#2E1A1A]/30 p-4 text-[#F8AFAF] text-sm">
          {error}
        </div>
      )}

      {verifyMessage && (
        <div
          className={`rounded-lg border p-3 text-xs ${
            verifyMessage.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
              : verifyMessage.type === 'err'
                ? 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
          }`}
        >
          {verifyMessage.text}
        </div>
      )}

      {/* Connect new domain form */}
      <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-6">
        <form onSubmit={handleConnect} className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Globe className="absolute left-3 top-3 w-4 h-4 text-[#6B6B80]" />
            <input
              type="text"
              placeholder="yourbrand.com"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
              disabled={connecting}
            />
          </div>
          <button
            type="submit"
            disabled={connecting || !newDomain.trim()}
            className="px-6 py-3 rounded-lg bg-[#D4AF37] text-[#08080A] font-semibold disabled:opacity-50 hover:bg-[#ECC86A] transition-colors"
          >
            {connecting ? 'Connecting...' : 'Connect Domain'}
          </button>
        </form>
        <p className="mt-3 text-xs text-[#6B6B80]">
          After connecting, add a TXT record <code className="text-[#8E8EA2]">_vijayvisuals.yourdomain.com</code>
          at your domain registrar for ownership verification.
        </p>
      </div>

      {/* Domains list */}
      <div className="bg-[#0E0E15] rounded-xl border border-[#252534] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[#08080A]/50 border-b border-[#1A1A24]">
              <tr>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium">Domain</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-center">Status</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-center">SSL</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-center">DNS</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-right">Primary</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-right">Expiry</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A1A24]">
              {domains.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#6B6B80] text-sm">
                    No domains connected yet. Connect your first custom domain above.
                  </td>
                </tr>
              ) : (
                domains.map((d) => (
                  <tr key={d.id} className="hover:bg-[#08080A]/30 transition-colors">
                    <td className="px-4 py-4">
                      <div className="text-sm font-medium text-[#E8E8ED]">{d.domain}</div>
                      {d.verificationToken && (
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#8E8EA2]">
                          <span className="font-mono truncate max-w-[170px]">TXT: {d.verificationToken}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopyToken(d.id, d.verificationToken || '')}
                            className="inline-flex items-center gap-1 rounded border border-[#252534] px-1.5 py-0.5 text-[10px] text-[#D4AF37] hover:bg-[#1A1A24]"
                            title="Copy TXT verification token"
                          >
                            <Copy className="w-3 h-3" />
                            {copiedId === d.id ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${statusBadge(d.status)}`}>
                        {d.status.charAt(0).toUpperCase() + d.status.slice(1).replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold ${
                        d.sslStatus === 'active' ? 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/20' : 'bg-[#6B6B80]/10 text-[#6B6B80] border-[#6B6B80]/20'
                      }`}>
                        {d.sslStatus === 'active' ? <CheckCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        {d.sslStatus.charAt(0).toUpperCase() + d.sslStatus.slice(1).replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold ${
                        d.dnsStatus === 'verified' ? 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/20' : 'bg-[#6B6B80]/10 text-[#6B6B80] border-[#6B6B80]/20'
                      }`}>
                        {d.dnsStatus.charAt(0).toUpperCase() + d.dnsStatus.slice(1).replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <span className={`font-medium ${d.isPrimary ? 'text-[#D4AF37]' : 'text-[#8E8EA2]'}`}>
                        {d.isPrimary ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <span className="text-xs text-[#8E8EA2]">{d.expiryDate || '—'}</span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="flex items-center gap-2">
                        {verifying === d.id ? (
                          <RefreshCw className="w-4 h-4 animate-spin text-[#D4AF37]" />
                        ) : (
                          <button
                            onClick={() => handleVerify(d.id)}
                            className="p-2 rounded hover:bg-[#1A1A24] text-[#A7A7BA] hover:text-[#E8E8ED] transition-colors"
                            title="Refresh Status"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-[#08080A]/30 rounded-lg border border-[#1A1A24] p-4">
        <h3 className="text-sm font-semibold text-[#E8E8ED] mb-3">DNS Setup Instructions</h3>
        <div className="space-y-2 text-xs text-[#8E8EA2]">
          <div className="flex items-start gap-2">
            <div className="w-5 h-5 rounded bg-[#1A1A24] flex items-center justify-center text-[#D4AF37] flex-shrink-0">1</div>
            <div>Add a TXT record: <code className="text-[#E8E8ED]">_vijayvisuals.yourdomain.com</code> with your verification token.</div>
          </div>
          <div className="flex items-start gap-2">
            <div className="w-5 h-5 rounded bg-[#1A1A24] flex items-center justify-center text-[#D4AF37] flex-shrink-0">2</div>
            <div>Point your domain to: <code className="text-[#E8E8ED]">vijay-visuals-site.pages.dev</code> (CNAME)</div>
          </div>
          <div className="flex items-start gap-2">
            <div className="w-5 h-5 rounded bg-[#1A1A24] flex items-center justify-center text-[#D4AF37] flex-shrink-0">3</div>
            <div>DNS propagation takes 5 minutes to 24 hours. SSL is provisioned automatically after verification.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
