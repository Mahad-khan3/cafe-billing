import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, money, fmtDateTime } from '../api';
import ConfirmDialog from '../components/ConfirmDialog';
import Icon from '../components/Icons';

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'orders', label: 'Sales & Bills' },
  { key: 'products', label: 'Menu Products' },
  { key: 'inventory', label: 'Stock Items' },
  { key: 'customers', label: 'Customers' },
  { key: 'expenses', label: 'Expenses' },
];

export default function Archive() {
  const [data, setData] = useState({ items: [], counts: {}, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/archive');
      setData(res);
    } catch (err) {
      setError(err.message || 'Could not load archive');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.items || []).filter((item) => {
      if (tab !== 'all' && item.type !== tab) return false;
      if (!q) return true;
      return [item.title, item.subtitle, item.meta, item.typeLabel]
        .filter(Boolean)
        .some((s) => String(s).toLowerCase().includes(q));
    });
  }, [data.items, tab, search]);

  async function handleRestore(item) {
    if (busyId) return;
    setBusyId(`${item.type}:${item._id}`);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/archive/restore', { type: item.type, id: item._id });
      setNotice(res.message || 'Restored successfully.');
      await load();
    } catch (err) {
      setError(err.message || 'Could not restore item');
    } finally {
      setBusyId('');
    }
  }

  async function handlePermanentDelete() {
    if (!deleteTarget || busyId) return;
    setBusyId(`${deleteTarget.type}:${deleteTarget._id}`);
    setError('');
    setNotice('');
    try {
      const res = await api.del(`/archive/${deleteTarget.type}/${deleteTarget._id}`);
      setNotice(res.message || 'Permanently deleted from the database.');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err.message || 'Could not permanently delete item');
      setDeleteTarget(null);
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Archive</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Deleted sales, menus, stock, customers and expenses stay here until permanently removed from the database.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center gap-1.5"
        >
          <Icon name="refresh" size={14} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-500 text-lg leading-none px-2">×</button>
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-lg text-sm flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-emerald-600 text-lg leading-none px-2">×</button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-stone-200 shadow-sm p-3 space-y-3">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => {
            const count = t.key === 'all' ? (data.total || 0) : (data.counts?.[t.key] || 0);
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-[#1f1410] text-amber-50 border-[#1f1410]'
                    : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                }`}
              >
                {t.label} <span className={active ? 'text-amber-300' : 'text-stone-400'}>({count})</span>
              </button>
            );
          })}
        </div>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"><Icon name="search" size={16} /></span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search archived records..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-sm text-stone-400">Loading archive...</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-stone-400">
            {(data.total || 0) === 0
              ? 'Archive is empty. Deleted records will appear here before permanent deletion.'
              : 'No archived records match this filter.'}
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {filtered.map((item) => {
              const key = `${item.type}:${item._id}`;
              const busy = busyId === key;
              return (
                <div key={key} className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-stone-50/60">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-bold uppercase tracking-wide">
                        {item.typeLabel}
                      </span>
                      <span className="font-semibold text-sm text-stone-900">{item.title}</span>
                      {item.amount !== null && item.amount !== undefined && (
                        <span className="font-bold text-sm text-stone-900">{money(item.amount)}</span>
                      )}
                    </div>
                    {item.subtitle && (
                      <div className="text-xs text-stone-500 mt-1 truncate" title={item.subtitle}>{item.subtitle}</div>
                    )}
                    <div className="text-[11px] text-stone-400 mt-1">
                      {[item.meta, item.archivedAt ? `Archived: ${fmtDateTime(item.archivedAt)}` : '']
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRestore(item)}
                      disabled={Boolean(busyId)}
                      className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 disabled:opacity-50"
                    >
                      {busy ? 'Working...' : 'Restore'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      disabled={Boolean(busyId)}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 disabled:opacity-50 flex items-center gap-1.5"
                    >
                      <Icon name="trash" size={13} />
                      Delete Permanently
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete permanently from database?"
        message={deleteTarget
          ? `"${deleteTarget.title}" (${deleteTarget.typeLabel}) will be permanently erased from the database. This cannot be undone.`
          : ''}
        confirmText="Delete Permanently"
        cancelText="Keep in Archive"
        tone="danger"
        loading={Boolean(busyId)}
        onConfirm={handlePermanentDelete}
        onCancel={() => { if (!busyId) setDeleteTarget(null); }}
      />
    </div>
  );
}
