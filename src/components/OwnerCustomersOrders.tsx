import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Clock,
  CreditCard,
  Filter,
  Lock,
  Package,
  Phone,
  RefreshCw,
  Search,
  Truck,
  Users,
} from 'lucide-react';
import { Lang, getI18n } from '../data/content';
import { apiFetch } from '../lib/api';
import { useAuth } from '../hooks/useAuth';

interface OwnerCustomer {
  id: number;
  name: string;
  email: string;
  phone: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string;
  status: string;
}

interface OwnerOrder {
  id: number;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  total: number;
  paymentStatus: string;
  status: string;
  createdAt: string;
}

interface OwnerCustomersOrdersProps {
  lang: Lang;
  onNavigate: (view: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function OwnerCustomersOrders({ lang, onNavigate, onNotify }: OwnerCustomersOrdersProps) {
  const t = getI18n(lang);
  const { profile, isPlatformOwner, loading: authLoading, openAuthModal } = useAuth();
  const canView = Boolean(profile) && isPlatformOwner;
  const [customers, setCustomers] = useState<OwnerCustomer[]>([]);
  const [orders, setOrders] = useState<OwnerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadOwnerData = useCallback(async () => {
    // Never call owner-only APIs until the server-verified Owner flag is known.
    if (authLoading || !canView) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [customersRes, ordersRes] = await Promise.all([
        apiFetch<{ customers: OwnerCustomer[] }>('/api/owner/customers'),
        apiFetch<{ orders: OwnerOrder[] }>('/api/owner/orders'),
      ]);
      setCustomers(customersRes.customers || []);
      setOrders(ordersRes.orders || []);
    } catch {
      setError('Failed to load owner data.');
    } finally {
      setLoading(false);
    }
  }, [authLoading, canView]);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadOwnerData();
  }, [loadOwnerData]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return customers.filter((c) =>
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.phone.includes(q)
    );
  }, [customers, searchQuery]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return orders.filter((o) =>
      (o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q)) &&
      (statusFilter === 'all' || o.status === statusFilter)
    );
  }, [orders, searchQuery, statusFilter]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060609]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#D4AF37]/30 border-t-[#D4AF37]" />
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060609] px-6">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#4A1A1A] bg-[#2E1A1A] text-[#F8AFAF]">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-white">Owner access required</h1>
          <p className="mt-2 text-sm text-[#8E8EA2]">
            The Customers &amp; Orders directory is restricted to the verified platform Owner.
            {profile ? ' This account does not hold Owner access.' : ' Sign in with the Owner account to continue.'}
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            {!profile && (
              <button
                type="button"
                onClick={() => openAuthModal('signin')}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-bold text-[#08080A] hover:bg-[#ECC86A] transition-colors"
              >
                Sign in
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="rounded-lg border border-[#2A2A38] bg-[#101018] px-4 py-2 text-sm font-semibold text-[#C5C5D6] hover:text-white transition-colors"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col">
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('owner-dashboard')}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="text-sm font-medium">Back to Owner Dashboard</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">Customers & Orders Management</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-7xl mx-auto px-6 sm:px-8 py-12">
        {error && (
          <div className="mb-6 rounded-md border border-[#7a1f1f] bg-[#3a1414]/30 p-3 text-[11px] text-[#fca5a5]">
            {error}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-3">
          {/* Customers Panel */}
          <div className="lg:col-span-1">
            <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
              <h2 className="text-base font-bold text-white mb-6">Customers</h2>
              <div className="relative mb-6">
                <Search className="w-4 h-4 text-[#8E8EA2] absolute left-3 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search customers…"
                  className="w-full rounded-lg border border-[#242433] bg-[#060609] pl-9 pr-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                {loading ? (
                  <div className="text-center py-8 text-[#8E8EA2]">Loading...</div>
                ) : filteredCustomers.length === 0 ? (
                  <div className="text-center py-8 text-[#8E8EA2]">No customers found.</div>
                ) : (
                  filteredCustomers.map((customer) => (
                    <div
                      key={customer.id}
                      className="p-3 rounded-lg border border-[#242433] bg-[#060609]/50 hover:border-[#D4AF37]/50 cursor-pointer transition-colors group"
                    >
                      <div className="flex justify-between items-start mb-1">
                        <span className="text-sm font-medium text-white">{customer.name}</span>
                        <span className="text-[10px] font-semibold text-[#8E8EA2]">#{customer.id}</span>
                      </div>
                      <p className="text-xs text-[#8E8EA2] mb-2">{customer.email}</p>
                      <div className="flex gap-1 text-[10px]">
                        <span className="px-2 py-0.5 rounded border border-[#2A2A38] text-[#B8B8C8]">
                          {customer.ordersCount} orders
                        </span>
                        <span className="px-2 py-0.5 rounded border border-[#2A2A38] text-[#B8B8C8]">
                          ₹{customer.totalSpent.toLocaleString('en-IN')}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onNotify(`Viewing customer ${customer.name} profile. Customer management via Owner Dashboard.`, 'success');
                          }}
                          className="ml-auto p-1 rounded hover:bg-[#1A1A26] text-[#B8B8C8] hover:text-white transition-colors"
                          title="View profile"
                        >
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Orders Panel */}
          <div className="lg:col-span-2">
            <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-base font-bold text-white">Orders</h2>
                  <p className="text-xs text-[#8E8EA2]">Customer order and payment management</p>
                </div>
                <div className="flex items-center gap-3">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-xs text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                  >
                    <option value="all">All Status</option>
                    <option value="placed">Placed</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="packed">Packed</option>
                    <option value="out_for_delivery">Out for Delivery</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="return_requested">Return Requested</option>
                    <option value="returned">Returned</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setRefreshing(true);
                      loadOwnerData().finally(() => setRefreshing(false));
                    }}
                    disabled={loading}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#2A2A38] bg-[#0A0A0F] text-xs text-[#B8B8C8] disabled:opacity-50 hover:border-[#D4AF37]/60 transition-colors"
                  >
                    <RefreshCw className="w-3 h-3 animate-spin" />
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-[#242433] bg-[#060609]">
                      <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Order #</th>
                      <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Customer</th>
                      <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Total</th>
                      <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Payment</th>
                      <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Status</th>
                      <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-[#8E8EA2]">
                          Loading orders...
                        </td>
                      </tr>
                    ) : filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-[#8E8EA2]">No orders found.</td>
                      </tr>
                    ) : (
                      filteredOrders.map((order) => (
                        <tr key={order.id} className="border-b border-[#1A1A26] hover:bg-[#0A0A0F]/50 transition-colors">
                          <td className="px-4 py-3 text-sm font-medium text-white font-mono">
                            {order.orderNumber}
                          </td>
                          <td className="px-4 py-3 text-sm text-[#B8B8C8]">
                            {order.customerName}
                            <br />
                            <span className="text-[10px] text-[#6B6B84]">{order.customerEmail}</span>
                          </td>
                          <td className="px-4 py-3 text-sm text-right font-medium text-white">
                            ₹{order.total.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-3 text-sm">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              order.paymentStatus === 'paid'
                                ? 'bg-emerald-950/30 text-emerald-300 border border-emerald-500/30'
                                : order.paymentStatus === 'failed'
                                  ? 'bg-rose-950/30 text-rose-300 border border-rose-500/30'
                                  : 'bg-[#1A1A26] text-[#B8B8C8] border border-[#2A2A38]'
                            }`}>
                              {order.paymentStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              order.status === 'delivered' || order.status === 'confirmed'
                                ? 'bg-emerald-950/30 text-emerald-300 border border-emerald-500/30'
                                : order.status === 'cancelled' || order.status === 'failed'
                                  ? 'bg-rose-950/30 text-rose-300 border border-rose-500/30'
                                  : 'bg-[#1A1A26] text-[#B8B8C8] border border-[#2A2A38]'
                            }`}>
                              {order.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm text-[#B8B8C8]">
                            {new Date(order.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
