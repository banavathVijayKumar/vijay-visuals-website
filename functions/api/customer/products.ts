// ============================================================================
// Customer Product Management APIs
// GET    /api/customer/products        — List products for owned websites
// POST   /api/customer/products        — Create a product
// PATCH  /api/customer/products/:id    — Update a product
// DELETE /api/customer/products/:id    — Delete (soft/hard) a product
// All endpoints enforce strict tenant ownership via D1.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
  checkRateLimit,
  rateLimitResponse,
  getClientIp,
} from '../_shared';
import {
  assertProductQuota,
  encodeProductMeta,
  isMissingTableError,
  mapProductRowToUi,
  parseProductMeta,
  requireTenantOwnerAccess,
  validateSafeImageSource,
  validateSafeHttpUrl,
} from '../_tenantAccess';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

// GET /api/customer/products?websiteId=...
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `customer_api_products_get:${getClientIp(request)}`, 60, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Product list rate limit exceeded. Please slow down.');

  const url = new URL(request.url);
  const websiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);
  if (!websiteId) {
    return errorJson('websiteId is required.', 400);
  }

  const access = await requireTenantOwnerAccess(env, auth.user, websiteId, [
    'business_owner',
    'business_manager',
  ]);
  if (!access.ok) return access.response;

  try {
    const res = await env.DB.prepare(
      `SELECT * FROM store_products WHERE website_id = ? ORDER BY id DESC LIMIT 200`
    )
      .bind(websiteId)
      .all<Record<string, any>>();

    const products = (res.results || []).map((p) =>
      mapProductRowToUi(p, Number(access.row.rowid || 0))
    );

    return jsonResponse({ ok: true, products, websiteId });
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ ok: true, products: [], websiteId, migrationRequired: true });
    }
    return errorJson('Unable to load products.', 500);
  }
}

// POST /api/customer/products — Create a new product
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `customer_api_products_post:${getClientIp(request)}`, 20, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Product creation rate limit exceeded. Please slow down.');

  const body = await parseJsonBody<{
    websiteId?: string;
    name?: string;
    category?: string;
    description?: string;
    price?: number;
    compareAtPrice?: number;
    stock?: number;
    lowStockThreshold?: number;
    sku?: string;
    barcode?: string;
    imageUrl?: string;
    images?: string[];
    variants?: string[];
    featured?: boolean;
    bestseller?: boolean;
    active?: boolean;
    wholesalePrice?: number;
    minWholesaleQty?: number;
    specs?: string;
    videoUrl?: string;
    subcategory?: string;
  }>(request);
  if (!body) return errorJson('Invalid JSON body.', 400);

  const websiteId = sanitizeText(body.websiteId || '', 120);
  if (!websiteId) return errorJson('websiteId is required.', 400);

  const access = await requireTenantOwnerAccess(env, auth.user, websiteId, [
    'business_owner',
    'business_manager',
  ]);
  if (!access.ok) return access.response;

  const name = sanitizeText(body.name || '', 160);
  if (!name) return errorJson('Product name is required.', 400);

  const category = sanitizeText(body.category || 'General', 80);
  const description = sanitizeText(body.description || '', 1000);
  const price = Math.max(0, Math.round(Number(body.price || 0)));
  const compareAtPrice = body.compareAtPrice !== undefined ? Math.max(0, Math.round(Number(body.compareAtPrice || 0))) : null;
  const stock = Math.max(0, Math.min(1_000_000, Math.round(Number(body.stock || 0))));
  const lowStockThreshold = Math.max(0, Math.min(10000, Math.round(Number(body.lowStockThreshold || 5))));
  const sku = sanitizeText(body.sku || '', 80);
  const barcode = sanitizeText(body.barcode || '', 80);
  const active = body.active !== false ? 1 : 0;

  const images: string[] = [];
  if (body.imageUrl) {
    const valid = validateSafeImageSource(body.imageUrl);
    if (valid) images.push(valid);
  }
  if (Array.isArray(body.images)) {
    for (const img of body.images) {
      const valid = validateSafeImageSource(img);
      if (valid && !images.includes(valid)) images.push(valid);
      if (images.length >= 6) break;
    }
  }

  const variants: string[] = Array.isArray(body.variants)
    ? body.variants.map((v) => sanitizeText(v, 60)).filter(Boolean).slice(0, 20)
    : [];

  const quota = await assertProductQuota(env, websiteId, String(access.row.owner_id), auth.user.isOwner || auth.user.isSuperAdmin);
  if (!quota.ok) return quota.error;

  const variantsJson = encodeProductMeta({
    variants,
    subcategory: sanitizeText(body.subcategory || '', 80),
    featured: Boolean(body.featured),
    bestseller: Boolean(body.bestseller),
    specs: sanitizeText(body.specs || '', 600),
    videoUrl: validateSafeHttpUrl(body.videoUrl || '', 400),
    wholesalePrice: body.wholesalePrice !== undefined ? Math.max(0, Math.round(Number(body.wholesalePrice || 0))) : 0,
    minWholesaleQty: body.minWholesaleQty !== undefined ? Math.max(1, Math.round(Number(body.minWholesaleQty || 1))) : 1,
  });

  try {
    const res = await env.DB.prepare(
      `INSERT INTO store_products
       (website_id, owner_id, sku, barcode, name, category, description, price_inr,
        compare_at_price_inr, stock_qty, low_stock_threshold, variants_json, images_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        websiteId,
        String(access.row.owner_id),
        sku,
        barcode,
        name,
        category,
        description,
        price,
        compareAtPrice,
        stock,
        lowStockThreshold,
        variantsJson,
        JSON.stringify(images),
        active
      )
      .run();

    const newId = Number(res?.meta?.last_row_id || 0);
    const created = await env.DB.prepare('SELECT * FROM store_products WHERE id = ? LIMIT 1')
      .bind(newId)
      .first<Record<string, any>>();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: access.effectiveRole,
      action: 'product_created',
      targetType: 'product',
      targetId: String(newId),
      details: { websiteId, name, price, stock },
    });

    return jsonResponse({
      ok: true,
      product: created ? mapProductRowToUi(created, Number(access.row.rowid || 0)) : null,
    }, 201);
  } catch (err) {
    console.error('Product creation failed:', err);
    return errorJson('Unable to create product.', 500);
  }
}

// PATCH /api/customer/products/:id — Update a product
export async function onRequestPatch(context: PagesContext<{ id: string }>): Promise<Response> {
  const { request, env, params } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `customer_api_products_patch:${getClientIp(request)}`, 30, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Product update rate limit exceeded. Please slow down.');

  const productId = Number(params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return errorJson('Invalid product ID.', 400);
  }

  let existing: Record<string, any> | null = null;
  try {
    existing = await env.DB.prepare('SELECT * FROM store_products WHERE id = ? LIMIT 1')
      .bind(productId)
      .first<Record<string, any>>();
  } catch (err) {
    if (isMissingTableError(err)) {
      return errorJson('Product storage requires D1 migration.', 503, { code: 'MIGRATION_REQUIRED' });
    }
    return errorJson('Unable to load product.', 500);
  }

  if (!existing) return errorJson('Product not found.', 404);

  const access = await requireTenantOwnerAccess(env, auth.user, String(existing.website_id), [
    'business_owner',
    'business_manager',
  ]);
  if (!access.ok) return access.response;

  const body = await parseJsonBody<Record<string, any>>(request);
  if (!body) return errorJson('Invalid JSON body.', 400);

  const nextName = typeof body.name === 'string' && body.name.trim() ? sanitizeText(body.name, 160) : String(existing.name);
  const nextCategory = typeof body.category === 'string' && body.category.trim() ? sanitizeText(body.category, 80) : String(existing.category);
  const nextDescription = typeof body.description === 'string' ? sanitizeText(body.description, 1000) : String(existing.description || '');
  const nextSku = body.sku !== undefined ? sanitizeText(body.sku, 80) : String(existing.sku || '');
  const nextBarcode = body.barcode !== undefined ? sanitizeText(body.barcode, 80) : String(existing.barcode || '');
  const nextActive = body.active !== undefined ? (body.active ? 1 : 0) : Number(existing.is_active ?? 1);
  const nextLowStock = body.lowStockThreshold !== undefined ? Math.max(0, Math.min(10000, Math.round(Number(body.lowStockThreshold)))) : Number(existing.low_stock_threshold ?? 5);

  let nextPrice = Number(existing.price_inr);
  if (body.price !== undefined) {
    const p = Math.round(Number(body.price));
    if (!Number.isFinite(p) || p < 0 || p > 100_000_000) {
      return errorJson('Price must be a valid non-negative amount.', 400);
    }
    nextPrice = p;
  }

  let nextCompareAt = existing.compare_at_price_inr !== null && existing.compare_at_price_inr !== undefined ? Number(existing.compare_at_price_inr) : null;
  if (body.compareAtPrice !== undefined) {
    const cap = Math.round(Number(body.compareAtPrice || 0));
    nextCompareAt = Number.isFinite(cap) && cap > 0 ? cap : null;
  }

  let nextStock = Number(existing.stock_qty);
  const rawStock = body.stock !== undefined ? body.stock : body.stockQty;
  if (rawStock !== undefined) {
    const s = Math.round(Number(rawStock));
    if (!Number.isFinite(s) || s < 0 || s > 1_000_000) {
      return errorJson('Stock must be a valid non-negative integer.', 400);
    }
    nextStock = s;
  } else if (body.stockDelta !== undefined) {
    const delta = Math.round(Number(body.stockDelta));
    if (!Number.isFinite(delta)) return errorJson('Stock adjustment delta must be a valid integer.', 400);
    const resultingStock = nextStock + delta;
    if (resultingStock < 0) {
      return errorJson(`Stock adjustment rejected: Current inventory (${nextStock}) cannot be reduced by ${Math.abs(delta)}.`, 400);
    }
    nextStock = resultingStock;
  }

  let nextImagesJson = String(existing.images_json || '[]');
  if (Array.isArray(body.images)) {
    const validImgs: string[] = [];
    for (const img of body.images) {
      const valid = validateSafeImageSource(img);
      if (valid && !validImgs.includes(valid)) validImgs.push(valid);
      if (validImgs.length >= 6) break;
    }
    nextImagesJson = JSON.stringify(validImgs);
  } else if (typeof body.imageUrl === 'string') {
    const validImg = validateSafeImageSource(body.imageUrl);
    nextImagesJson = JSON.stringify(validImg ? [validImg] : []);
  }

  const prevMeta = parseProductMeta(existing.variants_json);
  let nextVariants = prevMeta.variants;
  if (typeof body.variantsJson === 'string') {
    try {
      const parsed = JSON.parse(body.variantsJson);
      if (Array.isArray(parsed)) {
        nextVariants = parsed.map((v) => sanitizeText(v, 60)).filter(Boolean).slice(0, 20);
      }
    } catch {}
  } else if (Array.isArray(body.variants)) {
    nextVariants = body.variants.map((v: unknown) => sanitizeText(v, 60)).filter(Boolean).slice(0, 20);
  }

  const nextVariantsJson = encodeProductMeta({
    variants: nextVariants,
    subcategory: typeof body.subcategory === 'string' ? sanitizeText(body.subcategory, 80) : prevMeta.subcategory,
    featured: typeof body.featured === 'boolean' ? body.featured : prevMeta.featured,
    bestseller: typeof body.bestseller === 'boolean' ? body.bestseller : prevMeta.bestseller,
    specs: typeof body.specs === 'string' ? sanitizeText(body.specs, 600) : prevMeta.specs,
    videoUrl: typeof body.videoUrl === 'string' ? validateSafeHttpUrl(body.videoUrl, 400) : prevMeta.videoUrl,
    wholesalePrice: body.wholesalePrice !== undefined ? Math.max(0, Math.round(Number(body.wholesalePrice || 0))) : prevMeta.wholesalePrice,
    minWholesaleQty: body.minWholesaleQty !== undefined ? Math.max(1, Math.round(Number(body.minWholesaleQty || 1))) : prevMeta.minWholesaleQty,
  });

  await env.DB.prepare(
    `UPDATE store_products
     SET sku = ?, barcode = ?, name = ?, category = ?, description = ?, price_inr = ?,
         compare_at_price_inr = ?, stock_qty = ?, low_stock_threshold = ?, images_json = ?,
         variants_json = ?, is_active = ?, updated_at = datetime('now')
     WHERE id = ? AND website_id = ?`
  )
    .bind(
      nextSku, nextBarcode, nextName, nextCategory, nextDescription, nextPrice,
      nextCompareAt, nextStock, nextLowStock, nextImagesJson, nextVariantsJson,
      nextActive, productId, existing.website_id
    )
    .run();

  const updated = await env.DB.prepare('SELECT * FROM store_products WHERE id = ? LIMIT 1')
    .bind(productId)
    .first<Record<string, any>>();

  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: access.effectiveRole,
    action: 'product_updated',
    targetType: 'product',
    targetId: String(productId),
    details: { websiteId: existing.website_id, name: nextName, price: nextPrice, stock: nextStock },
  });

  return jsonResponse({
    product: updated ? mapProductRowToUi(updated, Number(access.row.rowid || 0)) : null,
  });
}

// DELETE /api/customer/products/:id — Soft or hard delete
export async function onRequestDelete(context: PagesContext<{ id: string }>): Promise<Response> {
  const { request, env, params } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `customer_api_products_delete:${getClientIp(request)}`, 20, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Product deletion rate limit exceeded. Please slow down.');

  const productId = Number(params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return errorJson('Invalid product ID.', 400);
  }

  let existing: { id: number; website_id: string; name: string } | null = null;
  try {
    existing = await env.DB.prepare('SELECT id, website_id, name FROM store_products WHERE id = ? LIMIT 1')
      .bind(productId)
      .first<{ id: number; website_id: string; name: string }>();
  } catch (err) {
    if (isMissingTableError(err)) {
      return errorJson('Product storage requires D1 migration.', 503, { code: 'MIGRATION_REQUIRED' });
    }
    return errorJson('Unable to load product.', 500);
  }

  if (!existing) return errorJson('Product not found.', 404);

  const access = await requireTenantOwnerAccess(env, auth.user, existing.website_id, [
    'business_owner',
    'business_manager',
  ]);
  if (!access.ok) return access.response;

  const url = new URL(request.url);
  const soft = url.searchParams.get('soft') === 'true';

  if (soft) {
    await env.DB.prepare(
      `UPDATE store_products SET is_active = 0, updated_at = datetime('now') WHERE id = ? AND website_id = ?`
    ).bind(productId, existing.website_id).run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: access.effectiveRole,
      action: 'product_disabled',
      targetType: 'product',
      targetId: String(productId),
      details: { websiteId: existing.website_id, name: existing.name, soft: true },
    });

    return jsonResponse({ deleted: true, soft: true, id: productId });
  }

  await env.DB.prepare('DELETE FROM store_products WHERE id = ? AND website_id = ?')
    .bind(productId, existing.website_id).run();

  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: access.effectiveRole,
    action: 'product_deleted',
    targetType: 'product',
    targetId: String(productId),
    details: { websiteId: existing.website_id, name: existing.name },
  });

  return jsonResponse({ deleted: true, id: productId });
}
