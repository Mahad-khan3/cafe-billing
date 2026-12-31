import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, money, fmtDateTime } from '../api'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import Icon from '../components/Icons'
import { compressImageFile } from '../utils/imageUpload'

const CATEGORIES = ['All', 'Raw Material', 'Packaging & Consumable']
const UNIT_SUGGESTIONS = ['Kg', 'Gram', 'Litre', 'ml', 'Pieces', 'Dozen']
const PURCHASE_UNIT_SUGGESTIONS = ['Bags / Boriyan', 'Packets', 'Bottles', 'Boxes', 'Pieces', 'Dozen']

const TX_TYPE_META = {
  sale_deduction: { label: 'Sale Deduction', cls: 'bg-red-50 text-red-700 border-red-200' },
  manual_add: { label: 'Manual Add', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  manual_adjust: { label: 'Manual Adjustment', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  order_reversal: { label: 'Order Reversal (Cancel)', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  initial_stock: { label: 'Initial Stock', cls: 'bg-stone-100 text-stone-700 border-stone-200' },
}

const empty = {
  name: '',
  image: '',
  category: 'Raw Material',
  packsPurchased: '',
  purchaseUnit: '',
  quantityPerPack: '',
  unit: '',
  purchasePrice: '',
  currentStock: '',
  minStockAlertQty: '',
  minStockAlertUnit: '',
  autoDeduct: false,
}

function numOrZero(v) {
  if (v === '' || v === null || v === undefined) return 0
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function fmtNum(n) {
  const v = Number(n || 0)
  return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(4)))
}

function statusOf(item) {
  const stock = Number(item.currentStock || 0)
  const min = Number(item.minimumStockAlert || 0)
  if (stock <= 0) return { label: 'Out of Stock', cls: 'bg-red-100 text-red-700' }
  if (stock <= min) return { label: 'Low Stock', cls: 'bg-amber-100 text-amber-800' }
  return { label: 'In Stock', cls: 'bg-emerald-100 text-emerald-700' }
}

function alertUnitOf(item) {
  return String(item.minStockAlertUnit || item.purchaseUnit || item.unit || '').trim()
}

function equivalentPacks(item) {
  const q = Number(item.quantityPerPack || item.purchaseQuantity || 0)
  if (!(q > 0)) return null
  return Number((Number(item.currentStock || 0) / q).toFixed(4))
}

function totalPurchaseValue(item) {
  return Number(item.packsPurchased || 0) * Number(item.purchasePrice || 0)
}

function pricePerBaseUnit(item) {
  const q = Number(item.quantityPerPack || item.purchaseQuantity || 0)
  const p = Number(item.purchasePrice || 0)
  if (!(q > 0) || !(p > 0)) return 0
  return Number((p / q).toFixed(4))
}

export default function Inventory() {
  const [tab, setTab] = useState('items')
  const [items, setItems] = useState([])
  const [allItems, setAllItems] = useState([])
  const [summary, setSummary] = useState({ totalInventoryInvestment: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [category, setCategory] = useState('All')
  const [stockFilter, setStockFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(empty)
  const [editingId, setEditingId] = useState(null)
  const [uploadingImage, setUploadingImage] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [adjustOpen, setAdjustOpen] = useState(false)
  const [adjustItem, setAdjustItem] = useState(null)
  const [adjustMode, setAdjustMode] = useState('add')
  const [adjustInputUnit, setAdjustInputUnit] = useState('base')
  const [adjustValue, setAdjustValue] = useState('')
  const [adjustReason, setAdjustReason] = useState('')
  const [adjustError, setAdjustError] = useState('')

  // Stock History state
  const [txs, setTxs] = useState([])
  const [txLoading, setTxLoading] = useState(false)
  const [txType, setTxType] = useState('all')
  const [txItem, setTxItem] = useState('all')
  const [txSearch, setTxSearch] = useState('')

  const loadAllItems = useCallback(async () => {
    try {
      const [all, invSummary] = await Promise.all([api.get('/inventory'), api.get('/inventory/summary')])
      setAllItems(all)
      setSummary(invSummary)
    } catch {
      // non-blocking
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (category !== 'All') params.set('category', category)
      if (search.trim()) params.set('search', search.trim())
      const q = params.toString() ? `?${params.toString()}` : ''
      setItems(await api.get(`/inventory${q}`))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [category, search])

  useEffect(() => {
    loadAllItems()
  }, [loadAllItems])

  useEffect(() => {
    const t = setTimeout(() => load(), 250)
    return () => clearTimeout(t)
  }, [load])

  const loadTxs = useCallback(async () => {
    setTxLoading(true)
    try {
      const params = new URLSearchParams({ limit: '300' })
      if (txType !== 'all') params.set('type', txType)
      if (txItem !== 'all') params.set('itemId', txItem)
      if (txSearch.trim()) params.set('search', txSearch.trim())
      setTxs(await api.get(`/inventory/transactions?${params.toString()}`))
    } catch (e) {
      setError(e.message)
    } finally {
      setTxLoading(false)
    }
  }, [txType, txItem, txSearch])

  useEffect(() => {
    if (tab !== 'history') return undefined
    const t = setTimeout(() => loadTxs(), 200)
    return () => clearTimeout(t)
  }, [tab, loadTxs])

  const stats = useMemo(() => {
    const low = items.filter((i) => Number(i.currentStock || 0) > 0 && Number(i.currentStock || 0) <= Number(i.minimumStockAlert || 0)).length
    const out = items.filter((i) => Number(i.currentStock || 0) <= 0).length
    return { total: items.length, low, out, inStock: items.length - low - out }
  }, [items])

  const displayItems = useMemo(() => {
    if (stockFilter === 'out') return items.filter((i) => Number(i.currentStock || 0) <= 0)
    if (stockFilter === 'low') return items.filter((i) => Number(i.currentStock || 0) > 0 && Number(i.currentStock || 0) <= Number(i.minimumStockAlert || 0))
    return items
  }, [items, stockFilter])

  function openAdd() {
    setEditingId(null)
    setForm(empty)
    setOpen(true)
  }

  function openEdit(item) {
    setEditingId(item._id)
    setForm({
      name: item.name || '',
      image: item.image || '',
      category: item.category || 'Raw Material',
      packsPurchased: item.packsPurchased ?? '',
      purchaseUnit: item.purchaseUnit ?? '',
      quantityPerPack: item.quantityPerPack ?? item.purchaseQuantity ?? '',
      unit: item.unit || '',
      purchasePrice: item.purchasePrice ?? '',
      currentStock: item.currentStock ?? '',
      minStockAlertQty: item.minStockAlertQty ?? item.minimumStockAlert ?? '',
      minStockAlertUnit: item.minStockAlertUnit ?? item.unit ?? '',
      autoDeduct: item.category === 'Packaging & Consumable' ? item.autoDeduct !== false : false,
    })
    setOpen(true)
  }

  async function handleItemImageUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingImage(true)
    setError('')
    try {
      const { dataUrl } = await compressImageFile(file, { maxSize: 640 })
      setForm((f) => ({ ...f, image: dataUrl }))
    } catch (err) {
      setError(err.message || 'Could not upload image')
    } finally {
      setUploadingImage(false)
    }
  }

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const packs = numOrZero(form.packsPurchased)
      const qpp = numOrZero(form.quantityPerPack)
      const baseUnit = form.unit.trim()
      const purchaseUnit = form.purchaseUnit.trim()
      const minQty = numOrZero(form.minStockAlertQty)
      const minUnit = form.minStockAlertUnit || baseUnit
      const computedStock = !editingId && packs > 0 && qpp > 0
        ? Number((packs * qpp).toFixed(4))
        : numOrZero(form.currentStock)

      const payload = {
        name: form.name.trim(),
        image: form.image || '',
        category: form.category,
        unit: baseUnit,
        autoDeduct: form.category === 'Packaging & Consumable' ? Boolean(form.autoDeduct) : false,
        packsPurchased: packs,
        purchaseUnit,
        quantityPerPack: qpp,
        purchaseQuantity: qpp, // legacy sync
        purchasePrice: numOrZero(form.purchasePrice),
        currentStock: computedStock,
        minStockAlertQty: minQty,
        minStockAlertUnit: minUnit,
        minimumStockAlert: minUnit.toLowerCase() === purchaseUnit.toLowerCase() && purchaseUnit && qpp > 0
          ? Number((minQty * qpp).toFixed(4))
          : minQty,
      }
      if (editingId) await api.put(`/inventory/${editingId}`, payload)
      else await api.post('/inventory', payload)
      setOpen(false)
      await Promise.all([load(), loadAllItems()])
      if (tab === 'history') loadTxs()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function confirmRemove() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    try {
      await api.del(`/inventory/${deleteTarget._id}`)
      setDeleteTarget(null)
      setNotice(`Moved "${deleteTarget.name}" to Archive.`)
      await Promise.all([load(), loadAllItems()])
    } catch (e) {
      setError(e.message)
    } finally {
      setDeleting(false)
    }
  }

  function openAdjust(item) {
    setAdjustItem(item)
    setAdjustMode('add')
    setAdjustInputUnit('base')
    setAdjustValue('')
    setAdjustReason('')
    setAdjustError('')
    setAdjustOpen(true)
  }

  async function submitAdjust(e) {
    e.preventDefault()
    if (!adjustItem || saving) return
    const val = Number(adjustValue)
    if (adjustValue === '' || !Number.isFinite(val)) {
      setAdjustError('Please enter a valid quantity.')
      return
    }
    if ((adjustMode === 'add' || adjustMode === 'remove') && val <= 0) {
      setAdjustError('Quantity must be greater than zero.')
      return
    }
    if (adjustMode === 'set' && val < 0) {
      setAdjustError('Value cannot be negative.')
      return
    }
    const qpp = Number(adjustItem.quantityPerPack || adjustItem.purchaseQuantity || 0)
    if (adjustInputUnit === 'package' && !(qpp > 0)) {
      setAdjustError('Set "Quantity per Purchase Unit" before adjusting in package units.')
      return
    }

    setSaving(true)
    setAdjustError('')
    try {
      const body =
        adjustMode === 'add'
          ? { delta: val }
          : adjustMode === 'remove'
            ? { delta: -val }
            : { setTo: val }
      await api.post(`/inventory/${adjustItem._id}/adjust`, {
        ...body,
        inputUnit: adjustInputUnit,
        reason: adjustReason.trim(),
      })
      setAdjustOpen(false)
      setNotice(`Stock updated for "${adjustItem.name}".`)
      await Promise.all([load(), loadAllItems()])
      if (tab === 'history') loadTxs()
    } catch (err) {
      setAdjustError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const adjustPreviewStock = useMemo(() => {
    if (!adjustItem || adjustValue === '') return null
    const val = Number(adjustValue)
    if (!Number.isFinite(val)) return null
    const qpp = Number(adjustItem.quantityPerPack || adjustItem.purchaseQuantity || 0)
    const baseVal = adjustInputUnit === 'package' && qpp > 0 ? val * qpp : val
    if (adjustMode === 'add') return Number((Number(adjustItem.currentStock || 0) + baseVal).toFixed(4))
    if (adjustMode === 'remove') return Number((Number(adjustItem.currentStock || 0) - baseVal).toFixed(4))
    return Number(baseVal.toFixed(4))
  }, [adjustItem, adjustValue, adjustMode, adjustInputUnit])

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Inventory Management</h1>
          <p className="text-sm text-stone-500 mt-1">Track raw materials, packaging stock, and complete stock movement history</p>
        </div>
        {tab === 'items' && (
          <button type="button" onClick={openAdd} className="px-4 py-2.5 rounded-xl bg-[#1f1915] text-white text-sm font-semibold hover:bg-[#34241d] flex items-center justify-center gap-2">
            <Icon name="plus" size={16} />
            Add Inventory Item
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-stone-200">
        <button
          type="button"
          onClick={() => setTab('items')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            tab === 'items' ? 'border-amber-600 text-amber-700' : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <Icon name="inventory" size={16} />
          Inventory Items
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            tab === 'history' ? 'border-amber-600 text-amber-700' : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <Icon name="history" size={16} />
          Stock History
        </button>
      </div>

      {error && tab === 'items' && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="font-bold px-1">x</button>
        </div>
      )}
      {notice && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm">{notice}</div>}

      {tab === 'history' ? (
        <div className="space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
          )}
          <div className="bg-white rounded-xl border border-stone-200 p-4 flex flex-col lg:flex-row gap-3 lg:items-center shadow-sm">
            <select value={txType} onChange={(e) => setTxType(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-medium bg-white lg:w-56">
              <option value="all">All Transaction Types</option>
              {Object.entries(TX_TYPE_META).map(([key, m]) => (
                <option key={key} value={key}>{m.label}</option>
              ))}
            </select>
            <select value={txItem} onChange={(e) => setTxItem(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-medium bg-white lg:w-56">
              <option value="all">All Inventory Items</option>
              {allItems.map((i) => (
                <option key={i._id} value={i._id}>{i.name}</option>
              ))}
            </select>
            <input
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
              placeholder="Search item, Order ID, or reason..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-stone-300 text-xs bg-stone-50"
            />
            <button type="button" onClick={loadTxs} disabled={txLoading} className="px-3.5 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center justify-center gap-1.5">
              <Icon name="refresh" size={14} />
              Refresh
            </button>
          </div>

          {txLoading ? (
            <div className="py-16 text-center text-stone-500 text-sm">Loading stock history...</div>
          ) : txs.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-xl border border-stone-200 text-stone-400 text-sm">
              No stock transactions match these filters.
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto max-h-[65vh]">
                <table className="w-full text-xs min-w-[880px]">
                  <thead className="sticky top-0 bg-stone-50 z-10">
                    <tr className="text-left text-stone-500 border-b border-stone-200">
                      <th className="py-3 px-3.5 font-semibold">Date &amp; Time</th>
                      <th className="py-3 px-3.5 font-semibold">Item</th>
                      <th className="py-3 px-3.5 font-semibold">Type</th>
                      <th className="py-3 px-3.5 font-semibold text-right">Change (Base)</th>
                      <th className="py-3 px-3.5 font-semibold">Purchase Unit</th>
                      <th className="py-3 px-3.5 font-semibold text-center">Before &#8594; After</th>
                      <th className="py-3 px-3.5 font-semibold text-center">Before → After</th>
                      <th className="py-3 px-3.5 font-semibold">Order Ref</th>
                      <th className="py-3 px-3.5 font-semibold">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {txs.map((t) => {
                      const meta = TX_TYPE_META[t.type] || { label: t.type, cls: 'bg-stone-100 text-stone-700 border-stone-200' }
                      const q = Number(t.quantity || 0)
                      return (
                        <tr key={t._id} className="hover:bg-stone-50/70">
                          <td className="py-2.5 px-3.5 text-stone-500 whitespace-nowrap">{fmtDateTime(t.createdAt)}</td>
                          <td className="py-2.5 px-3.5">
                            <div className="font-semibold text-stone-900">{t.itemName}</div>
                            <div className="text-[10px] text-stone-400">{t.category}</div>
                          </td>
                          <td className="py-2.5 px-3.5">
                            <span className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${meta.cls}`}>{meta.label}</span>
                          </td>
                          <td className={`py-2.5 px-3.5 text-right font-bold whitespace-nowrap ${q > 0 ? 'text-emerald-700' : q < 0 ? 'text-red-600' : 'text-stone-600'}`}>
                            {q > 0 ? `+${q}` : q} {t.baseUnit || t.unit}
                          </td>
                          <td className="py-2.5 px-3.5 text-stone-600 whitespace-nowrap">{t.purchaseUnit || '—'}</td>
                          <td className="py-2.5 px-3.5 text-stone-600 whitespace-nowrap">{t.baseUnit || t.unit || '—'}</td>
                          <td className="py-2.5 px-3.5 text-center text-stone-600 whitespace-nowrap">
                            {fmtNum(t.previousStock)} &#8594; <span className="font-semibold text-stone-900">{fmtNum(t.newStock)}</span> {t.baseUnit || t.unit}
                          </td>
                          <td className="py-2.5 px-3.5 text-stone-600 whitespace-nowrap font-mono text-[11px]">{t.orderId || '-'}</td>
                          <td className="py-2.5 px-3.5 text-stone-600 max-w-xs truncate" title={t.reason}>{t.reason || '-'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-amber-300/70 bg-gradient-to-r from-[#1f1915] via-[#2e2119] to-[#3d2b1f] text-amber-50 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-200/90">Total Inventory Investment</div>
              <div className="text-3xl sm:text-4xl font-extrabold mt-1">{money(summary.totalInventoryInvestment || 0)}</div>
            </div>
            <div className="text-xs text-amber-100/75 sm:text-right max-w-sm leading-relaxed">
              Purchase-cost value of all currently available inventory (Raw Material + Packaging &amp; Consumable), based on weighted-average purchase cost. Excludes sales revenue, profit, and operating expenses.
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <button type="button" onClick={() => setStockFilter('all')} className={`text-left rounded-xl border p-4 transition-all ${stockFilter === 'all' ? 'bg-stone-900 text-white border-stone-900' : 'bg-white border-stone-200 hover:bg-stone-50'}`}>
              <div className={`text-xs ${stockFilter === 'all' ? 'text-amber-100' : 'text-stone-500'}`}>Total Items</div>
              <div className="text-2xl font-bold mt-1">{stats.total}</div>
            </button>
            <button type="button" onClick={() => setStockFilter('all')} className="text-left bg-white rounded-xl border border-stone-200 p-4 hover:bg-emerald-50/40 transition-colors">
              <div className="text-xs text-stone-500">In Stock</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1">{stats.inStock}</div>
            </button>
            <button type="button" onClick={() => setStockFilter(stockFilter === 'low' ? 'all' : 'low')} className={`text-left rounded-xl border p-4 transition-all ${stockFilter === 'low' ? 'bg-amber-100 border-amber-400 ring-2 ring-amber-200' : 'bg-amber-50/60 border-amber-200 hover:bg-amber-100/60'}`}>
              <div className="text-xs text-amber-800 font-medium">Low Stock {stockFilter === 'low' ? '(Filtered)' : '(Click to filter)'}</div>
              <div className="text-2xl font-bold text-amber-700 mt-1">{stats.low}</div>
            </button>
            <button type="button" onClick={() => setStockFilter(stockFilter === 'out' ? 'all' : 'out')} className={`text-left rounded-xl border p-4 transition-all ${stockFilter === 'out' ? 'bg-red-100 border-red-400 ring-2 ring-red-200' : 'bg-red-50/60 border-red-200 hover:bg-red-100/60'}`}>
              <div className="text-xs text-red-700 font-medium">Out of Stock {stockFilter === 'out' ? '(Filtered)' : '(Click to filter)'}</div>
              <div className="text-2xl font-bold text-red-600 mt-1">{stats.out}</div>
            </button>
          </div>

          {(stockFilter !== 'all' || stats.low + stats.out > 0) && (
            <div className={`rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3 ${stats.out > 0 ? 'bg-red-50 border-red-200 text-red-800' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
              <div>
                <strong>Stock Alert Active:</strong> {stats.out} item(s) Out of Stock and {stats.low} item(s) at or below minimum stock level. Out-of-stock packaging is never auto-deducted during order confirmation.
              </div>
              {stockFilter !== 'all' && (
                <button type="button" onClick={() => setStockFilter('all')} className="px-3 py-1.5 rounded-lg bg-white border border-current font-semibold">Show All Items</button>
              )}
            </div>
          )}

          <div className="bg-white rounded-xl border border-stone-200 p-4 flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
            <div className="flex gap-2 flex-wrap">
              {CATEGORIES.map((c) => (
                <button type="button" key={c} onClick={() => setCategory(c)} className={`px-3.5 py-2 rounded-full text-sm font-medium ${category === c ? 'bg-[#1f1915] text-amber-50' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'}`}>{c}</button>
              ))}
            </div>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search inventory..." className="px-4 py-2 rounded-lg border border-stone-300 bg-stone-50 text-sm w-full md:w-72" />
          </div>

          {loading ? <div className="py-16 text-center text-stone-500">Loading inventory...</div> : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {displayItems.map((item) => {
                const st = statusOf(item)
                const stock = Number(item.currentStock || 0)
                const min = Number(item.minimumStockAlert || 0)
                const isOut = stock <= 0
                const isLow = !isOut && stock <= min
                const eqPacks = equivalentPacks(item)
                const packUnit = String(item.purchaseUnit || '').trim()
                const qpp = Number(item.quantityPerPack || item.purchaseQuantity || 0)
                const alertUnit = alertUnitOf(item)
                const highlightCls = isOut
                  ? 'border-red-300 bg-white ring-1 ring-red-200'
                  : isLow
                    ? 'border-amber-300 bg-white ring-1 ring-amber-200'
                    : 'bg-white border-stone-200'
                return (
                  <div key={item._id} className={`rounded-2xl border shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col ${highlightCls}`}>
                    <div className="relative h-36 bg-stone-100 overflow-hidden border-b border-stone-100">
                      {item.image ? (
                        <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-stone-300 bg-stone-50"><Icon name="inventory" size={34} /></div>
                      )}
                      <span className={`absolute top-2.5 right-2.5 text-[11px] px-2.5 py-1 rounded-full font-bold shadow-sm border ${st.cls}`}>{st.label}</span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full">{item.category}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${item.category === 'Packaging & Consumable' && item.autoDeduct !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>
                          {item.category === 'Packaging & Consumable' && item.autoDeduct !== false ? 'Auto-deduct' : 'Manual stock'}
                        </span>
                      </div>
                      <h3 className="font-bold text-stone-900 text-base mt-1.5 truncate" title={item.name}>{item.name}</h3>

                      <div className="mt-3 rounded-xl bg-stone-50 border border-stone-200/80 p-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Total Available Stock</div>
                        <div className={`text-2xl font-extrabold mt-0.5 ${isOut ? 'text-red-600' : isLow ? 'text-amber-700' : 'text-stone-900'}`}>
                          {fmtNum(stock)} <span className="text-sm font-semibold text-stone-500">{item.unit}</span>
                        </div>
                        {eqPacks !== null && (
                          <div className="mt-1 text-xs font-medium text-stone-600">
                            = {fmtNum(eqPacks)} {packUnit || 'package(s)'}
                          </div>
                        )}
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs">
                        {packUnit && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-stone-500">Purchase Packages</span>
                            <span className="font-semibold text-stone-800 text-right">{fmtNum(item.packsPurchased || 0)} {packUnit}</span>
                          </div>
                        )}
                        {qpp > 0 && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-stone-500">Qty / {packUnit || 'Package'}</span>
                            <span className="font-semibold text-stone-800 text-right">{fmtNum(qpp)} {item.unit}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-stone-500">Minimum Alert</span>
                          <span className="font-semibold text-stone-800 text-right">
                            {fmtNum(item.minStockAlertQty ?? min)} {alertUnit}
                            {min > 0 && alertUnit.toLowerCase() !== String(item.unit || '').toLowerCase() ? ` (${fmtNum(min)} ${item.unit})` : ''}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-stone-500">Purchase Price</span>
                          <span className="font-semibold text-stone-800 text-right">{money(item.purchasePrice)}{packUnit ? ` / ${packUnit}` : ''}</span>
                        </div>
                      </div>

                      <div className="mt-4 flex gap-2 pt-3 border-t border-stone-100">
                        <button type="button" onClick={() => openAdjust(item)} className="flex-1 px-2 py-2 rounded-lg bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 border border-amber-200">Add / Adjust</button>
                        <button type="button" onClick={() => openEdit(item)} className="px-3 py-2 rounded-lg border border-stone-300 text-xs hover:bg-stone-50">Edit</button>
                        <button type="button" onClick={() => setDeleteTarget(item)} className="px-3 py-2 rounded-lg border border-red-200 text-red-600 text-xs hover:bg-red-50">Del</button>
                      </div>
                    </div>
                  </div>
                )
              })}
              {displayItems.length === 0 && <div className="col-span-full py-14 text-center text-stone-500 bg-white rounded-xl border border-stone-200">No inventory items match this filter.</div>}
            </div>
          )}
        </>
      )}

      <Modal title={editingId ? 'Edit Inventory Item' : 'Add Inventory Item'} open={open} onClose={() => setOpen(false)} wide>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Item Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Category *</label>
              <select value={form.category} onChange={(e) => {
                const cat = e.target.value
                setForm({ ...form, category: cat, autoDeduct: cat === 'Packaging & Consumable' })
              }} className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white">
                <option value="Raw Material">Raw Material</option>
                <option value="Packaging & Consumable">Packaging & Consumable</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-stone-700 mb-1">Product Image</label>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <input value={form.image.startsWith('data:') ? '' : form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder={form.image.startsWith('data:') ? 'Uploaded image attached' : 'https://... (or upload a file)'} className="flex-1 min-w-[160px] px-3 py-2 border border-stone-300 rounded-lg text-sm" />
                <label className="px-3 py-2 rounded-lg border border-stone-300 bg-stone-50 text-xs font-medium text-stone-700 cursor-pointer hover:bg-stone-100 flex items-center gap-1.5">
                  <Icon name="upload" size={14} />
                  {uploadingImage ? 'Processing...' : 'Upload Image'}
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" onChange={handleItemImageUpload} disabled={uploadingImage} className="hidden" />
                </label>
              </div>
              {form.image && (
                <div className="mt-2 flex items-center gap-3">
                  <img src={form.image} alt="Preview" className="w-12 h-12 rounded-lg object-cover border border-stone-200" />
                  <button type="button" onClick={() => setForm({ ...form, image: '' })} className="text-xs text-red-600 hover:underline">Remove image</button>
                </div>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Purchase Quantity *</label>
              <input type="number" min="0" step="any" value={form.packsPurchased} onChange={(e) => setForm({ ...form, packsPurchased: e.target.value })} placeholder="e.g. 5" className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm" />
              <p className="text-xs text-stone-500 mt-1">Kitne bags / bottles / packets purchase kiye?</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Purchase Unit *</label>
              <input required list="purchase-unit-suggestions" value={form.purchaseUnit} onChange={(e) => setForm({ ...form, purchaseUnit: e.target.value, minStockAlertUnit: form.minStockAlertUnit || e.target.value })} placeholder="e.g. Bags / Boriyan, Packets, Bottles" className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm" />
              <datalist id="purchase-unit-suggestions">
                {PURCHASE_UNIT_SUGGESTIONS.map((u) => <option key={u} value={u} />)}
              </datalist>
              <p className="text-xs text-stone-500 mt-1">Original purchase package name.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Quantity per Purchase Unit *</label>
              <input type="number" min="0" step="any" value={form.quantityPerPack} onChange={(e) => setForm({ ...form, quantityPerPack: e.target.value })} placeholder="e.g. 10 (per bag)" className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm" />
              <p className="text-xs text-stone-500 mt-1">Ek bag/packet mein kitne KG / Litres / Pieces hain?</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Stock Unit (Base Unit) *</label>
              <input required list="unit-suggestions" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value, minStockAlertUnit: form.minStockAlertUnit && form.minStockAlertUnit !== form.purchaseUnit ? e.target.value : form.minStockAlertUnit })} placeholder="e.g. Kg, Gram, Litre, Pieces" className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm" />
              <datalist id="unit-suggestions">
                {UNIT_SUGGESTIONS.map((u) => <option key={u} value={u} />)}
              </datalist>
              <p className="text-xs text-stone-500 mt-1">Measured stock unit (KG, Gram, Litre, ml, Pieces).</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Purchase Price per Purchase Unit *</label>
              <input type="number" min="0" step="any" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })} placeholder="e.g. 1000 per bag" className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm" />
              <p className="text-xs text-stone-500 mt-1">Ek bag / packet ki price.</p>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 self-end">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">Total Available Stock (Base Unit)</div>
              <div className="text-xl font-extrabold text-stone-900 mt-0.5">
                {fmtNum(editingId ? numOrZero(form.currentStock) : numOrZero(form.packsPurchased) * numOrZero(form.quantityPerPack))} <span className="text-sm font-semibold text-stone-500">{form.unit || 'unit'}</span>
              </div>
              <div className="text-[11px] text-amber-900 mt-1">
                {fmtNum(numOrZero(form.packsPurchased))} {form.purchaseUnit || 'package(s)'} &#215; {fmtNum(numOrZero(form.quantityPerPack))} {form.unit || ''} = {fmtNum(numOrZero(form.packsPurchased) * numOrZero(form.quantityPerPack))} {form.unit || ''}
              </div>
              {numOrZero(form.purchasePrice) > 0 && (
                <div className="text-[11px] text-amber-900 mt-0.5">
                  Total Value: {money(numOrZero(form.packsPurchased) * numOrZero(form.purchasePrice))} &#183; Price / {form.unit || 'unit'}: {money(numOrZero(form.quantityPerPack) > 0 ? numOrZero(form.purchasePrice) / numOrZero(form.quantityPerPack) : 0)}
                </div>
              )}
            </div>
            {editingId && (
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Current Stock ({form.unit || 'base unit'}) *</label>
                <input required type="number" min="0" step="any" value={form.currentStock} onChange={(e) => setForm({ ...form, currentStock: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm" />
                <p className="text-xs text-stone-500 mt-1">Authoritative base-unit stock; equivalent packages = stock &#247; quantity per purchase unit.</p>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Minimum Stock Alert Quantity *</label>
              <input required type="number" min="0" step="any" value={form.minStockAlertQty} onChange={(e) => setForm({ ...form, minStockAlertQty: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm" />
              <p className="text-xs text-stone-500 mt-1">e.g. 1 Bag, 1 Packet, 1 Bottle, or 10 KG.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Minimum Stock Alert Unit *</label>
              <select value={form.minStockAlertUnit || form.unit || ''} onChange={(e) => setForm({ ...form, minStockAlertUnit: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white">
                {form.purchaseUnit && <option value={form.purchaseUnit}>{form.purchaseUnit} (purchase unit)</option>}
                <option value={form.unit || 'Base'}>{form.unit || 'Base'} (stock/base unit)</option>
              </select>
              <p className="text-xs text-stone-500 mt-1">
                Alert threshold = {fmtNum(numOrZero(form.minStockAlertQty))} {form.purchaseUnit && (form.minStockAlertUnit || form.unit) === form.purchaseUnit && numOrZero(form.quantityPerPack) > 0
                  ? `${form.purchaseUnit} (${fmtNum(numOrZero(form.minStockAlertQty) * numOrZero(form.quantityPerPack))} ${form.unit})`
                  : (form.minStockAlertUnit || form.unit)}
              </p>
            </div>
          </div>

          <div className={`rounded-lg p-3 border text-xs ${form.category === 'Packaging & Consumable' ? 'bg-emerald-50/60 border-emerald-200' : 'bg-stone-50 border-stone-200'}`}>
            <label className={`flex items-start gap-2 ${form.category === 'Packaging & Consumable' ? 'text-emerald-900 cursor-pointer' : 'text-stone-500 cursor-not-allowed'}`}>
              <input
                type="checkbox"
                disabled={form.category !== 'Packaging & Consumable'}
                checked={form.category === 'Packaging & Consumable' && Boolean(form.autoDeduct)}
                onChange={(e) => setForm({ ...form, autoDeduct: e.target.checked })}
                className="mt-0.5"
              />
              <span>
                <span className="font-semibold block">Countable item - auto-deduct on sale</span>
                {form.category === 'Packaging & Consumable'
                  ? 'Eligible for automatic stock deduction when linked in Recipes and sold.'
                  : 'Raw materials (coffee, milk, sugar, flour, cream, etc.) are never automatically deducted.'}
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg border border-stone-300 text-sm">Cancel</button>
            <button type="submit" disabled={saving || uploadingImage} className="px-4 py-2 rounded-lg bg-[#1f1915] text-amber-50 text-sm font-medium disabled:opacity-50">{saving ? 'Saving...' : 'Save Item'}</button>
          </div>
        </form>
      </Modal>

      <Modal title={adjustItem ? `Adjust Stock: ${adjustItem.name}` : 'Adjust Stock'} open={adjustOpen} onClose={() => setAdjustOpen(false)}>
        {adjustItem && (
          <form onSubmit={submitAdjust} className="space-y-4">
            {adjustError && <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-medium">{adjustError}</div>}
            <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-stone-500">Current stock</span><span className="font-semibold text-stone-800">{fmtNum(adjustItem.currentStock)} {adjustItem.unit}</span></div>
              {equivalentPacks(adjustItem) !== null && (
                <div className="flex justify-between"><span className="text-stone-500">Equivalent packages</span><span className="font-semibold text-stone-800">{fmtNum(equivalentPacks(adjustItem))} {adjustItem.purchaseUnit || 'package(s)'}</span></div>
              )}
              {adjustPreviewStock !== null && (
                <div className="flex justify-between pt-1 border-t border-stone-200">
                  <span className="text-stone-500">Stock after change</span>
                  <span className={`font-bold ${adjustPreviewStock < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                    {fmtNum(adjustPreviewStock)} {adjustItem.unit}
                    {equivalentPacks(adjustItem) !== null && adjustPreviewStock >= 0 && Number(adjustItem.quantityPerPack || adjustItem.purchaseQuantity || 0) > 0
                      ? ` (${fmtNum(adjustPreviewStock / Number(adjustItem.quantityPerPack || adjustItem.purchaseQuantity))} ${adjustItem.purchaseUnit || 'package(s)'})`
                      : ''}
                    {adjustPreviewStock < 0 ? ' (Not allowed - below zero)' : ''}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { setAdjustInputUnit('base'); setAdjustError('') }}
                className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${adjustInputUnit === 'base' ? 'bg-stone-800 border-stone-800 text-white' : 'border-stone-200 text-stone-600 hover:bg-stone-50'}`}
              >
                Base Unit ({adjustItem.unit})
              </button>
              <button
                type="button"
                onClick={() => { setAdjustInputUnit('package'); setAdjustError('') }}
                className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${adjustInputUnit === 'package' ? 'bg-stone-800 border-stone-800 text-white' : 'border-stone-200 text-stone-600 hover:bg-stone-50'}`}
              >
                Package ({adjustItem.purchaseUnit || 'Pack'})
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { k: 'add', l: 'Add Stock (+)' },
                { k: 'remove', l: 'Remove (-)' },
                { k: 'set', l: 'Set Exact' },
              ].map((m) => (
                <button
                  key={m.k}
                  type="button"
                  onClick={() => { setAdjustMode(m.k); setAdjustError('') }}
                  className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    adjustMode === m.k ? 'bg-amber-50 border-amber-600 text-amber-900' : 'border-stone-200 text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  {m.l}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">
                {adjustMode === 'set' ? `New exact value` : `Quantity to ${adjustMode === 'add' ? 'add' : 'remove'}`} ({adjustInputUnit === 'package' ? (adjustItem.purchaseUnit || 'package(s)') : adjustItem.unit})
              </label>
              <input
                required
                type="number"
                step="any"
                min={adjustMode === 'set' ? 0 : 'any'}
                value={adjustValue}
                onChange={(e) => setAdjustValue(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
                placeholder={adjustInputUnit === 'package' ? 'e.g. 2 bags' : 'Enter a positive quantity'}
              />
              {adjustInputUnit === 'package' && Number(adjustItem.quantityPerPack || adjustItem.purchaseQuantity || 0) > 0 && adjustValue !== '' && Number.isFinite(Number(adjustValue)) && (
                <p className="text-xs text-stone-500 mt-1">= {fmtNum(Number(adjustValue) * Number(adjustItem.quantityPerPack || adjustItem.purchaseQuantity))} {adjustItem.unit}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Reason / Note (shown in Stock History)</label>
              <input
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="e.g. New shipment received, damaged stock write-off, physical count correction"
                maxLength={200}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
              <button type="button" onClick={() => setAdjustOpen(false)} className="px-4 py-2 rounded-lg border border-stone-300 text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-[#1f1915] text-amber-50 text-sm font-medium disabled:opacity-50">{saving ? 'Updating...' : 'Update Stock'}</button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Move inventory item to Archive?"
        message={deleteTarget ? `Move "${deleteTarget.name}" to Archive? It will no longer be tracked, but past stock history remains. You can restore it or permanently delete it from Archive.` : ''}
        confirmText="Move to Archive"
        tone="danger"
        loading={deleting}
        onConfirm={confirmRemove}
        onCancel={() => { if (!deleting) setDeleteTarget(null) }}
      />
    </div>
  )
}




