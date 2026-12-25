// ============================================================================
// src/components/TemplateDemoPage.tsx — Per-Template Interactive Demo
// Renders a working, template-specific storefront demo for any of the 36
// marketplace templates. Cart, checkout and all data are client-side only.
// No real payments, no D1 writes, no remote data. Explicitly labeled demo.
// ============================================================================

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Eye,
  Layout,
  MapPin,
  Monitor,
  Phone,
  Plus,
  QrCode,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { formatMoneyFromInr } from '../data/content';
import {
  computeConfiguredPriceTotals,
  formatConfiguredGstLabel,
  useAuthoritativeGst,
} from '../lib/platformGstClient';
import { getTemplateVisual, TEMPLATE_VISUAL_DISCLOSURE, type TemplateVisual } from '../lib/templateVisuals';
import { TEMPLATES_DATA, type BusinessTemplate } from '../lib/templatesData';

interface TemplateDemoPageProps {
  slug: string | null;
  onBack: () => void;
  onReturnToSales: (templateId: string) => void;
  onUseTemplate: (templateId: string) => void;
  onNotify?: (msg: string) => void;
}

interface DemoProduct {
  id: number;
  name: string;
  category: string;
  price: number;
  originalPrice: number;
  rating: number;
  reviewCount: number;
  image: string;
  description: string;
}

interface CartItem {
  product: DemoProduct;
  quantity: number;
}

function findTemplateByDemoSlug(slug: string | null): BusinessTemplate | null {
  if (!slug) return null;
  const found = TEMPLATES_DATA.find((t) => t.demo_slug === slug);
  return found || null;
}

function buildDemoProducts(visual: TemplateVisual): DemoProduct[] {
  return visual.sampleItems.map((item, index) => ({
    id: 1000 + index,
    name: item.name,
    category: item.category,
    price: parsePrice(item.price),
    originalPrice: parsePrice(item.price) * 1.2,
    rating: 4.5 + (index * 0.1),
    reviewCount: 50 + index * 10,
    image: visual.gallery[index % visual.gallery.length],
    description: `${item.description} ${TEMPLATE_VISUAL_DISCLOSURE}`,
  }));
}

function parsePrice(priceStr: string): number {
  const match = priceStr.match(/[\d,]+/);
  if (!match) return 0;
  return Number(match[0].replace(/,/g, ''));
}

function formatPriceINR(amount: number): string {
  return formatMoneyFromInr(amount, 'INR', null) || `₹${amount.toLocaleString('en-IN')}`;
}

const PAYMENT_METHODS: readonly ['upi', 'card', 'cod'] = ['upi', 'card', 'cod'];

export const TemplateDemoPage: React.FC<TemplateDemoPageProps> = ({
  slug,
  onBack,
  onReturnToSales,
  onUseTemplate,
  onNotify,
}) => {
  const template = findTemplateByDemoSlug(slug);
  const visual = template ? getTemplateVisual(template.id) : getTemplateVisual('custom-business');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutMethod, setCheckoutMethod] = useState<'upi' | 'card' | 'cod'>('upi');
  const [simulating, setSimulating] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<{ orderId: string; amount: number; method: string } | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const cartTriggerRef = useRef<HTMLButtonElement | null>(null);
  const cartCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const checkoutCloseBtnRef = useRef<HTMLButtonElement | null>(null);

  const closeCart = useCallback((restoreFocus = true) => {
    setCartOpen(false);
    if (restoreFocus && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        cartTriggerRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!cartOpen) return;
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        cartCloseBtnRef.current?.focus();
      });
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeCart(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cartOpen, closeCart]);

  useEffect(() => {
    if (!checkoutOpen) return;
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        checkoutCloseBtnRef.current?.focus();
      });
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setCheckoutOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [checkoutOpen]);

  const products = buildDemoProducts(visual);
  const categories = ['all', ...new Set(products.map((p) => p.category))];
  const filteredProducts = activeCategory === 'all' ? products : products.filter((p) => p.category === activeCategory);

  const gst = useAuthoritativeGst();
  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const { gstAmountInr: gstAmount, finalPayableInr: totalAmount } =
    computeConfiguredPriceTotals(subtotal, gst.effectiveGstPercent);

  const addToCart = useCallback((product: DemoProduct) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      onNotify?.(`Added "${product.name}" to cart`);
      return [...prev, { product, quantity: 1 }];
    });
  }, [onNotify]);

  const updateQuantity = useCallback((productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId) {
            const next = item.quantity + delta;
            return next > 0 ? { ...item, quantity: next } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  }, []);

  const removeFromCart = useCallback((productId: number) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  }, []);

  const handleSimulateCheckout = useCallback(() => {
    setSimulating(true);
    setTimeout(() => {
      const order = {
        orderId: `DEMO-${Date.now().toString(36).toUpperCase().slice(-6)}`,
        amount: totalAmount,
        method: checkoutMethod.toUpperCase(),
      };
      setPlacedOrder(order);
      setCart([]);
      setSimulating(false);
      setCheckoutOpen(false);
      onNotify?.(`Simulated demo order ${order.orderId} placed. No real charge was made.`);
    }, 1000);
  }, [checkoutMethod, totalAmount, onNotify]);

  const isMobileView = viewport === 'mobile';

  return (
    <div
      className="min-h-screen text-[#E8E8ED] flex flex-col"
    >
      <style>{`
        .demo-gradient { background: linear-gradient(135deg, var(--demo-from), var(--demo-to)); }
        .demo-accent-text { color: var(--demo-accent); }
        .demo-border { border-color: var(--demo-accent); }
      `}</style>

      {/* Not Found / No Demo */}
      {!template && (
        <div className="flex-1 flex flex-col items-center justify-center py-20 px-6 text-center">
          <div className="rounded-2xl border border-[#242433] bg-[#0A0A0F] p-10 max-w-md">
            <X className="w-12 h-12 text-[#EF4444] mb-4" />
            <h2 className="text-xl font-bold text-white mb-2">Demo Not Available</h2>
            <p className="text-[#B8B8C8] text-sm mb-6">
              No interactive demo is configured for the requested template slug. Browse the template marketplace to see available demos.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 bg-[#D4AF37] text-[#08080A] font-bold"
            >
              <ArrowRight className="w-4 h-4" />
              Back to Marketplace
            </button>
          </div>
        </div>
      )}

      {template && (
        <>
          {/* Top Bar */}
          <div className="border-b border-[#181822] bg-[#0B0B10]/80 backdrop-blur sticky top-0 z-40">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-[#D4AF37]" />
                  <span className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">Vijay Visuals · Template Demo</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-[#9E9EB6]">
                  <span>Demo Only · No Real Orders</span>
                  <span className="px-2 py-0.5 rounded border border-[#242433] bg-[#0A0A0F]">Client-Side Preview</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1">
            {/* Header / Navigation */}
            <header className="border-b border-[#242433] bg-[#0A0A0F]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between py-6">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg border border-white/20 bg-black/50 flex items-center justify-center overflow-hidden">
                      <img src={visual.logo} alt={visual.businessName} width="40" height="40" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    </div>
                    <div>
                      <h1 className="font-bold text-white text-lg tracking-tight">{visual.businessName}</h1>
                      <p className="text-[11px] text-[#B8B8C8]">{visual.headline}</p>
                    </div>
                  </div>
                  <div className="hidden md:flex items-center gap-6 text-xs font-medium text-[#B8B8C8]">
                    <button type="button" className="hover:text-white transition-colors">Home</button>
                    <button type="button" className="hover:text-white transition-colors">Catalog</button>
                    <button type="button" className="hover:text-white transition-colors">About</button>
                    <button type="button" className="hover:text-white transition-colors">Contact</button>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setViewport('desktop')}
                      className={`p-2 rounded hover:bg-[#1A1A26] transition-colors ${viewport === 'desktop' ? 'bg-[#2A2A3E] text-[#D4AF37]' : 'text-[#8E8EA2]'}`} title="Desktop view"
                    >
                      <Monitor className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewport('mobile')}
                      className={`p-2 rounded hover:bg-[#1A1A26] transition-colors ${viewport === 'mobile' ? 'bg-[#2A2A3E] text-[#D4AF37]' : 'text-[#8E8EA2]'}`} title="Mobile view"
                    >
                      <Smartphone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onBack}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#2B2B3C] bg-[#101018] text-xs font-semibold text-[#C5C5D6] hover:text-white"
                    >
                      <ArrowRight className="w-3 h-3" /> Back
                    </button>
                    {template && (
                      <button
                        type="button"
                        onClick={() => onReturnToSales(template.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#D4AF37]/40 bg-[#08080A]/60 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#08080A]"
                      >
                        <Layout className="w-3 h-3" /> Sales Page
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </header>

            <main className="flex-1">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Hero Section */}
                <section className="rounded-2xl demo-gradient p-8 sm:p-12 mb-10 relative overflow-hidden">
                  <div className="absolute inset-0 bg-black/30" />
                  <div className="relative z-10">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/20 bg-white/10 text-[10px] font-bold uppercase tracking-wider text-white mb-4">
                      {template.badge}
                    </div>
                    <h2 className="font-bold text-white text-3xl sm:text-4xl mb-4 leading-tight">{template.name}</h2>
                    <p className="text-white/90 text-lg sm:text-xl max-w-2xl mb-6">
                      {template.description}
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <button
                        ref={cartTriggerRef}
                        type="button"
                        onClick={() => setCartOpen(true)}
                        aria-haspopup="dialog"
                        aria-expanded={cartOpen}
                        className="flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-[#08080A] font-bold text-sm hover:bg-[#F0F0F8] transition-colors"
                      >
                        <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                        View Cart ({cart.reduce((s, i) => s + i.quantity, 0)})
                      </button>
                      <button
                        type="button"
                        onClick={() => onUseTemplate(template.id)}
                        className="flex items-center gap-2 px-5 py-3 rounded-xl border border-white text-white text-sm hover:bg-white/10 transition-colors"
                      >
                        <Layout className="w-4 h-4" />
                        Use in Builder
                      </button>
                    </div>
                    <p className="mt-4 text-[10px] text-white/50">
                      {TEMPLATE_VISUAL_DISCLOSURE}
                    </p>
                  </div>
                </section>

                {/* Category Filters */}
                <div className="flex flex-wrap gap-2 mb-6">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                        activeCategory === cat
                          ? 'bg-[#D4AF37] text-[#08080A]'
                          : 'border border-[#242433] bg-[#0A0A0F] text-[#B8B8C8] hover:text-white hover:border-[#D4AF37]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Product Grid */}
                <section>
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-bold text-white">Sample Catalogue</h3>
                    <span className="text-xs text-[#8E8EA2]">{filteredProducts.length} items</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {filteredProducts.map((product) => (
                      <div
                        key={product.id}
                        className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-4 hover:border-[#D4AF37]/50 transition-colors group"
                      >
                        <div className="aspect-[4/3] rounded-lg overflow-hidden mb-3 bg-[#08080A]">
                          <img
                            src={product.image}
                            alt={product.name}
                            width="300"
                            height="200"
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        </div>
                        <div className="flex items-baseline gap-1 mb-1">
                          <span className="font-bold text-white">{product.name}</span>
                          <span className="text-[10px] text-[#8E8EA2] uppercase tracking-wider">{product.category}</span>
                        </div>
                        <p className="text-[11px] text-[#B8B8C8] mb-3 line-clamp-2">{product.description}</p>
                        <div className="flex items-center justify-between">
                          <div className="flex items-baseline gap-1">
                            <span className="text-lg font-bold demo-accent-text">{formatPriceINR(product.price)}</span>
                            <span className="text-xs text-[#6B7280] line-through">{formatPriceINR(product.originalPrice)}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => addToCart(product)}
                            className="p-2 rounded hover:bg-[#1A1A26] transition-colors"
                            aria-label={`Add ${product.name} to cart`}
                            title="Add to cart"
                          >
                            <Plus className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Demo Disclosure */}
                <section className="mt-12 rounded-xl border border-[#242433] bg-[#0A0A0F]/50 p-6">
                  <h4 className="text-sm font-bold text-white mb-3">About This Demo</h4>
                  <ul className="text-xs text-[#B8B8C8] space-y-2 list-disc pl-4">
                    <li>All products, prices, reviews and cart data are illustrative demo content only.</li>
                    <li>No real payments are processed. Checkout is simulated with zero charges.</li>
                    <li>Nothing is written to any database. Cart resets on refresh.</li>
                    <li>Replace all content with your own before publishing a real business site.</li>
                  </ul>
                </section>
              </div>
            </main>
          </div>

          {/* Cart Drawer */}
          {cartOpen && (
            <div className="fixed inset-0 z-50 flex items-end">
              <div
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                aria-hidden="true"
                onClick={() => closeCart(true)}
              />
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="demo-cart-title"
                tabIndex={-1}
                className={`fixed right-0 top-0 h-full w-full sm:w-[420px] bg-[#0A0A0F] border-l border-[#242433] shadow-2xl transform transition-transform duration-300 ${
                  cartOpen ? 'translate-x-0' : 'translate-x-full'
                } flex flex-col`}
              >
                <div className="p-6 border-b border-[#242433]">
                  <div className="flex items-center justify-between mb-4">
                    <h3 id="demo-cart-title" className="text-lg font-bold text-white">Shopping Cart</h3>
                    <button
                      ref={cartCloseBtnRef}
                      type="button"
                      onClick={() => closeCart(true)}
                      aria-label="Close shopping cart"
                      className="text-[#8E8EA2] hover:text-white p-1 rounded focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                    >
                      <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="text-xs text-[#8E8EA2]">Demo cart — no real checkout.</p>
                </div>

                <div className="flex-1 overflow-y-auto p-6">
                  {cart.length === 0 ? (
                    <div className="text-center py-10">
                      <ShoppingCart className="w-12 h-12 text-[#4B5563] mx-auto mb-4" aria-hidden="true" />
                      <p className="text-[#B8B8C8] text-sm">Your cart is empty.</p>
                      <button
                        type="button"
                        onClick={() => closeCart(true)}
                        className="mt-4 px-4 py-2 rounded border border-[#D4AF37] text-[#D4AF37] text-xs font-bold hover:bg-[#D4AF37] hover:text-[#08080A]"
                      >
                        Continue Shopping
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-4">
                        {cart.map((item) => (
                          <div key={item.product.id} className="flex gap-4">
                            <div className="w-16 h-16 rounded overflow-hidden bg-[#08080A] flex-shrink-0">
                              <img src={item.product.image} alt={item.product.name} width="80" height="80" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between">
                                <h4 className="font-semibold text-white text-sm">{item.product.name}</h4>
                                <span className="text-[#D4AF37] font-bold text-sm">{formatPriceINR(item.product.price * item.quantity)}</span>
                              </div>
                              <p className="text-[11px] text-[#8E8EA2] mt-1">{item.product.category}</p>
                              <div className="flex items-center gap-3 mt-2">
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(item.product.id, -1)}
                                  className="p-1.5 rounded border border-[#242433] bg-[#08080A] text-[#C5C5D6] hover:text-white"
                                  aria-label={`Decrease quantity for ${item.product.name}`}
                                  title="Decrease"
                                >
                                  <span className="w-3 h-3 flex items-center justify-center" aria-hidden="true">−</span>
                                </button>
                                <span className="text-xs font-mono text-white" aria-label={`Quantity ${item.quantity}`}>{item.quantity}</span>
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(item.product.id, 1)}
                                  className="p-1.5 rounded border border-[#242433] bg-[#08080A] text-[#C5C5D6] hover:text-white"
                                  aria-label={`Increase quantity for ${item.product.name}`}
                                  title="Increase"
                                >
                                  <Plus className="w-3 h-3" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeFromCart(item.product.id)}
                                  className="text-[#EF4444] hover:text-[#EF4444]/80"
                                  aria-label={`Remove ${item.product.name} from cart`}
                                  title="Remove"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="mt-6 pt-6 border-t border-[#242433]">
                        <div className="space-y-3 mb-6">
                          <div className="flex justify-between text-sm">
                            <span className="text-[#B8B8C8]">Subtotal</span>
                            <span className="text-white font-semibold">{formatPriceINR(subtotal)}</span>
                          </div>
                          <div className="flex justify-between text-sm">
                            <span className="text-[#B8B8C8]">
                              {formatConfiguredGstLabel(gst.effectiveGstPercent, gst.loading)}
                            </span>
                            <span className="text-white font-semibold">
                              {gst.effectiveGstPercent > 0 ? `+${formatPriceINR(gstAmount)}` : formatPriceINR(0)}
                            </span>
                          </div>
                          <div className="flex justify-between text-sm font-bold border-t border-[#242433] pt-2">
                            <span className="text-white">Total</span>
                            <span className="demo-accent-text">{formatPriceINR(totalAmount)}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={cart.length === 0}
                          onClick={() => { closeCart(false); setCheckoutOpen(true); }}
                          className={`w-full py-3 rounded-xl font-bold text-sm uppercase tracking-wide transition-colors ${
                            cart.length === 0
                              ? 'bg-[#1A1A26] text-[#6B7280] border border-[#242433]'
                              : 'bg-[#D4AF37] text-[#08080A] hover:bg-[#F0F0F8]'
                          }`}
                        >
                          Proceed to Simulated Checkout
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Simulated Checkout Modal */}
          {checkoutOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center">
              <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" aria-hidden="true" onClick={() => setCheckoutOpen(false)} />
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="demo-checkout-title"
                className="relative w-full max-w-md p-4 bg-[#0A0A0F] border border-[#242433] rounded-2xl shadow-2xl"
              >
                <div className="flex items-center justify-between mb-6">
                  <h3 id="demo-checkout-title" className="text-lg font-bold text-white">Simulated Checkout</h3>
                  <button
                    ref={checkoutCloseBtnRef}
                    type="button"
                    onClick={() => setCheckoutOpen(false)}
                    aria-label="Close simulated checkout"
                    className="text-[#8E8EA2] hover:text-white p-1 rounded"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>

                {simulating ? (
                  <div className="flex flex-col items-center justify-center py-10">
                    <div className="w-12 h-12 border-4 border-[#D4AF37] border-t-transparent rounded-full animate-spin mb-4" />
                    <p className="text-[#B8B8C8] text-sm">Processing simulated payment...</p>
                  </div>
                ) : placedOrder ? (
                  <div className="text-center py-6">
                    <CheckCircle2 className="w-12 h-12 text-[#10B981] mx-auto mb-4" />
                    <h3 className="text-lg font-bold text-white mb-2">Demo Order Placed</h3>
                    <p className="text-[#B8B8C8] text-sm mb-6">
                      Order ID: <span className="text-white font-mono">{placedOrder.orderId}</span><br />
                      Method: {placedOrder.method}<br />
                      Amount: <span className="demo-accent-text font-bold">{formatPriceINR(placedOrder.amount)}</span>
                    </p>
                    <p className="text-[11px] text-[#8E8EA2] mb-6">
                      This is a simulation. No real payment was processed and no order was recorded.
                    </p>
                    <button
                      type="button"
          onClick={() => setCheckoutOpen(false)}
          className="px-6 py-2 rounded border border-[#D4AF37] text-[#D4AF37] text-xs font-bold hover:bg-[#D4AF37] hover:text-[#08080A]"
        >
          Close
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-4 mb-6">
                      <div>
                        <label className="block text-xs font-medium text-[#B8B8C8] mb-1">Payment Method</label>
                        <div className="flex gap-2">
                          {PAYMENT_METHODS.map((method: 'upi' | 'card' | 'cod') => (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setCheckoutMethod(method)}
                              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                                checkoutMethod === method
                                  ? 'bg-[#D4AF37] text-[#08080A]'
                                  : 'border border-[#242433] bg-[#08080A] text-[#B8B8C8]'
                              }`}
                            >
                              {method.toUpperCase()}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="bg-[#08080A] border border-[#242433] rounded-xl p-4">
                        <div className="flex justify-between text-sm mb-2">
                          <span className="text-[#B8B8C8]">Subtotal</span>
                          <span className="text-white">{formatPriceINR(subtotal)}</span>
                        </div>
                        <div className="flex justify-between text-sm mb-2">
                          <span className="text-[#B8B8C8]">
                            {formatConfiguredGstLabel(gst.effectiveGstPercent, gst.loading)}
                          </span>
                          <span className="text-white">
                            {gst.effectiveGstPercent > 0 ? `+${formatPriceINR(gstAmount)}` : formatPriceINR(0)}
                          </span>
                        </div>
                        {gst.error && (
                          <p className="text-[10px] text-amber-300 mb-2">{gst.error}</p>
                        )}
                        <div className="flex justify-between text-sm font-bold border-t border-[#242433] pt-2">
                          <span className="text-white">Total</span>
                          <span className="demo-accent-text">{formatPriceINR(totalAmount)}</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-[#8E8EA2] mt-3">
                        Zero real charges. Simulated demo checkout only.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSimulateCheckout}
                      className="w-full py-3 rounded-xl bg-[#D4AF37] text-[#08080A] font-bold text-sm uppercase tracking-wide hover:bg-[#F0F0F8] transition-colors"
                    >
                      Place Simulated Order
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
