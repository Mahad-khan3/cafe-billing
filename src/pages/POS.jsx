import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, money, paymentLabel } from '../api';
import Modal from '../components/Modal';
import Receipt from '../components/Receipt';
import Icon from '../components/Icons';
import RecentBillsModal from '../components/RecentBillsModal';
import { usePrinter } from '../context/printerStore';

const PAYMENT_METHODS = [
  { key: 'cash', label: 'Cash' },
  { key: 'card', label: 'Card' },
  { key: 'other', label: 'Other' },
];

const PRESET_CATEGORIES = ['Coffee', 'Cold Drinks', 'Cakes', 'Pastries', 'Bakery Items', 'Desserts', 'Other Items'];

function newClientRequestId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function POS() {
  const { settings, printReceipt } = usePrinter();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [todayStats, setTodayStats] = useState({ todayTotal: 0, todayOrders: 0 });
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [manualBillsOpen, setManualBillsOpen] = useState(false);

  const [itemModal, setItemModal] = useState(null);
  const [modalError, setModalError] = useState('');
  const [placing, setPlacing] = useState(false);
  const placingRef = useRef(false);
  const clientRequestIdRef = useRef(newClientRequestId());

  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [receiptFormat, setReceiptFormat] = useState(settings.receiptFormat || '80mm');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [successNotice, setSuccessNotice] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/products'), api.get('/orders/stats/summary')])
      .then(([p, s]) => {
        if (!active) return;
        setProducts(p);
        setTodayStats(s || { todayTotal: 0, todayOrders: 0 });
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function refreshTodayStats() {
    try {
      const s = await api.get('/orders/stats/summary');
      setTodayStats(s || { todayTotal: 0, todayOrders: 0 });
    } catch {}
  }

  const billsOpen = manualBillsOpen || searchParams.get('bills') === '1';

  function openBillsModal() {
    setManualBillsOpen(true);
  }

  function closeBillsModal() {
    setManualBillsOpen(false);
    if (searchParams.get('bills') !== '1') return;
    const next = new URLSearchParams(searchParams);
    next.delete('bills');
    setSearchParams(next, { replace: true });
  }

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    const ordered = [...PRESET_CATEGORIES.filter((c) => set.has(c)), ...Array.from(set).filter((c) => !PRESET_CATEGORIES.includes(c))];
    return ['All', ...ordered];
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (p.available === false) return false;
      const matchCat = category === 'All' || p.category === category;
      const matchSearch = !q || p.name.toLowerCase().includes(q) || (p.flavors || '').toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, category, search]);

  const modalDetails = useMemo(() => {
    if (!itemModal) return null;
    const variants = Array.isArray(itemModal.product.variants) ? itemModal.product.variants : [];
    const variant = variants[itemModal.variantIdx] || null;
    const unitPrice = variant ? Number(variant.price) : Number(itemModal.product.price || 0);
    const qty = Math.max(1, Math.floor(Number(itemModal.qty) || 1));
    const itemTotal = unitPrice * qty;
    return { variants, variant, unitPrice, qty, itemTotal, totalPayable: itemTotal };
  }, [itemModal]);

  function openItemModal(product) {
    setNotice('');
    setSuccessNotice('');
    setError('');
    setModalError('');
    setPaymentMethod('cash');
    clientRequestIdRef.current = newClientRequestId();
    const flavors = (product.flavors || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setItemModal({
      product,
      variantIdx: 0,
      flavor: '',
      qty: 1,
      flavors,
    });
  }

  function resetSaleSelection() {
    setPaymentMethod('cash');
    setModalError('');
    clientRequestIdRef.current = newClientRequestId();
  }

  async function handleConfirmSale() {
    if (!itemModal || !modalDetails || placingRef.current || placing) return;

    placingRef.current = true;
    setPlacing(true);
    setModalError('');
    setError('');

    try {
      const body = {
        clientRequestId: clientRequestIdRef.current,
        items: [
          {
            product: itemModal.product._id,
            variant: modalDetails.variant ? modalDetails.variant.name : '',
            variantId: modalDetails.variant ? String(modalDetails.variant._id || '') : '',
            flavor: (itemModal.flavor || '').trim(),
            qty: modalDetails.qty,
          },
        ],
        discount: 0,
        applyTax: false,
        paymentMethod,
      };

      const created = await api.post('/orders', body);
      if (!created.createdAt) created.createdAt = new Date().toISOString();
      setConfirmedOrder(created);
      setReceiptFormat(settings.receiptFormat || '80mm');
      setItemModal(null);
      resetSaleSelection();
      setSuccessNotice(`Sale Successful — Order ID ${created.orderId} • ${money(created.total)} saved. Receipt is ready to print.`);
      if (created.duplicatePrevented) {
        setNotice('Duplicate submission prevented — showing your already confirmed sale.');
      }
      refreshTodayStats();
    } catch (err) {
      setModalError(err.message || 'Failed to confirm sale');
    } finally {
      placingRef.current = false;
      setPlacing(false);
    }
  }

  if (loading) return <div className="py-16 text-center text-stone-500">Loading POS...</div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Point of Sale (POS)</h1>
          <p className="text-xs text-stone-500 mt-0.5">Select product → variant → quantity → payment → confirm</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
            Today&apos;s Sales: {money(todayStats.todayTotal)}
            <span className="text-emerald-600 font-normal ml-1">({todayStats.todayOrders} sales)</span>
          </div>
          <button
            type="button"
            onClick={openBillsModal}
            className="px-3.5 py-2 rounded-lg bg-[#1f1915] text-amber-50 text-xs font-semibold hover:bg-[#34241d] flex items-center gap-1.5"
          >
            <Icon name="receipt" size={14} />
            Recent Bills
          </button>
          <Link
            to="/settings"
            className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Receipt Format: {settings.receiptFormat === 'a4' ? 'A4' : settings.receiptFormat} (Change in Settings)
          </Link>
        </div>
      </div>

      {successNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-lg text-sm flex items-center justify-between">
          <span>{successNotice}</span>
          <button onClick={() => setSuccessNotice('')} className="text-emerald-600 text-lg leading-none px-2">×</button>
        </div>
      )}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-500 text-lg leading-none px-2">×</button>
        </div>
      )}
      {notice && <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-2.5 rounded-lg text-sm">{notice}</div>}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        <aside className="md:col-span-12 lg:col-span-2 bg-white rounded-xl border border-stone-200 shadow-sm p-2 lg:sticky lg:top-20">
          <div className="px-2 py-2 text-xs font-semibold uppercase tracking-wider text-stone-400">Categories</div>
          <div className="flex md:flex-row lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {categories.map((c) => {
              const count = c === 'All' ? products.filter((p) => p.available !== false).length : products.filter((p) => p.available !== false && p.category === c).length;
              const active = category === c;
              return (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                    active ? 'bg-[#1f1410] text-amber-50 shadow-sm' : 'text-stone-700 hover:bg-amber-50'
                  }`}
                >
                  <span>{c}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${active ? 'bg-white/20 text-amber-50' : 'bg-stone-100 text-stone-500'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="md:col-span-12 lg:col-span-10 space-y-3 min-w-0">
          <div className="bg-white rounded-xl border border-stone-200 shadow-sm p-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search menu items or flavors..."
              className="w-full px-3.5 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-amber-500"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="bg-white rounded-xl border border-stone-200 p-12 text-center text-stone-400 text-sm">
              No available products found. Add products in the Menu section.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
              {filtered.map((p) => {
                const variants = Array.isArray(p.variants) ? p.variants : [];
                const hasVariants = variants.length > 0;
                return (
                  <button
                    key={p._id}
                    onClick={() => openItemModal(p)}
                    className="group bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden text-left hover:border-amber-500 hover:shadow-md transition-all flex flex-col"
                  >
                    <div className="h-28 bg-amber-50/70 flex items-center justify-center overflow-hidden relative">
                      {p.image ? (
                        <img src={p.image} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      ) : (
                        <span className="text-3xl font-bold text-amber-300">{p.name.charAt(0)}</span>
                      )}
                      {hasVariants && (
                        <span className="absolute top-2 left-2 bg-black/70 text-white text-[10px] px-1.5 py-0.5 rounded">
                          {variants.length} sizes
                        </span>
                      )}
                    </div>
                    <div className="p-3 flex-1 flex flex-col">
                      <div className="text-xs text-stone-400">{p.category}</div>
                      <div className="font-semibold text-sm text-stone-800 line-clamp-2 leading-snug mt-0.5">{p.name}</div>
                      {p.flavors ? (
                        <div className="text-[10px] text-amber-700 truncate mt-1" title={p.flavors}>
                          {p.flavors}
                        </div>
                      ) : null}
                      <div className="mt-auto pt-2 flex items-center justify-between">
                        <span className="font-bold text-stone-900 text-sm">{money(p.price)}</span>
                        <span className="text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded group-hover:bg-amber-600 group-hover:text-white transition-colors">
                          Select
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <Modal
        title={itemModal ? itemModal.product.name : 'Direct Billing'}
        open={!!itemModal}
        onClose={() => setItemModal(null)}
      >
        {itemModal && modalDetails && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-semibold">
                {itemModal.product.category || 'Menu Item'}
              </span>
              {itemModal.product.description && (
                <span className="text-stone-500">{itemModal.product.description}</span>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-2">Select Size / Variant</label>
              {modalDetails.variants.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {modalDetails.variants.map((v, idx) => (
                    <button
                      key={v._id || idx}
                      type="button"
                      onClick={() => setItemModal({ ...itemModal, variantIdx: idx })}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        itemModal.variantIdx === idx
                          ? 'border-amber-600 bg-amber-50 ring-1 ring-amber-600'
                          : 'border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      <div className="text-sm font-semibold text-stone-800">{v.name}</div>
                      <div className="text-xs text-amber-700 font-medium">{money(v.price)}</div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="px-3 py-2 rounded-lg bg-stone-100 text-sm text-stone-700 font-medium">
                  Standard — {money(itemModal.product.price)}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-2">Select Flavor (if applicable)</label>
              {itemModal.flavors.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setItemModal({ ...itemModal, flavor: '' })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                      itemModal.flavor === '' ? 'bg-[#1f1410] text-white border-[#1f1410]' : 'border-stone-200 text-stone-600'
                    }`}
                  >
                    Regular / None
                  </button>
                  {itemModal.flavors.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setItemModal({ ...itemModal, flavor: f })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                        itemModal.flavor === f ? 'bg-amber-600 text-white border-amber-600' : 'border-stone-200 text-stone-700 hover:bg-amber-50'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              ) : (
                <input
                  type="text"
                  value={itemModal.flavor}
                  onChange={(e) => setItemModal({ ...itemModal, flavor: e.target.value })}
                  placeholder="Optional flavor / note (e.g. Vanilla, Extra Chocolate)"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
                />
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-2">Quantity</label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setItemModal({ ...itemModal, qty: Math.max(1, modalDetails.qty - 1) })}
                  className="w-10 h-10 rounded-lg border border-stone-300 text-lg font-bold hover:bg-stone-100"
                >
                  −
                </button>
                <input
                  type="number"
                  min="1"
                  value={itemModal.qty}
                  onChange={(e) => setItemModal({ ...itemModal, qty: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-20 h-10 text-center border border-stone-300 rounded-lg font-semibold"
                />
                <button
                  type="button"
                  onClick={() => setItemModal({ ...itemModal, qty: modalDetails.qty + 1 })}
                  className="w-10 h-10 rounded-lg border border-stone-300 text-lg font-bold hover:bg-stone-100"
                >
                  +
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-stone-50 border border-stone-200 p-3.5 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-stone-600">Variant Selling Price</span>
                <span className="font-semibold text-stone-800">
                  {money(modalDetails.unitPrice)}
                  {modalDetails.variant ? (
                    <span className="text-xs text-stone-500 font-normal ml-1">({modalDetails.variant.name})</span>
                  ) : null}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-stone-600">Item Total ({modalDetails.qty} × {money(modalDetails.unitPrice)})</span>
                <span className="font-semibold text-stone-800">{money(modalDetails.itemTotal)}</span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-200">
                <span className="font-bold text-stone-900">Total Payable Amount</span>
                <span className="text-xl font-bold text-stone-900">{money(modalDetails.totalPayable)}</span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-2">Payment Method</label>
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm.key}
                    type="button"
                    onClick={() => setPaymentMethod(pm.key)}
                    className={`py-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                      paymentMethod === pm.key
                        ? 'bg-[#1f1410] text-amber-50 border-[#1f1410]'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
            </div>

            {modalError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">{modalError}</div>
            )}

            <button
              type="button"
              onClick={handleConfirmSale}
              disabled={placing}
              className="w-full py-3.5 rounded-xl bg-amber-600 text-white font-bold text-sm hover:bg-amber-700 disabled:opacity-50 transition-colors"
            >
              {placing ? 'Processing Sale...' : 'Confirm Sale / Generate Bill'}
            </button>
          </div>
        )}
      </Modal>

      <Modal
        title="Sale Successful"
        open={!!confirmedOrder}
        onClose={() => setConfirmedOrder(null)}
        wide
      >
        {confirmedOrder && (
          <div className="space-y-5">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-emerald-700 text-xs font-semibold uppercase tracking-wide">Sale Successful • {paymentLabel(confirmedOrder.paymentMethod)}</div>
                <div className="text-xl font-bold text-emerald-900 mt-0.5">Order ID: {confirmedOrder.orderId}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-emerald-700">Amount Paid</div>
                <div className="text-xl font-bold text-emerald-900">{money(confirmedOrder.total)}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-2">Paper Format</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { v: '58mm', l: '58mm' },
                      { v: '80mm', l: '80mm' },
                      { v: 'a4', l: 'A4' },
                    ].map((f) => (
                      <button
                        key={f.v}
                        onClick={() => setReceiptFormat(f.v)}
                        className={`py-2 rounded-lg text-xs font-semibold border ${
                          receiptFormat === f.v
                            ? 'bg-[#1f1410] text-white border-[#1f1410]'
                            : 'bg-white text-stone-700 border-stone-200'
                        }`}
                      >
                        {f.l}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-stone-50 rounded-xl p-4 space-y-2 text-sm">
                  <div className="flex justify-between text-stone-600">
                    <span>Customer</span>
                    <span className="font-medium text-stone-800">{confirmedOrder.customerName}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>Subtotal</span>
                    <span>{money(confirmedOrder.subtotal)}</span>
                  </div>
                  {Number(confirmedOrder.discount) > 0 && (
                    <div className="flex justify-between text-stone-600">
                      <span>Discount</span>
                      <span>{money(confirmedOrder.discount)}</span>
                    </div>
                  )}
                  {Number(confirmedOrder.tax) > 0 && (
                    <div className="flex justify-between text-stone-600">
                      <span>Tax</span>
                      <span>{money(confirmedOrder.tax)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-stone-900 pt-2 border-t border-stone-200">
                    <span>Total Payable</span>
                    <span>{money(confirmedOrder.total)}</span>
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  <button
                    onClick={() => printReceipt(confirmedOrder, receiptFormat)}
                    className="w-full py-3 rounded-xl bg-amber-600 text-white font-bold text-sm hover:bg-amber-700"
                  >
                    Print Receipt
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => printReceipt(confirmedOrder, receiptFormat)}
                      className="py-2.5 rounded-xl border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-50"
                    >
                      Reprint Receipt
                    </button>
                    <button
                      onClick={() => setConfirmedOrder(null)}
                      className="py-2.5 rounded-xl bg-stone-900 text-white font-semibold text-xs hover:bg-stone-800"
                    >
                      New Sale
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-center bg-stone-100 rounded-xl p-4 overflow-auto max-h-[65vh]">
                <Receipt order={confirmedOrder} settings={settings} format={receiptFormat} />
              </div>
            </div>
          </div>
        )}
      </Modal>

      <RecentBillsModal open={billsOpen} onClose={closeBillsModal} />
    </div>
  );
}
