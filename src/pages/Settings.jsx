import { useEffect, useMemo, useState } from 'react';
import { api, DATE_FORMAT_OPTIONS, formatCurrency } from '../api';
import { usePrinter } from '../context/printerStore';
import Receipt from '../components/Receipt';
import Icon from '../components/Icons';
import { compressImageFile } from '../utils/imageUpload';

const FORMAT_OPTIONS = [
  { value: '58mm', label: '58mm Thermal', desc: 'Compact narrow receipt roll' },
  { value: '80mm', label: '80mm Thermal', desc: 'Standard POS thermal roll' },
  { value: 'a4', label: 'A4', desc: 'Full-page invoice layout' },
];

const CURRENCY_PRESETS = [
  { currency: 'PKR', currencySymbol: 'Rs.' },
  { currency: 'USD', currencySymbol: '$' },
  { currency: 'EUR', currencySymbol: '€' },
  { currency: 'GBP', currencySymbol: '£' },
  { currency: 'AED', currencySymbol: 'AED' },
  { currency: 'SAR', currencySymbol: 'SAR' },
];

function settingsToForm(s) {
  return {
    cafeName: s.cafeName || '',
    cafeLogo: s.cafeLogo || '',
    businessType: s.businessType || 'Cafe & Bakery',
    businessInfo: s.businessInfo || '',
    phone: s.phone || '',
    address: s.address || '',
    email: s.email || '',
    receiptFormat: String(s.receiptFormat || '80mm').toLowerCase(),
    currency: s.currency || 'PKR',
    currencySymbol: s.currencySymbol || 'Rs.',
    dateFormat: s.dateFormat || 'DD/MM/YYYY',
    timeFormat: s.timeFormat || '12h',
    showLogo: s.showLogo !== false,
    showPhone: s.showPhone !== false,
    showAddress: s.showAddress !== false,
    allowDiscount: s.allowDiscount !== false,
    taxRate: Number(s.taxRate ?? 0),
    receiptFooter: s.receiptFooter !== undefined ? s.receiptFooter : 'Thank you for your visit!',
  };
}

export default function Settings() {
  const { settings, refreshSettings, printReceipt } = usePrinter();
  const [form, setForm] = useState(() => settingsToForm(settings));
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [previewMode, setPreviewMode] = useState('paid');

  useEffect(() => {
    api
      .get('/settings')
      .then((s) => {
        const f = settingsToForm(s);
        setForm(f);
        setSavedSnapshot(JSON.stringify(f));
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const dirty = useMemo(() => savedSnapshot !== '' && JSON.stringify(form) !== savedSnapshot, [form, savedSnapshot]);

  const previewSettings = useMemo(
    () => ({
      ...form,
      taxRate: Number(form.taxRate || 0),
      cafeName: form.cafeName || 'Cafe & Bakery',
    }),
    [form]
  );

  const sampleOrder = useMemo(() => {
    const baseItems = [
      { name: 'Classic Coffee', variant: 'Large', flavor: 'Hazelnut', qty: 2, price: 600 },
      { name: 'Chocolate Cake', variant: 'Slice', flavor: '', qty: 1, price: 450 },
    ];
    const subtotal = 1650;
    const discount = 50;
    const taxRate = Number(form.taxRate || 0);
    const tax = Math.round(((subtotal - discount) * taxRate) / 100);
    const order = {
      _id: 'sampleorder0001',
      orderId: 'ORD-SAMPLE-001',
      createdAt: new Date(),
      customerName: 'Sample Customer',
      customerPhone: '0300-1234567',
      items: baseItems,
      subtotal,
      discount,
      tax,
      total: subtotal - discount + tax,
      paymentMethod: 'cash',
      status: previewMode === 'cancelled' ? 'cancelled' : 'paid',
      cancelledAt: previewMode === 'cancelled' ? new Date() : undefined,
      cancellationReason: previewMode === 'cancelled' ? 'Customer changed mind' : '',
    };
    return order;
  }, [form.taxRate, previewMode]);

  function setField(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
    setMessage('');
  }

  async function handleLogoUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const { dataUrl } = await compressImageFile(file, { maxSize: 320, quality: 0.85 });
      setField('cafeLogo', dataUrl);
    } catch (err) {
      setError(err.message || 'Could not upload logo image');
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const payload = {
        cafeName: form.cafeName,
        cafeLogo: form.cafeLogo,
        businessType: form.businessType,
        businessInfo: form.businessInfo,
        phone: form.phone,
        address: form.address,
        email: form.email,
        receiptFormat: String(form.receiptFormat).toLowerCase(),
        currency: form.currency.toUpperCase(),
        currencySymbol: form.currencySymbol,
        dateFormat: form.dateFormat,
        timeFormat: form.timeFormat,
        showLogo: Boolean(form.showLogo),
        showPhone: Boolean(form.showPhone),
        showAddress: Boolean(form.showAddress),
        allowDiscount: Boolean(form.allowDiscount),
        taxRate: Number(form.taxRate || 0),
        receiptFooter: form.receiptFooter,
      };
      const saved = await api.put('/settings', payload);
      const nextForm = settingsToForm(saved);
      setForm(nextForm);
      setSavedSnapshot(JSON.stringify(nextForm));
      await refreshSettings();
      setMessage('Settings saved and applied across receipts, currency formatting, dates, and the sidebar.');
    } catch (err) {
      setError(err.message || 'Could not save settings');
    } finally {
      setSaving(false);
    }
  }

  const labelCls = 'block text-xs font-semibold text-stone-700 mb-1.5';
  const inputCls = 'w-full px-3 py-2.5 border border-stone-300 rounded-xl text-sm bg-white focus:outline-none focus:border-amber-500';

  if (loading) return <div className="py-16 text-center text-stone-500">Loading settings...</div>;

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Business & Receipt Settings</h1>
          <p className="text-sm text-stone-500 mt-1">Cafe profile, receipt branding, regional formats, and live print preview. Saved to the database.</p>
        </div>
        <div className="flex items-center gap-2">
          {dirty ? (
            <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">Unsaved changes</span>
          ) : (
            <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">All changes saved</span>
          )}
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>}
      {message && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm">{message}</div>}

      <form id="settings-form" onSubmit={handleSave}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-7 space-y-5 min-w-0">
            {/* SECTION A */}
            <section className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 sm:p-6 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-stone-100">
                <span className="w-8 h-8 rounded-xl bg-[#1f1915] text-white text-sm font-bold flex items-center justify-center">A</span>
                <div>
                  <h2 className="font-bold text-stone-900">Cafe Identity & Contact</h2>
                  <p className="text-xs text-stone-500">Appears on the sidebar and at the top of every receipt.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Cafe Name *</label>
                  <input required maxLength={120} value={form.cafeName} onChange={(e) => setField('cafeName', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Business Type (Sidebar Subtitle)</label>
                  <input maxLength={120} value={form.businessType} onChange={(e) => setField('businessType', e.target.value)} placeholder="Cafe & Bakery" className={inputCls} />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>Cafe Logo</label>
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
                    <div className="w-16 h-16 rounded-xl border border-stone-200 bg-stone-50 flex items-center justify-center overflow-hidden shrink-0">
                      {form.cafeLogo ? (
                        <img src={form.cafeLogo} alt="Cafe logo preview" className="w-full h-full object-contain p-1" />
                      ) : (
                        <Icon name="coffee" size={24} className="text-amber-600" />
                      )}
                    </div>
                    <div className="flex-1 min-w-[200px] flex gap-2">
                      <input
                        value={form.cafeLogo.startsWith('data:') ? '' : form.cafeLogo}
                        onChange={(e) => setField('cafeLogo', e.target.value)}
                        placeholder={form.cafeLogo.startsWith('data:') ? 'Uploaded logo attached' : 'Image URL or upload from device...'}
                        className={inputCls}
                      />
                      <label className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-stone-50 text-xs font-semibold text-stone-700 cursor-pointer hover:bg-stone-100 shrink-0 flex items-center gap-1.5">
                        <Icon name="upload" size={14} />
                        Upload
                        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" onChange={handleLogoUpload} className="hidden" />
                      </label>
                    </div>
                    {form.cafeLogo && (
                      <button type="button" onClick={() => setField('cafeLogo', '')} className="text-xs text-red-600 font-medium hover:underline">
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Phone Number</label>
                  <input type="tel" value={form.phone} onChange={(e) => setField('phone', e.target.value)} placeholder="+92 300 1234567" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Email Address</label>
                  <input type="text" value={form.email} onChange={(e) => setField('email', e.target.value)} placeholder="info@yourcafe.com (optional)" className={inputCls} />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>Street Address</label>
                  <textarea rows={2} maxLength={300} value={form.address} onChange={(e) => setField('address', e.target.value)} placeholder={'123 Main Boulevard\nLahore, Pakistan'} className={`${inputCls} resize-y`} />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Business Info / Tagline (Optional, shown under cafe name)</label>
                  <input maxLength={400} value={form.businessInfo} onChange={(e) => setField('businessInfo', e.target.value)} placeholder="Freshly brewed coffee, artisan cakes & bakery" className={inputCls} />
                </div>
              </div>
            </section>

            {/* SECTION B */}
            <section className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 sm:p-6 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-stone-100">
                <span className="w-8 h-8 rounded-xl bg-[#1f1915] text-white text-sm font-bold flex items-center justify-center">B</span>
                <div>
                  <h2 className="font-bold text-stone-900">Printer, Currency & Regional Formats</h2>
                  <p className="text-xs text-stone-500">Applied to all receipts, reports, and currency displays.</p>
                </div>
              </div>

              <div>
                <label className={labelCls}>Default Printer Paper Size</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {FORMAT_OPTIONS.map((opt) => (
                    <button
                      type="button"
                      key={opt.value}
                      onClick={() => setField('receiptFormat', opt.value)}
                      className={`text-left p-3.5 rounded-xl border transition-colors ${
                        form.receiptFormat === opt.value
                          ? 'border-amber-600 bg-amber-50 ring-1 ring-amber-600'
                          : 'border-stone-200 hover:border-stone-300 bg-white'
                      }`}
                    >
                      <div className="font-bold text-sm text-stone-900">{opt.label}</div>
                      <div className="text-xs text-stone-500 mt-1">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Currency Code</label>
                  <input maxLength={10} value={form.currency} onChange={(e) => setField('currency', e.target.value.toUpperCase())} placeholder="PKR" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Currency Symbol</label>
                  <input maxLength={10} value={form.currencySymbol} onChange={(e) => setField('currencySymbol', e.target.value)} placeholder="Rs." className={inputCls} />
                </div>
                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-stone-500 mr-1">Quick presets:</span>
                    {CURRENCY_PRESETS.map((p) => (
                      <button
                        type="button"
                        key={p.currency}
                        onClick={() => setForm((f) => ({ ...f, currency: p.currency, currencySymbol: p.currencySymbol }))}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium ${
                          form.currency === p.currency && form.currencySymbol === p.currencySymbol
                            ? 'bg-[#1f1915] text-white border-[#1f1915]'
                            : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {p.currency} ({p.currencySymbol})
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Date Format</label>
                  <select value={form.dateFormat} onChange={(e) => setField('dateFormat', e.target.value)} className={inputCls}>
                    {DATE_FORMAT_OPTIONS.map((d) => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Time Format</label>
                  <select value={form.timeFormat} onChange={(e) => setField('timeFormat', e.target.value)} className={inputCls}>
                    <option value="12h">12-hour (05:30 PM)</option>
                    <option value="24h">24-hour (17:30)</option>
                  </select>
                </div>

                <div>
                  <label className={labelCls}>Receipt Footer Message</label>
                  <input maxLength={300} value={form.receiptFooter} onChange={(e) => setField('receiptFooter', e.target.value)} placeholder="Thank you for your visit!" className={inputCls} />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-stone-100">
                <div className="text-xs font-semibold text-stone-700">Receipt & POS Toggles</div>
                {[
                  { key: 'showLogo', title: 'Show Logo on Receipt', desc: 'Print the cafe logo above the cafe name (requires a logo to be uploaded).' },
                  { key: 'showPhone', title: 'Show Phone Number on Receipt', desc: 'Display the cafe phone number in the receipt header.' },
                  { key: 'showAddress', title: 'Show Address on Receipt', desc: 'Display the street address block in the receipt header.' },
                  { key: 'allowDiscount', title: 'Allow Discounts on POS', desc: 'When disabled, cashiers cannot apply manual discounts at checkout.' },
                ].map((t) => (
                  <label key={t.key} className="flex items-center justify-between gap-4 p-3 rounded-xl border border-stone-200 cursor-pointer hover:bg-stone-50/70">
                    <div>
                      <div className="text-sm font-medium text-stone-800">{t.title}</div>
                      <div className="text-xs text-stone-500">{t.desc}</div>
                    </div>
                    <input type="checkbox" checked={Boolean(form[t.key])} onChange={(e) => setField(t.key, e.target.checked)} className="w-4 h-4 accent-amber-600 shrink-0" />
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-100">
                <div className="text-xs text-stone-500">
                  Preview total: <span className="font-semibold text-stone-800">{formatCurrency(sampleOrder.total, form.currencySymbol)}</span>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-3 rounded-xl bg-amber-600 text-white text-sm font-bold hover:bg-amber-700 disabled:opacity-50 shadow-sm"
                >
                  {saving ? 'Saving Settings...' : 'Save Settings'}
                </button>
              </div>
            </section>
          </div>

          {/* SECTION C */}
          <div className="xl:col-span-5 xl:sticky xl:top-20 space-y-4 min-w-0">
            <section className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-xl bg-amber-600 text-white text-sm font-bold flex items-center justify-center">C</span>
                  <div>
                    <h2 className="font-bold text-stone-900">Live Receipt Preview</h2>
                    <p className="text-xs text-stone-500">Updates instantly as you edit (even before saving)</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex bg-stone-100 p-1 rounded-xl gap-1">
                  {[
                    { v: '58mm', l: '58mm' },
                    { v: '80mm', l: '80mm' },
                    { v: 'a4', l: 'A4' },
                  ].map((f) => (
                    <button
                      type="button"
                      key={f.v}
                      onClick={() => setField('receiptFormat', f.v)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        form.receiptFormat === f.v ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      {f.l}
                    </button>
                  ))}
                </div>
                <div className="flex bg-stone-100 p-1 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('paid')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${previewMode === 'paid' ? 'bg-white text-emerald-700 shadow-sm' : 'text-stone-500'}`}
                  >
                    Paid
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('cancelled')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${previewMode === 'cancelled' ? 'bg-white text-red-700 shadow-sm' : 'text-stone-500'}`}
                  >
                    Cancelled
                  </button>
                </div>
              </div>

              <div className="bg-stone-100 rounded-xl p-3 sm:p-4 overflow-x-auto flex justify-center">
                <Receipt order={sampleOrder} settings={previewSettings} format={form.receiptFormat} />
              </div>

              <button
                type="button"
                onClick={() => printReceipt(sampleOrder, form.receiptFormat, previewSettings)}
                className="w-full py-3 rounded-xl bg-[#1f1915] text-white text-sm font-semibold hover:bg-[#34241d] flex items-center justify-center gap-2"
              >
                <Icon name="printer" size={16} />
                Test Print ({form.receiptFormat === 'a4' ? 'A4' : form.receiptFormat})
              </button>
            </section>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 leading-relaxed space-y-1.5">
              <div className="font-bold">Direct Thermal Printing Tips</div>
              <div>
                Print and Reprint open the browser print dialog sized for 58mm, 80mm, or A4 paper. For silent printing without the dialog on Windows, launch Chrome or Edge with <code className="bg-white/80 px-1 rounded">--kiosk-printing</code>.
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
