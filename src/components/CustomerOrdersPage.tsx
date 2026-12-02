import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Clock, CreditCard, Package, RefreshCw, Truck } from 'lucide-react';
import { Lang, getI18n } from '../data/content';
import { apiFetch } from '../lib/api';

interface CustomerOrdersPageProps {
  lang: Lang;
  onNavigate: (view: string) => void;
}

interface Order {
  id: number;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: string;
  itemsJson: string;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  gstAmount: number;
  total: number;
  couponCode: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentReference: string;
  status: string;
  createdAt: string;
}

export function CustomerOrdersPage({ lang, onNavigate }: CustomerOrdersPageProps) {
  const t = getI18n(lang);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; orders: Order[]; error?: string }>(
        '/api/customer/orders'
      );
      if (res.ok) {
        setOrders(res.orders || []);
      } else {
        setError(res.error || 'Failed to load orders.');
      }
    } catch {
      setError('Failed to load orders. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const statusLabel = (status: string) => {
    const labels: Record<string, string> = {
      placed: 'Placed',
      confirmed: 'Confirmed',
      paid: 'Paid',
      shipped: 'Shipped',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
      failed: 'Failed',
      refunded: 'Refunded',
    };
    return labels[status] || status;
  };

  const paymentLabel = (status: string) => {
    const labels: Record<string, string> = {
      pending: 'Pending',
      paid: 'Paid',
      failed: 'Failed',
      refunded: 'Refunded',
    };
    return labels[status] || status;
  };

  return (
    <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col">
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('customer-dashboard')}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="text-sm font-medium">Back to Dashboard</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">Orders & Payments</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-5xl mx-auto px-6 sm:px-8 py-12">
        {error && (
          <div className="mb-6 rounded-md border border-[#7a1f1f] bg-[#3a1414]/30 p-3 text-[11px] text-[#fca5a5]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="text-sm text-[#8E8EA2]">
              View your order history, payment status, and receipts. All payments are processed through Razorpay Test Mode.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRefreshing(true);
              loadOrders();
            }}
            disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[#2A2A38] bg-[#0A0A0F] text-sm text-[#B8B8C8] disabled:opacity-50 hover:border-[#D4AF37]/60 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Refresh
          </button>
        </div>

        <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-[#242433] bg-[#060609]">
                <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Order #</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Date</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Payment</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2] text-right">Total</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Reference</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#8E8EA2]">
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#8E8EA2]">
                    No orders found. Start by browsing templates and packages.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id} className="border-b border-[#1A1A26] hover:bg-[#0A0A0F]/50 transition-colors">
                    <td className="px-4 py-3 text-sm font-medium text-white">
                      {order.orderNumber}
                    </td>
                    <td className="px-4 py-3 text-sm text-[#B8B8C8]">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        order.status === 'paid' || order.status === 'confirmed' || order.status === 'delivered'
                          ? 'bg-emerald-950/30 text-emerald-300 border border-emerald-500/30'
                          : order.status === 'failed' || order.status === 'cancelled'
                            ? 'bg-rose-950/30 text-rose-300 border border-rose-500/30'
                            : 'bg-[#1A1A26] text-[#B8B8C8] border border-[#2A2A38]'
                      }`}>
                        {statusLabel(order.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`text-[10px] font-semibold ${
                        order.paymentStatus === 'paid'
                          ? 'text-emerald-300'
                          : order.paymentStatus === 'failed'
                            ? 'text-rose-300'
                            : 'text-[#B8B8C8]'
                      }`}>
                        {paymentLabel(order.paymentStatus)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-right font-medium text-white">
                      ₹{order.total.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-sm text-[#8E8EA2] font-mono">
                      {order.paymentReference || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-8 rounded-xl border border-[#242433] bg-[#0A0A0F] p-6">
          <h3 className="text-sm font-bold text-white mb-4">Payment Information</h3>
          <ul className="space-y-3 text-xs text-[#B8B8C8]">
            <li className="flex items-start gap-2">
              <CreditCard className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>All payments are processed through Razorpay Test Mode in Preview.</span>
            </li>
            <li className="flex items-start gap-2">
              <Package className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>Every payment is verified server-side via Razorpay signature verification.</span>
            </li>
            <li className="flex items-start gap-2">
              <Truck className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>No Cashfree is used anywhere in the customer payment experience.</span>
            </li>
            <li className="flex items-start gap-2">
              <Clock className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>Refunds are processed according to the platform refund policy.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
