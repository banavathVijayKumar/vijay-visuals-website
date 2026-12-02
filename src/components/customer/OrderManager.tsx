// ============================================================================
// src/components/customer/OrderManager.tsx
// Order management for a customer website.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Package,
  CreditCard,
  RefreshCw,
  Truck,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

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

interface OrderManagerProps {
  lang?: string;
  websiteId?: string;
}

export function OrderManager({ lang = 'en', websiteId }: OrderManagerProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!websiteId) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; orders: Order[]; migrationRequired?: boolean }>(
        `/api/customer/orders?websiteId=${encodeURIComponent(websiteId)}`
      );
      if (res.ok) {
        setOrders(res.orders || []);
      } else {
        setError('Failed to load orders.');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, [websiteId]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadOrders();
    setRefreshing(false);
  };

  const formatPrice = (p: number) => `₹${p.toLocaleString()}`;

  const statusColor = (status: string) => {
    switch ((status || '').toLowerCase()) {
      case 'delivered': return 'text-[#10B981] border-[#10B981]/20 bg-[#10B981]/10';
      case 'shipped': return 'text-[#3B82F6] border-[#3B82F6]/20 bg-[#3B82F6]/10';
      case 'packed': case 'ready_for_pickup': return 'text-[#F59E0B] border-[#F59E0B]/20 bg-[#F59E0B]/10';
      case 'confirmed': return 'text-[#8B5CF6] border-[#8B5CF6]/20 bg-[#8B5CF6]/10';
      case 'cancelled': case 'refunded': return 'text-[#EF4444] border-[#EF4444]/20 bg-[#EF4444]/10';
      default: return 'text-[#6B6B80] border-[#6B6B80]/20 bg-[#6B6B80]/10';
    }
  };

  const statusLabel = (status: string) => {
    switch ((status || '').toLowerCase()) {
      case 'placed': return 'Pending';
      case 'packed': return 'Ready for Pickup';
      case 'ready_for_pickup': return 'Ready for Pickup';
      default: return status.charAt(0).toUpperCase() + status.slice(1);
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-[#8E8EA2] text-sm">Loading orders...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-[#E8E8ED]">Orders</h2>
          <p className="text-[#8E8EA2] text-sm">
            Track and manage customer orders for your store.
          </p>
        </div>
        <button
          onClick={handleRefresh}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#252534] bg-[#0E0E15] text-[#A7A7BA] text-sm font-semibold hover:text-[#E8E8ED] hover:border-[#3A3A4E] transition-colors disabled:opacity-60"
          disabled={refreshing}
        >
          {refreshing ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-[#4A1A1A] bg-[#2E1A1A]/30 p-4 text-[#F8AFAF] text-sm">
          {error}
        </div>
      )}

      <div className="bg-[#0E0E15] rounded-xl border border-[#252534] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[#08080A]/50 border-b border-[#1A1A24]">
              <tr>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium">Order #</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium">Customer</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-right">Total</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-center">Payment</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-center">Status</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A1A24]">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#6B6B80] text-sm">
                    No orders yet. Orders will appear here when customers place them.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#08080A]/30 transition-colors">
                    <td className="px-4 py-4">
                      <div className="text-sm font-medium text-[#E8E8ED]">#{o.orderNumber}</div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-sm font-medium text-[#E8E8ED]">{o.customerName}</div>
                      <div className="text-xs text-[#8E8EA2]">{o.customerPhone}</div>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="text-sm font-medium text-[#E8E8ED]">{formatPrice(o.total)}</div>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{
                          backgroundColor: o.paymentStatus === 'paid' ? '#10B981' : '#6B6B80',
                        }} />
                        <span className="text-xs text-[#8E8EA2]">
                          {o.paymentMethod === 'upi_reference' ? 'UPI' : o.paymentMethod === 'cod' ? 'COD' : o.paymentMethod}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${statusColor(o.status)}`}>
                        {statusLabel(o.status)}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-sm text-[#E8E8ED]">{new Date(o.createdAt).toLocaleDateString()}</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
