// ============================================================================
// src/components/customer/ProductManager.tsx
// Product catalogue management for a customer website.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Edit,
  Image,
  Tag,
  Package,
  AlertCircle,
  CheckCircle,
  Clock,
  Barcode,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface Product {
  id: number;
  name: string;
  category: string;
  subcategory: string;
  description: string;
  price: number;
  compareAtPrice: number;
  stock: number;
  lowStockThreshold: number;
  imageUrl: string;
  images: string[];
  videoUrl: string;
  variantsJson: string;
  specs: string;
  sku: string;
  barcode: string;
  featured: boolean;
  bestseller: boolean;
  rating: string;
  reviewCount: number;
  active: boolean;
}

interface ProductManagerProps {
  lang?: string;
  websiteId?: string;
}

export function ProductManager({ lang = 'en', websiteId }: ProductManagerProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openModal, setOpenModal] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const loadProducts = useCallback(async () => {
    if (!websiteId) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; products: Product[]; migrationRequired?: boolean }>(
        `/api/customer/products?websiteId=${encodeURIComponent(websiteId)}`
      );
      if (res.ok) {
        setProducts(res.products || []);
      } else {
        setError('Failed to load products.');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load products.');
    } finally {
      setLoading(false);
    }
  }, [websiteId]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleSave = async (formData: Record<string, string>) => {
    setSaving(true);
    try {
      const payload: any = {
        websiteId,
        name: formData.name,
        category: formData.category,
        description: formData.description,
        price: Number(formData.price) || 0,
        compareAtPrice: Number(formData.compareAtPrice) > 0 ? Number(formData.compareAtPrice) : 0,
        stock: Number(formData.stock) || 0,
        sku: formData.sku,
        barcode: formData.barcode,
        imageUrl: formData.imageUrl,
        featured: formData.featured === 'true',
        bestseller: formData.bestseller === 'true',
        active: formData.active !== 'false',
      };

      if (editing) {
        await apiFetch(`/api/customer/products/${editing.id}`, {
          method: 'PATCH',
          body: payload,
        });
      } else {
        await apiFetch('/api/customer/products', {
          method: 'POST',
          body: payload,
        });
      }
      setEditing(null);
      setOpenModal(false);
      await loadProducts();
    } catch (err: any) {
      setError(err.message || 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;
    try {
      await apiFetch(`/api/customer/products/${id}?soft=true`, { method: 'DELETE' });
      await loadProducts();
    } catch (err: any) {
      setError(err.message || 'Failed to delete product.');
    }
  };

  const formatPrice = (p: number) => `₹${p.toLocaleString('en-IN')}`;
  const categories = Array.from(new Set(products.map((p) => p.category || 'General').filter(Boolean)));
  const filteredProducts = products.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    const matchesCategory = categoryFilter === 'all' || (p.category || 'General') === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-[#8E8EA2] text-sm">Loading products...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#E8E8ED]">Product Catalogue</h2>
          <p className="text-[#8E8EA2] text-sm">
            Manage products for your online store. Changes appear live on your storefront.
          </p>
        </div>
        <button
          onClick={() => { setEditing(null); setOpenModal(true); }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] transition-colors"
        >
          <Plus className="w-4 h-4" /> Add Product
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search products by name, SKU, or category..."
          className="flex-1 rounded-lg border border-[#252534] bg-[#0E0E15] px-3 py-2 text-xs text-white placeholder-[#6B6B80] outline-none focus:border-[#D4AF37]"
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-[#252534] bg-[#0E0E15] px-3 py-2 text-xs text-white outline-none focus:border-[#D4AF37]"
        >
          <option value="all">All Categories ({products.length})</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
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
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium">Image</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium">Name</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium">Category</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-right">Price</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-center">Stock</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-center">Status</th>
                <th className="px-4 py-3 text-xs text-[#6B6B80] uppercase font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A1A24]">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#6B6B80] text-sm">
                    {products.length === 0
                      ? 'No products yet. Add your first product to start selling.'
                      : 'No products match your search or category filter.'}
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-[#08080A]/30 transition-colors">
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded bg-[#08080A] border border-[#1A1A24] overflow-hidden">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              width={40}
                              height={40}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Image className="w-5 h-5 text-[#6B6B80]" />
                          )}
                        </div>
                        <div className="text-sm font-medium text-[#E8E8ED]">{p.name}</div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-sm text-[#E8E8ED]">{p.category}</div>
                      {p.subcategory && (
                        <div className="text-xs text-[#8E8EA2]">{p.subcategory}</div>
                      )}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="text-sm font-medium text-[#E8E8ED]">{formatPrice(p.price)}</div>
                      {p.compareAtPrice && p.compareAtPrice > p.price && (
                        <div className="text-xs text-[#6B6B80] line-through">{formatPrice(p.compareAtPrice)}</div>
                      )}
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${
                        p.stock <= p.lowStockThreshold && p.stock > 0
                          ? 'bg-[#F59E0B]/10 text-[#F59E0B] border border-[#F59E0B]/20'
                          : p.stock === 0
                          ? 'bg-[#EF4444]/10 text-[#EF4444] border border-[#EF4444]/20'
                          : 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20'
                      }`}>
                        {p.stock === 0 ? 'Out of Stock' : p.stock <= p.lowStockThreshold ? 'Low Stock' : p.stock}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${
                        p.active ? 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20'
                        : 'bg-[#6B6B80]/10 text-[#6B6B80] border border-[#6B6B80]/20'
                      }`}>
                        {p.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => { setEditing(p); setOpenModal(true); }}
                          className="p-2 rounded hover:bg-[#1A1A24] text-[#D4AF37] hover:text-[#ECC86A] transition-colors"
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(p.id)}
                          className="p-2 rounded hover:bg-[#1A1A24] text-[#EF4444] hover:text-[#FCA5A5] transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {openModal && (
        <ProductModal
          product={editing}
          onSave={handleSave}
          onClose={() => setOpenModal(false)}
          saving={saving}
        />
      )}
    </div>
  );
}

function ProductModal({
  product,
  onSave,
  onClose,
  saving,
}: {
  product: Product | null;
  onSave: (data: Record<string, string>) => void;
  onClose: () => void;
  saving: boolean;
}) {
  const [formData, setFormData] = useState({
    name: product?.name || '',
    category: product?.category || 'General',
    description: product?.description || '',
    price: String(product?.price || 0),
    compareAtPrice: String(product?.compareAtPrice || ''),
    stock: String(product?.stock || 0),
    sku: product?.sku || '',
    barcode: product?.barcode || '',
    imageUrl: product?.imageUrl || '',
    featured: product?.featured ? 'true' : 'false',
    bestseller: product?.bestseller ? 'true' : 'false',
    active: product ? (product.active ? 'true' : 'false') : 'true',
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl bg-[#0E0E15] rounded-xl border border-[#252534] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-[#E8E8ED]">{product ? 'Edit Product' : 'Add Product'}</h3>
          <button onClick={onClose} className="rounded p-2 hover:bg-[#1A1A24] text-[#8E8EA2] hover:text-[#E8E8ED]">
            <span className="sr-only">Close</span>
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
          </button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onSave(formData); }} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#6B6B80] uppercase mb-1">Product Name</label>
              <input
                className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-xs text-[#6B6B80] uppercase mb-1">Category</label>
              <input
                className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[#6B6B80] uppercase mb-1">Selling Price (₹)</label>
              <input
                className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                type="number"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-xs text-[#6B6B80] uppercase mb-1">MRP / Original Price (₹)</label>
              <input
                className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                type="number"
                value={formData.compareAtPrice}
                placeholder="Optional discount MRP"
                onChange={(e) => setFormData({ ...formData, compareAtPrice: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[#6B6B80] uppercase mb-1">Stock Qty</label>
              <input
                className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                type="number"
                value={formData.stock}
                onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#6B6B80] uppercase mb-1">Description</label>
            <textarea
              className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#6B6B80] uppercase mb-1">SKU</label>
              <input
                className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                value={formData.sku}
                onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[#6B6B80] uppercase mb-1">Barcode</label>
              <input
                className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                value={formData.barcode}
                onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[#6B6B80] uppercase mb-1">Image URL</label>
              <input
                className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                value={formData.imageUrl}
                onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <input
              id="featured"
              type="checkbox"
              checked={formData.featured === 'true'}
              onChange={(e) => setFormData({ ...formData, featured: e.target.checked ? 'true' : 'false' })}
              className="rounded bg-[#08080A] border-[#1A1A24] text-[#D4AF37] focus:ring-[#D4AF37]"
            />
            <label htmlFor="featured" className="text-sm text-[#8E8EA2]">Featured product</label>
          </div>
          <div className="flex items-center gap-3">
            <input
              id="bestseller"
              type="checkbox"
              checked={formData.bestseller === 'true'}
              onChange={(e) => setFormData({ ...formData, bestseller: e.target.checked ? 'true' : 'false' })}
              className="rounded bg-[#08080A] border-[#1A1A24] text-[#D4AF37] focus:ring-[#D4AF37]"
            />
            <label htmlFor="bestseller" className="text-sm text-[#8E8EA2]">Bestseller</label>
          </div>
          <div className="flex items-center gap-3">
            <input
              id="active"
              type="checkbox"
              checked={formData.active === 'true'}
              onChange={(e) => setFormData({ ...formData, active: e.target.checked ? 'true' : 'false' })}
              className="rounded bg-[#08080A] border-[#1A1A24] text-[#D4AF37] focus:ring-[#D4AF37]"
            />
            <label htmlFor="active" className="text-sm text-[#8E8EA2]">Active (visible on storefront)</label>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded bg-[#1A1A24] text-[#8E8EA2] hover:text-[#E8E8ED] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded bg-[#D4AF37] text-[#08080A] font-semibold disabled:opacity-50 hover:bg-[#ECC86A] transition-colors"
            >
              {saving ? 'Saving...' : product ? 'Update Product' : 'Create Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
