// ============================================================================
// POST /api/orders — Production Storefront Checkout Endpoint (Cloudflare D1)
// - Server-side price, stock & coupon recalculation (never trusts client totals)
// - Atomic stock check & decrement
// - Rate-limited duplicate submission guard
// - Honest payment status: NEVER marks online/UPI payments as "paid" without
//   verified gateway webhook / manual merchant verification.
// ============================================================================

import { requireUser } from './_auth';
import {
  sendTransactionalEmail,
  buildOrderConfirmationEmailHtml,
  resolveVerifiedTenantSender,
} from './_email';
import { sendWhatsAppNotification } from './_whatsapp';
import { releaseReservedStock, reservationLines } from './_stockReservation';
import { dispatchLifecycleNotification } from './_lifecycleNotifications';
import { redactPiiText } from './_pii';
import { resolveTenantPublicUrl } from './_tenantUrl';
import {
  SELLER_OWNED_CHECKOUT_ENABLED,
  getSellerOwnedGatewayAuthorization,
} from './payments/_sellerGateway';
import {
  PagesContext,
  checkRateLimit,  rateLimitResponse,
  getClientIp,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  randomHex,
  sanitizeText,
} from './_shared';
import {
  findPublicationByIdentifier,
  isMissingTableError,
  mapOrderRowToUi,
  parseProductMeta,
} from './_tenantAccess';
import { getTenantGstConfig } from './_gst';
import {
  GST_NOT_CHARGED_NOTE,
  GST_NO_INPUT_TAX_CREDIT_NOTE,
  resolveEffectiveGstPercent,
} from '../../src/lib/gstConfig';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ error: 'Order storage is not configured.' }, 503);
  }
  const db = env.DB;

  const clientIp = getClientIp(request);
  const rl = await checkRateLimit(env, `order_create:${clientIp}`, 15, 600);
  if (!rl.allowed) return rateLimitResponse(rl, 'Too many order attempts. Please wait a few minutes and try again.')

  // Optional authenticated customer attribution
  let customerUserId: string | null = null;
  if (request.headers.get('Authorization')) {
    const auth = await requireUser(request, env);
    if (auth.ok) customerUserId = auth.user.id;
  }

  const body = await parseJsonBody<Record<string, any>>(request);
  if (!body) {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }

  const tenantIdentifier = body.tenantId ?? body.tenantSlug ?? body.websiteId;
  if (!tenantIdentifier) {
    return jsonResponse({ error: 'Storefront identifier is required.' }, 400);
  }

  const pub = await findPublicationByIdentifier(env, String(tenantIdentifier));
  if (!pub || pub.status !== 'published') {
    return jsonResponse({ error: 'This storefront is not currently accepting orders.' }, 404);
  }

  // Tenant/seller tax status is read only for this website. Platform status is
  // never applied to store orders, and product rates never charge when the
  // seller is NOT_REGISTERED.
  const tenantGst = await getTenantGstConfig(env, pub.website_id);

  const customerName = sanitizeText(body.customerName, 120);
  const customerPhone = sanitizeText(body.customerPhone, 30);
  const customerEmail = sanitizeText(body.customerEmail, 160).toLowerCase();
  const rawMethod = String(body.paymentMethod || 'cod').toLowerCase();
  const dbPaymentMethod: 'cod' | 'upi_manual' | 'razorpay_online' =
    rawMethod === 'upi_reference' || rawMethod === 'upi_manual'
      ? 'upi_manual'
      : rawMethod === 'online' || rawMethod === 'razorpay_online'
        ? 'razorpay_online'
        : 'cod';
  const streetAddress = sanitizeText(body.shippingAddress, 320);
  const city = sanitizeText(body.city, 80);
  const state = sanitizeText(body.state, 80);
  const pincode = sanitizeText(body.pincode, 16).replace(/[^A-Za-z0-9-\s]/g, '');
  const deliveryInstructions = sanitizeText(body.deliveryInstructions, 240);

  if (pincode && pincode.replace(/\D/g, '').length > 0 && pincode.replace(/\D/g, '').length < 4) {
    return jsonResponse({ error: 'Please enter a valid postal/PIN code.' }, 400);
  }

  const addressParts = [streetAddress, city, state, pincode ? `PIN: ${pincode}` : ''].filter(Boolean);
  const composedAddress = deliveryInstructions
    ? `${addressParts.join(', ')} | Note: ${deliveryInstructions}`
    : addressParts.join(', ');
  const shippingAddress = composedAddress.slice(0, 600);

  if (!customerName || customerName.length < 2) {
    return jsonResponse({ error: 'Customer full name is required.' }, 400);
  }
  if (dbPaymentMethod !== 'razorpay_online' && (!customerPhone || customerPhone.replace(/\D/g, '').length < 8)) {
    return jsonResponse({ error: 'A valid phone number is required for order delivery.' }, 400);
  }
  if (!streetAddress || streetAddress.length < 5) {
    return jsonResponse({ error: 'Delivery address is required.' }, 400);
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0 || rawItems.length > 50) {
    return jsonResponse({ error: 'Cart must contain between 1 and 50 items.' }, 400);
  }

  let parsedWebsite: Record<string, any> = {};
  try {
    parsedWebsite = pub.website_json ? JSON.parse(pub.website_json) : {};
  } catch {}

  if (dbPaymentMethod === 'razorpay_online' && (!customerEmail || !customerPhone)) {
    return jsonResponse(
      {
        error: 'Valid customer email and phone are required for online payment.',
        code: 'CUSTOMER_CONTACT_REQUIRED',
      },
      422
    );
  }

  if (dbPaymentMethod === 'cod' && parsedWebsite.codEnabled === false) {
    return jsonResponse(
      { error: 'Cash on Delivery is not enabled for this store.' },
      400
    );
  }

  const paymentReference = sanitizeText(body.paymentReference, 100);
  if (dbPaymentMethod === 'upi_manual' && !paymentReference) {
    return jsonResponse({ error: 'UPI transaction UTR/reference number is required.' }, 400);
  }

  const deliveryFee = Math.max(0, Math.round(Number(parsedWebsite.deliveryFee || 0)));
  const isWholesale = Boolean(body.isWholesale);

  let compensationOrderNumber = '';
  let compensationCustomerId = '';
  let compensationWebsiteId = '';
  let orderLinesForCompensation = [] as Array<{
    productId: number;
    name: string;
    variant: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  let stockReservationAttempted = false;

  try {
    // 1. Validate every item against authoritative D1 store_products table
    const orderLines: Array<{
      productId: number;
      name: string;
      variant: string;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
    }> = [];
    let subtotal = 0;
    let gstSubtotal = 0;

    for (const item of rawItems) {
      const productId = Number(item?.productId);
      const quantity = Math.round(Number(item?.quantity));
      const variant = sanitizeText(item?.variant, 60) || 'Standard';

      if (!Number.isInteger(productId) || productId <= 0) {
        return jsonResponse({ error: 'Invalid product in cart.' }, 400);
      }
      if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 500) {
        return jsonResponse({ error: 'Invalid item quantity.' }, 400);
      }

      // Legacy sandbox test item (product 999999) is rejected.
      if (productId === 999999) {
        return jsonResponse({ error: 'Sandbox test items are disabled for storefront orders.' }, 403);
      }

      const prod = await env.DB.prepare(
        `SELECT id, name, price_inr, gst_percent, stock_qty, variants_json, is_active
         FROM store_products
         WHERE id = ? AND website_id = ? LIMIT 1`
      )
        .bind(productId, pub.website_id)
        .first<{
          id: number;
          name: string;
          price_inr: number;
          gst_percent: number;
          stock_qty: number;
          variants_json?: string | null;
          is_active: number;
        }>();

      if (!prod || prod.is_active !== 1) {
        return jsonResponse({ error: `Product #${productId} is no longer available.` }, 400);
      }
      if (prod.stock_qty < quantity) {
        return jsonResponse(
          { error: `Insufficient stock for "${prod.name}". Only ${prod.stock_qty} available.` },
          409
        );
      }

      const meta = parseProductMeta(prod.variants_json);
      const unitPrice =
        isWholesale && meta.wholesalePrice > 0 && quantity >= meta.minWholesaleQty
          ? meta.wholesalePrice
          : Number(prod.price_inr);
      const lineTotal = unitPrice * quantity;
      const effectiveProductGstPercent = resolveEffectiveGstPercent(
        tenantGst.registrationStatus,
        prod.gst_percent
      );
      gstSubtotal += Math.round((lineTotal * effectiveProductGstPercent) / 100);
      subtotal += lineTotal;
      orderLines.push({
        productId: prod.id,
        name: prod.name,
        variant,
        quantity,
        unitPrice,
        lineTotal,
      });
    }

    // 2. Validate & apply optional coupon server-side
    let discount = 0;
    let appliedCode = '';
    const requestedCoupon = sanitizeText(body.couponCode, 40).toUpperCase();
    if (requestedCoupon) {
      try {
        const coup = await env.DB.prepare(
          `SELECT id, code, discount_type, discount_value, min_order_inr, max_discount_inr, expires_at
           FROM store_coupons
           WHERE website_id = ? AND UPPER(code) = ? AND is_active = 1 LIMIT 1`
        )
          .bind(pub.website_id, requestedCoupon)
          .first<Record<string, any>>();
        if (coup && subtotal >= Number(coup.min_order_inr || 0)) {
          const expMs = coup.expires_at ? Date.parse(String(coup.expires_at)) : NaN;
          if (!Number.isFinite(expMs) || expMs >= Date.now()) {
            appliedCode = String(coup.code);
            if (coup.discount_type === 'flat') {
              discount = Math.min(subtotal, Number(coup.discount_value || 0));
            } else {
              discount = Math.round((subtotal * Number(coup.discount_value || 0)) / 100);
              if (coup.max_discount_inr) {
                discount = Math.min(discount, Number(coup.max_discount_inr));
              }
            }
            await env.DB.prepare(
              'UPDATE store_coupons SET used_count = used_count + 1 WHERE id = ?'
            )
              .bind(coup.id)
              .run();
          }
        }
      } catch {
        // Optional store_coupons table may not exist
      }
    }

    orderLinesForCompensation = orderLines.slice();
    compensationWebsiteId = pub.website_id;
    const hasSandboxItem = orderLines.some((l) => l.productId === 999999);
    // Sandbox storefront mode is always off.
    const isSandboxTestOrder = hasSandboxItem || false;
    const effectiveDeliveryFee = hasSandboxItem ? 0 : deliveryFee;
    const taxableSubtotal = Math.max(0, subtotal - discount);
    // Apply the same line-item GST rates after a proportional discount.
    const gstAmountInr =
      subtotal > 0 ? Math.round((gstSubtotal * taxableSubtotal) / subtotal) : 0;
    const total = taxableSubtotal + gstAmountInr + effectiveDeliveryFee;
    const gstCharged =
      tenantGst.registrationStatus === 'REGISTERED' && gstAmountInr > 0;
    const taxSnapshot = {
      registrationStatus: tenantGst.registrationStatus,
      taxRegistrationId: gstCharged ? tenantGst.taxRegistrationId : '',
      gstPercent:
        gstCharged && subtotal > 0 ? Math.max(0, Math.min(28, Math.round((gstSubtotal * 100) / subtotal))) : 0,
      gstAmountInr: gstCharged ? gstAmountInr : 0,
      gstCharged,
      documentType:
        gstCharged && tenantGst.taxRegistrationId ? 'tax_invoice' : 'commercial_invoice',
      taxNote: gstCharged
        ? 'GST charged at the seller-configured rate.'
        : `${GST_NOT_CHARGED_NOTE} ${GST_NO_INPUT_TAX_CREDIT_NOTE}`,
      noInputTaxCredit: !gstCharged || !tenantGst.taxRegistrationId,
      capturedAt: new Date().toISOString(),
    };
    const orderNumber = isSandboxTestOrder
      ? `TEST-ORD-${Date.now().toString().slice(-6)}-${randomHex(2).toUpperCase()}`
      : `VV-${Date.now().toString().slice(-6)}-${randomHex(2).toUpperCase()}`;

    // 3/4. Seller-owned gateway adapter is intentionally NOT implemented here.
    // The seller-owned gate above rejects online storefront checkout before this point, so
    // no platform-global credential, fake split, payout or settlement is used
    // for storefront proceeds. A separately approved seller-owned provider
    // adapter must be added before this branch may ever be re-enabled.

    if (dbPaymentMethod === 'razorpay_online' && !SELLER_OWNED_CHECKOUT_ENABLED) {
      const auth = await getSellerOwnedGatewayAuthorization(env, pub.website_id, pub.owner_id);
      if (!auth.authorized) {
        return jsonResponse(
          { error: 'Seller-owned payment gateway is not ready for storefront checkout.', code: 'SELLER_GATEWAY_NOT_READY' },
          503
        );
      }
    }

    // 5. Atomically reserve stock, insert the order and its payment ledger row.
    // The gateway order already exists at this point, so a D1 failure cannot
    // leave inventory decremented without an order.
    const effectiveShippingAddress = isSandboxTestOrder
      ? `[SANDBOX TEST ORDER] ${shippingAddress}`
      : shippingAddress;
    const stockLines = reservationLines(orderLines);
    const statements: Array<ReturnType<typeof db.prepare>> = [];
    for (const line of stockLines) {
      statements.push(
        env.DB.prepare(
          `UPDATE store_products
           SET stock_qty = stock_qty - ?, updated_at = datetime('now')
           WHERE id = ? AND website_id = ? AND stock_qty >= ?`
        )
          .bind(line.quantity, line.productId, pub.website_id, line.quantity)
      );
    }
    statements.push(
      env.DB.prepare(
        `INSERT INTO store_orders
         (order_number, website_id, owner_id, customer_user_id, customer_name, customer_phone, customer_email,
          shipping_address, items_json, subtotal_inr, discount_inr, gst_inr, shipping_inr, total_inr,
          coupon_code, payment_method, payment_status, gateway_order_id, gateway_payment_id, order_status,
           tax_snapshot_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, 'placed', ?)`
      )
        .bind(
          orderNumber,
          pub.website_id,
          pub.owner_id,
          customerUserId,
          isSandboxTestOrder ? `[SANDBOX TEST] ${customerName}` : customerName,
          customerPhone,
          customerEmail,
          effectiveShippingAddress,
          JSON.stringify(orderLines),
          subtotal,
          discount,
          gstAmountInr,
          effectiveDeliveryFee,
          total,
          appliedCode,
          dbPaymentMethod,
          '',
          paymentReference,
          JSON.stringify(taxSnapshot)
        )
    );

    // No legacy online payment ledger row is created for storefront orders. Platform-global
    // merchant accounts must not appear in storefront collection records.
    compensationOrderNumber = orderNumber;
    compensationCustomerId = customerUserId || '';
    stockReservationAttempted = true;
    if (!db.batch) throw new Error('D1 batch is unavailable.');
    const batch = db.batch;
    const writeResults = await batch.call(db, statements);

    let insufficientLineName = '';
    stockLines.forEach((line, index) => {
      if (!insufficientLineName && Number(writeResults[index]?.meta?.changes || 0) < 1) {
        insufficientLineName = line.name || `Product ${line.productId}`;
      }
    });
    if (insufficientLineName) {
      await releaseReservedStock(env, {
        websiteId: pub.website_id,
        orderNumber,
        lines: stockLines,
        actorId: customerUserId || 'system',
      });
      await env.DB.prepare(
        `UPDATE store_orders
         SET order_status = 'cancelled', payment_status = 'failed', updated_at = datetime('now')
         WHERE order_number = ? AND website_id = ? AND payment_status = 'pending'`
      )
        .bind(orderNumber, pub.website_id)
        .run();
      return jsonResponse(
        { error: `Stock changed while placing order for "${insufficientLineName}". Please retry.` },
        409
      );
    }

    const orderId = Number(writeResults[stockLines.length]?.meta?.last_row_id || 0);

    const createdRow = orderId
      ? await env.DB.prepare('SELECT * FROM store_orders WHERE id = ? LIMIT 1')
          .bind(orderId)
          .first<Record<string, any>>()
      : await env.DB.prepare('SELECT * FROM store_orders WHERE order_number = ? LIMIT 1')
          .bind(orderNumber)
          .first<Record<string, any>>();

    // Owner in-app alert: durable, provider-independent, never a real contact.
    await dispatchLifecycleNotification(env, {
      websiteId: pub.website_id,
      eventType: 'new_order_owner_alert',
      subject: redactPiiText(`New order #${orderNumber}`),
      message: redactPiiText(
        `New order #${orderNumber} received for ₹${(total || 0).toLocaleString('en-IN')} (${orderLines.length} item(s)). Review and accept it in the owner dashboard.`
      ),
      recipientUserId: pub.owner_id || null,
    });

    // Dispatch Order Received Notifications (Resend Email & WhatsApp)
    const formattedAmount = `₹${(total || 0).toLocaleString('en-IN')}`;
    const storeName = sanitizeText(pub.business_name || '', 80) || 'Your Store';
    const storeLink = await resolveTenantPublicUrl(env, pub);
    const storeUrl = storeLink.url;
    const verifiedTenantSender = await resolveVerifiedTenantSender(env, pub.website_id);
    if (customerEmail && customerEmail.includes('@')) {
      try {
        const orderEmailHtml = buildOrderConfirmationEmailHtml({
          customerName,
          orderNumber,
          packageName: `${storeName} Order`,
          amountFormatted: formattedAmount,
          dashboardUrl: storeUrl,
          businessName: storeName,
          storeUrl,
        });
        await sendTransactionalEmail(env, {
          to: customerEmail,
          subject: `Order Confirmed: #${orderNumber}`,
          html: orderEmailHtml,
          text: `Your order #${orderNumber} for ${formattedAmount} has been placed.`,
          eventType: 'order_received',
          websiteId: pub.website_id,
          audience: 'customer',
          tenantBrandName: storeName,
          verifiedSenderEmail: verifiedTenantSender?.email,
          verifiedSenderDomain: verifiedTenantSender?.domain,
          idempotencyKey: `ord_em_${orderNumber}`,
        });
      } catch (err) {
        console.error('Failed to dispatch order email notification:', err);
      }
    }

    if (customerPhone) {
      try {
        const waMsg = [
          `🛍 *${storeName} — Order Confirmed* 🛍`,
          ``,
          `Hello ${customerName},`,
          `Your order *#${orderNumber}* has been successfully placed.`,
          ``,
          `💰 *Total Amount:* ${formattedAmount}`,
          `📦 *Items:* ${orderLines.length} item(s)`,
          `📍 *Delivery Address:* ${streetAddress}, ${city}`,
          ``,
          `Track your order status: ${storeUrl}`,
          ``,
          `Thank you for shopping with us!`,
        ].join('\n');

        await sendWhatsAppNotification(env, {
          toPhone: customerPhone,
          messageText: waMsg,
          eventType: 'order_received',
          websiteId: pub.website_id,
          idempotencyKey: `ord_wa_${orderNumber}`,
        });
      } catch (err) {
        console.error('Failed to dispatch order WhatsApp notification:', err);
      }
    }

    return jsonResponse(
      {
        order: createdRow
          ? mapOrderRowToUi(createdRow, Number(pub.rowid || 0))
          : null,
      },
      201
    );
  } catch (err) {
    // If a gateway order was created and reservation was attempted, release
    // any inventory that may have been committed before the failure. The
    // release is keyed by order number and safe to retry.
    if (stockReservationAttempted && compensationOrderNumber) {
      const reserved = orderLinesForCompensation;
      if (reserved.length) {
        await releaseReservedStock(env, {
          websiteId: compensationWebsiteId,
          orderNumber: compensationOrderNumber,
          lines: reserved,
          actorId: compensationCustomerId || 'system',
        });
      }
    }
    if (isMissingTableError(err)) {
      return jsonResponse(
        {
          error:
            'Online order checkout requires D1 migration 0003 (store_orders, store_products). Please contact the store via WhatsApp.',
          code: 'MIGRATION_REQUIRED',
        },
        503
      );
    }
    return jsonResponse({ error: 'Unable to place order right now. Please try again.' }, 500);
  }
}
