import React from 'react';
import { Printer, X } from 'lucide-react';
import { maskPaymentReference } from '../lib/paymentDisplay';
import {
  GST_NOT_CHARGED_NOTE,
  GST_NO_INPUT_TAX_CREDIT_NOTE,
  parseGstSnapshot,
} from '../lib/gstConfig';
import { OrderItemLine, OrderRecord } from '../types/platform';

interface InvoiceModalProps {
  order: OrderRecord | null;
  tenantName: string;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ order, tenantName, onClose }) => {
  if (!order) return null;

  let items: OrderItemLine[] = [];
  try {
    const parsed = JSON.parse(order.itemsJson || '[]');
    items = Array.isArray(parsed)
      ? parsed.filter(Boolean).map((line: any) => {
          const unitPrice = Number(line?.unitPrice);
          const lineTotal = Number(line?.lineTotal);
          return {
            ...line,
            name: String(line?.name ?? 'Item'),
            variant: String(line?.variant ?? ''),
            quantity: Number.isFinite(Number(line?.quantity)) ? Number(line.quantity) : 0,
            unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
            lineTotal: Number.isFinite(lineTotal) ? lineTotal : 0,
          } as OrderItemLine;
        })
      : [];
  } catch {
    items = [];
  }

  const snapshot = parseGstSnapshot(order.taxSnapshotJson);
  const registrationStatus = snapshot?.registrationStatus || 'NOT_REGISTERED';
  const paymentStatus = String(order.paymentStatus || '').toLowerCase();
  const verifiedPaid = ['paid', 'settled', 'captured', 'success'].includes(paymentStatus);
  const gstCharged = Boolean(snapshot?.gstCharged);
  const isTaxInvoice =
    snapshot?.documentType === 'tax_invoice' &&
    Boolean(snapshot?.taxRegistrationId) &&
    verifiedPaid;
  const documentTitle = isTaxInvoice ? 'Tax Invoice' : 'Commercial Invoice';
  const legacyStoredTax = !snapshot && Number(order.gstAmount) > 0 ? Number(order.gstAmount) : 0;
  const taxNote = gstCharged
    ? 'GST charged at the seller-configured rate.'
    : `${GST_NOT_CHARGED_NOTE} ${GST_NO_INPUT_TAX_CREDIT_NOTE}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-xl border border-[#2A2A38] bg-[#101016] text-[#E8E8ED] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#222230]">
          <h3 className="font-luxury text-base font-semibold text-white">
            {documentTitle} · {order.invoiceNumber}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-gold-gradient text-[#08080A] text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#8B8B9C] hover:text-white"
              aria-label="Close document"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="printable-invoice p-6 space-y-6 bg-[#0B0B10]">
          <div className="flex flex-wrap justify-between gap-4 border-b border-[#222230] pb-4">
            <div>
              <p className="font-luxury text-lg font-bold text-[#ECC86A]">{tenantName}</p>
              <p className="text-xs text-[#8E8EA0] mt-0.5">{documentTitle}</p>
              {registrationStatus === 'NOT_REGISTERED' && (
                <p className="text-[10px] text-[#8E8EA0] mt-0.5">{GST_NOT_CHARGED_NOTE}</p>
              )}
              {isTaxInvoice && snapshot?.taxRegistrationId && (
                <p className="text-[10px] text-[#8E8EA0] mt-0.5">
                  GSTIN: {snapshot.taxRegistrationId}
                </p>
              )}
            </div>
            <div className="text-right text-xs font-mono-tabular">
              <p className="text-white">Document: {order.invoiceNumber}</p>
              <p className="text-[#8E8EA0]">Order: {order.orderNumber}</p>
              <p className="text-[#8E8EA0]">Date: {new Date(order.createdAt).toLocaleDateString('en-IN')}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-[#8E8EA0] mb-1">Billed &amp; Shipped To</p>
              <p className="text-white font-semibold">{order.customerName}</p>
              <p className="text-[#B4B4C4]">{order.customerPhone}</p>
              {order.customerEmail && <p className="text-[#B4B4C4]">{order.customerEmail}</p>}
              <p className="text-[#B4B4C4] mt-1">{order.shippingAddress}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-[#8E8EA0] mb-1">Payment Summary</p>
              <p className="text-white capitalize">Method: {order.paymentMethod.replace('_', ' ')}</p>
              <p className="text-white capitalize">Status: {order.paymentStatus.replace('_', ' ')}</p>
              {order.paymentReference && <p className="font-mono-tabular text-[#ECC86A]">Ref: {maskPaymentReference(order.paymentReference)}</p>}
              {order.isWholesale && <p className="text-[#ECC86A] mt-1">Wholesale Bulk Pricing Applied</p>}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#242432] text-[#8E8EA0] text-left">
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 px-3">Variant</th>
                  <th className="py-2 px-3 text-right">Qty</th>
                  <th className="py-2 px-3 text-right">Unit Price</th>
                  <th className="py-2 pl-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1C28]">
                {items.map((line, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 pr-3 text-white font-medium">{line.name}</td>
                    <td className="py-2.5 px-3 text-[#9B9BAE]">{line.variant || 'Standard'}</td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular">{line.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular">₹{line.unitPrice.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 pl-3 text-right font-mono-tabular text-white">₹{line.lineTotal.toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#242432] pt-4 ml-auto max-w-xs space-y-1.5 text-xs">
            <div className="flex justify-between text-[#A3A3B5]">
              <span>Subtotal</span>
              <span className="font-mono-tabular">₹{order.subtotal.toLocaleString('en-IN')}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Discount ({order.couponCode || 'Promo'})</span>
                <span className="font-mono-tabular">-₹{order.discount.toLocaleString('en-IN')}</span>
              </div>
            )}
            {gstCharged && (
              <div className="flex justify-between text-[#A3A3B5]">
                <span>GST</span>
                <span className="font-mono-tabular">₹{(snapshot?.gstAmountInr || 0).toLocaleString('en-IN')}</span>
              </div>
            )}
            {legacyStoredTax > 0 && (
              <div className="flex justify-between text-amber-400">
                <span>Stored tax (legacy, unverified)</span>
                <span className="font-mono-tabular">₹{legacyStoredTax.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between text-[#A3A3B5]">
              <span>Delivery Fee</span>
              <span className="font-mono-tabular">₹{order.deliveryFee.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-sm font-semibold text-white pt-2 border-t border-[#242432]">
              <span>Grand Total (INR)</span>
              <span className="font-mono-tabular text-[#ECC86A]">₹{order.total.toLocaleString('en-IN')}</span>
            </div>
            <p className="pt-1 text-[10px] leading-relaxed text-[#D8C99A]">{taxNote}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
