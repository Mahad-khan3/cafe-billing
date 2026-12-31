import { useEffect, useMemo, useState } from 'react'
import { api, money } from '../api'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import { compressImageFile } from '../utils/imageUpload'

const MENU_CATEGORIES = [
  'Cake',
  'Pastry',
  'Drink',
  'Coffee',
  'Hot Coffee',
  'Cold Coffee',
  'Bakery Items',
  'Dessert',
  'Other Items',
]

const CATEGORY_HINTS = {
  Drink: 'e.g. Regular – Rs. 150, Large – Rs. 250, Special Drink – Rs. 300',
  Cake: 'e.g. Chocolate Round Cake – Rs. 1,500, Baked Cake – Rs. 1,200',
  'Hot Coffee': 'e.g. Cappuccino – Rs. 300, Latte – Rs. 350, Espresso – Rs. 250',
  'Cold Coffee': 'e.g. Classic Cold Coffee – Rs. 300, Chocolate Cold Coffee – Rs. 400',
  Coffee: 'e.g. Classic Coffee – Rs. 200, Cappuccino – Rs. 300',
}

const LEGACY_CATEGORY_MAP = {
  'Cold Drinks': 'Drink',
  Cakes: 'Cake',
  Pastries: 'Pastry',
  Desserts: 'Dessert',
}

const empty = {
  name: '',
  image: '',
  category: '',
  variants: [],
  available: true,
}

function mapCategory(value) {
  const name = String(value || '').trim()
  return LEGACY_CATEGORY_MAP[name] || name
}

function cleanVariants(variants) {
  if (!Array.isArray(variants) || variants.length === 0) {
    throw new Error('At least one variant is required')
  }
  const seen = new Set()
  return variants.map((v) => {
    const name = String(v.name || '').trim()
    if (!name) throw new Error('Every variant must have a name')
    const price = Number(v.price)
    if (v.price === '' || v.price === null || v.price === undefined || !Number.isFinite(price) || price <= 0) {
      throw new Error(`Variant "${name}" must have a selling price greater than zero`)
    }
    const key = name.toLowerCase()
    if (seen.has(key)) throw new Error(`Duplicate variant name "${name}" within this product`)
    seen.add(key)
    return {
      ...(v._id ? { _id: v._id } : {}),
      name,
      price,
    }
  })
}

export default function Menu() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(empty)
  const [editingId, setEditingId] = useState(null)

  const [variantModal, setVariantModal] = useState(null)
  const [variantForm, setVariantForm] = useState({ variants: [] })
  const [savingVariants, setSavingVariants] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    try { setItems(await api.get('/products')) }
    catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const categories = useMemo(() => {
    const set = new Set([...MENU_CATEGORIES, ...items.map((i) => i.category).filter(Boolean)])
    return ['All', ...Array.from(set)]
  }, [items])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((i) =>
      (category === 'All' || i.category === category) &&
      (!q ||
        (i.name || '').toLowerCase().includes(q) ||
        (i.category || '').toLowerCase().includes(q) ||
        (i.variants || []).some((v) => (v.name || '').toLowerCase().includes(q)))
    )
  }, [items, category, search])

  function flash(msg) {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3000)
  }

  function openAdd() {
    setEditingId(null)
    setForm({ ...empty, variants: [] })
    setOpen(true)
  }
  function openEdit(item) {
    setEditingId(item._id)
    setForm({
      name: item.name || '',
      image: item.image || '',
      category: mapCategory(item.category),
      variants: (item.variants || []).map((v) => ({ _id: v._id, name: v.name, price: v.price })),
      available: item.available !== false,
    })
    setOpen(true)
  }

  async function handleImageFile(e) {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    setUploadingImage(true)
    setError('')
    try {
      const { dataUrl } = await compressImageFile(file, { maxSize: 640 })
      setForm((prev) => ({ ...prev, image: dataUrl }))
    } catch (err) {
      setError(err.message || 'Could not upload image')
    } finally {
      setUploadingImage(false)
    }
  }

  function addVariantToForm() {
    setForm((prev) => ({ ...prev, variants: [...prev.variants, { name: '', price: '' }] }))
  }
  function updateVariant(idx, patch) {
    setForm((prev) => ({ ...prev, variants: prev.variants.map((v, i) => (i === idx ? { ...v, ...patch } : v)) }))
  }
  function removeVariant(idx) {
    setForm((prev) => ({ ...prev, variants: prev.variants.filter((_, i) => i !== idx) }))
  }

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (!form.name.trim()) throw new Error('Product name is required')
      if (!MENU_CATEGORIES.includes(form.category)) throw new Error('Please select a category')
      const cleanVars = cleanVariants(form.variants)
      const payload = {
        name: form.name.trim(),
        image: form.image || '',
        category: form.category,
        variants: cleanVars,
        available: form.available,
      }
      if (editingId) await api.put(`/products/${editingId}`, payload)
      else await api.post('/products', payload)
      setOpen(false)
      await load()
      flash(editingId ? 'Menu product updated.' : 'Menu product added.')
    } catch (err) { setError(err.message) }
    finally { setSaving(false) }
  }

  async function confirmRemove() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    setError('')
    try {
      await api.del(`/products/${deleteTarget._id}`)
      setDeleteTarget(null)
      await load()
      flash('Menu product moved to Archive. Past orders were preserved.')
    } catch (e) { setError(e.message) }
    finally { setDeleting(false) }
  }

  async function toggleAvailable(item) {
    try {
      await api.put(`/products/${item._id}`, { available: item.available === false })
      await load()
    } catch (e) { setError(e.message) }
  }

  function openVariantManager(item) {
    setVariantModal(item)
    setVariantForm({ variants: (item.variants || []).map((v) => ({ _id: v._id, name: v.name, price: v.price })) })
  }

  function updateManagerVariant(idx, patch) {
    setVariantForm((prev) => ({ ...prev, variants: prev.variants.map((v, i) => (i === idx ? { ...v, ...patch } : v)) }))
  }

  async function saveVariantManager(e) {
    e.preventDefault()
    if (!variantModal) return
    setSavingVariants(true)
    setError('')
    try {
      const variants = cleanVariants(variantForm.variants)
      await api.put(`/products/${variantModal._id}`, { variants })
      setVariantModal(null)
      await load()
      flash('Prices & variants updated.')
    } catch (err) { setError(err.message) }
    finally { setSavingVariants(false) }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Menu Management</h1>
          <p className="text-sm text-stone-500 mt-1">Manage menu products sold in POS (separate from raw material inventory)</p>
        </div>
        <button onClick={openAdd} className="px-4 py-2.5 rounded-lg bg-[#1f1410] text-amber-50 text-sm font-medium hover:bg-[#3a2720]">+ Add Product</button>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm flex justify-between"><span>{error}</span><button onClick={() => setError('')} className="font-bold">×</button></div>}
      {notice && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg text-sm">{notice}</div>}

      <div className="bg-white rounded-xl border border-stone-200 p-4 flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
        <div className="flex gap-2 flex-wrap">
          {categories.map((c) => (
            <button key={c} onClick={() => setCategory(c)} className={`px-3.5 py-2 rounded-full text-sm font-medium transition-colors ${category === c ? 'bg-[#1f1410] text-amber-50' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'}`}>{c}</button>
          ))}
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, category, or variant..." className="px-4 py-2 rounded-lg border border-stone-300 bg-stone-50 text-sm w-full lg:w-64" />
      </div>

      {loading ? <div className="py-16 text-center text-stone-500">Loading...</div> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((item) => {
            const variants = item.variants || []
            return (
              <div key={item._id} className={`bg-white rounded-xl border shadow-sm overflow-hidden flex flex-col ${item.available !== false ? 'border-stone-200' : 'border-stone-300 opacity-90'}`}>
                <div className="aspect-[4/3] bg-stone-100 overflow-hidden relative">
                  {item.image ? (
                    <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-amber-50 text-amber-700 font-bold text-3xl">{item.name.slice(0, 1)}</div>
                  )}
                  <button onClick={() => toggleAvailable(item)} title="Click to enable/disable"
                    className={`absolute top-2 right-2 text-[11px] px-2.5 py-1 rounded-full font-semibold shadow-sm ${item.available !== false ? 'bg-emerald-600 text-white' : 'bg-stone-600 text-white'}`}>
                    {item.available !== false ? 'Available' : 'Disabled'}
                  </button>
                </div>

                <div className="p-4 flex-1 flex flex-col">
                  <div className="text-xs text-amber-700 font-medium">{mapCategory(item.category)}</div>
                  <h3 className="font-semibold text-stone-800 mt-0.5 text-lg leading-tight">{item.name}</h3>

                  <div className="mt-3">
                    <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold mb-1.5">Available Variants</div>
                    {variants.length > 0 ? (
                      <div className="space-y-1.5">
                        {variants.map((v) => (
                          <div key={v._id || v.name} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-amber-50 border border-amber-100 text-xs text-amber-900">
                            <span className="truncate">{v.name}</span>
                            <span className="font-semibold shrink-0">{money(v.price)}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-stone-400">No variants configured</div>
                    )}
                  </div>

                  <div className="mt-auto pt-4 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button onClick={() => openEdit(item)} className="px-3 py-2 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-50">Edit</button>
                      <button onClick={() => openVariantManager(item)} className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium hover:bg-amber-100">Variants / Prices</button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button onClick={() => toggleAvailable(item)} className={`px-3 py-2 rounded-lg text-xs font-medium border ${item.available !== false ? 'border-stone-300 text-stone-600 hover:bg-stone-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'}`}>
                        {item.available !== false ? 'Disable' : 'Enable'}
                      </button>
                      <button onClick={() => setDeleteTarget(item)} className="px-3 py-2 rounded-lg border border-red-200 text-red-600 text-xs hover:bg-red-50">Delete</button>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
          {filtered.length === 0 && <div className="col-span-full py-14 text-center text-stone-500 bg-white rounded-xl border border-stone-200">No menu products found.</div>}
        </div>
      )}

      <Modal title={editingId ? 'Edit Menu Product' : 'Add Menu Product'} open={open} onClose={() => setOpen(false)} wide>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Product Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm" placeholder="e.g. Classic Coffee" />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Category *</label>
              <select required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white">
                <option value="">Select Category</option>
                {MENU_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-stone-700 mb-1">Product Image</label>
              <div className="flex gap-2">
                <input value={form.image.startsWith('data:') ? '' : form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder={form.image.startsWith('data:') ? 'Uploaded image attached' : 'https://... (or upload a file)'} className="flex-1 px-3 py-2 border border-stone-300 rounded-lg text-sm" />
                <label className="px-3 py-2 rounded-lg border border-stone-300 bg-stone-50 text-xs font-medium text-stone-700 cursor-pointer hover:bg-stone-100 flex items-center">
                  {uploadingImage ? 'Processing...' : 'Upload Image'}
                  <input type="file" accept="image/*" onChange={handleImageFile} disabled={uploadingImage} className="hidden" />
                </label>
              </div>
              {form.image && (
                <div className="mt-2 flex items-center gap-3">
                  <img src={form.image} alt="Preview" className="w-14 h-14 rounded-lg object-cover border border-stone-200" />
                  <button type="button" onClick={() => setForm({ ...form, image: '' })} className="text-xs text-red-600 hover:underline">Remove image</button>
                </div>
              )}
            </div>
          </div>

          {form.category ? (
            <div className="border border-stone-200 rounded-xl p-4 bg-stone-50/60">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <div>
                  <div className="text-sm font-semibold text-stone-800">{form.category} — Custom Variants &amp; Prices</div>
                  <div className="text-xs text-stone-500">Enter any custom variant name and its selling price. {CATEGORY_HINTS[form.category] || ''}</div>
                </div>
                <button type="button" onClick={addVariantToForm} className="text-xs px-3 py-1.5 rounded bg-[#1f1410] text-amber-50 hover:bg-[#3a2720]">+ Add Variant</button>
              </div>

              {form.variants.length === 0 ? (
                <div className="text-xs text-stone-400 py-3 text-center bg-white rounded-lg border border-dashed border-stone-200">At least one variant is required — click "+ Add Variant" to begin.</div>
              ) : (
                <div className="space-y-2 mt-3">
                  {form.variants.map((v, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input value={v.name} onChange={(e) => updateVariant(idx, { name: e.target.value })} placeholder="Variant name" className="col-span-6 px-3 py-2 bg-white border border-stone-300 rounded-lg text-sm" />
                      <div className="col-span-5 relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">Rs</span>
                        <input type="number" min="0.01" step="any" value={v.price} onChange={(e) => updateVariant(idx, { price: e.target.value })} placeholder="Selling price" className="w-full pl-9 pr-3 py-2 bg-white border border-stone-300 rounded-lg text-sm" />
                      </div>
                      <button type="button" onClick={() => removeVariant(idx)} className="col-span-1 text-red-500 hover:text-red-700 text-lg text-center">×</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/60 px-4 py-6 text-center text-xs text-stone-500">
              Select a category above to add custom variants and selling prices.
            </div>
          )}

          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input type="checkbox" checked={form.available} onChange={(e) => setForm({ ...form, available: e.target.checked })} />
            Availability Status: <span className="font-medium">{form.available ? 'Available (Enabled)' : 'Unavailable (Disabled)'}</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg border border-stone-300 text-sm">Cancel</button>
            <button disabled={saving} className="px-4 py-2 rounded-lg bg-[#1f1410] text-amber-50 text-sm font-medium disabled:opacity-50">{saving ? 'Saving...' : 'Save Product'}</button>
          </div>
        </form>
      </Modal>

      <Modal title={variantModal ? `Variants & Prices — ${variantModal.name}` : 'Variants & Prices'} open={!!variantModal} onClose={() => setVariantModal(null)}>
        <form onSubmit={saveVariantManager} className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-stone-700">Variants &amp; Selling Prices</label>
              <button type="button" onClick={() => setVariantForm({ ...variantForm, variants: [...variantForm.variants, { name: '', price: '' }] })} className="text-xs px-3 py-1.5 rounded bg-[#1f1410] text-amber-50">+ Add Variant</button>
            </div>
            <div className="space-y-2">
              {variantForm.variants.map((v, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input value={v.name} onChange={(e) => updateManagerVariant(idx, { name: e.target.value })} placeholder="Variant name" className="col-span-6 px-3 py-2 border border-stone-300 rounded-lg text-sm" />
                  <div className="col-span-5 relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">Rs</span>
                    <input type="number" min="0.01" step="any" value={v.price} onChange={(e) => updateManagerVariant(idx, { price: e.target.value })} placeholder="Selling price" className="w-full pl-9 pr-3 py-2 border border-stone-300 rounded-lg text-sm" />
                  </div>
                  <button type="button" onClick={() => setVariantForm({ ...variantForm, variants: variantForm.variants.filter((_, i) => i !== idx) })} className="col-span-1 text-red-500 text-lg text-center">×</button>
                </div>
              ))}
              {variantForm.variants.length === 0 && <p className="text-xs text-stone-400 py-3 text-center">At least one variant is required.</p>}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setVariantModal(null)} className="px-4 py-2 rounded-lg border border-stone-300 text-sm">Cancel</button>
            <button disabled={savingVariants} className="px-4 py-2 rounded-lg bg-[#1f1410] text-amber-50 text-sm font-medium disabled:opacity-50">{savingVariants ? 'Saving...' : 'Save Prices & Variants'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Move menu product to Archive?"
        message={deleteTarget ? `Move "${deleteTarget.name}" to Archive? It will no longer appear in the menu, but past orders are preserved. You can restore it or permanently delete it from Archive.` : ''}
        confirmText="Move to Archive"
        tone="danger"
        loading={deleting}
        onConfirm={confirmRemove}
        onCancel={() => { if (!deleting) setDeleteTarget(null) }}
      />
    </div>
  )
}
