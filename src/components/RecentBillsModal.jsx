import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, money, fmtDateTime, paymentLabel } from '../api';
import Modal from './Modal';
import OrderDetailModal from './OrderDetailModal';
import Icon from './Icons';

export default function RecentBillsModal({ open, onClose }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await api.get('/orders?limit=200');
      setOrders(list);
    } catch (err) {
      setError(err.message || 'Could not load recent bills');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  function handleClose() {
    setSelected(null);
    if (onClose) onClose();
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const st = o.status || 'paid';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        String(o.orderId || '').toLowerCase().includes(q) ||
        String(o.customerName || '').toLowerCase().includes(q) ||
        String(o.customerPhone || '').toLowerCase().includes(q)
      );
    });
  }, [orders, search, statusFilter]);

  function handleChanged(updated) {
    setOrders((prev) => prev.map((o) => (o._id === updated._id ? { ...o, ...updated } : o)));
    setSelected((prev) => (prev && prev._id === updated._id ? { ...prev, ...updated } : prev));
  }

  function handleDeleted(deleted) {
    setOrders((prev) => prev.filter((o) => o._id !== deleted._id));
    setSelected(null);
  }

  return (
    <>
      <Modal title="Recent Bills — Receipts & Reprints" open={open} onClose={handleClose} size="xl" zIndex={50}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px]">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"><Icon name="search" size={16} /></span>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Order ID, customer, phone..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              {[
                { key: 'all', label: 'All' },
                { key: 'paid', label: 'Paid' },
                { key: 'cancelled', label: 'Cancelled' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFilter(f.key)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    statusFilter === f.key ? 'bg-[#1f1410] text-white border-[#1f1410]' : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center gap-1.5"
            >
              <Icon name="refresh" size={14} />
              Refresh
            </button>
          </div>

          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-xl text-sm">{error}</div>}

          {loading ? (
            <div className="py-12 text-center text-sm text-stone-400">Loading recent bills...</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-stone-400 bg-stone-50 rounded-xl border border-dashed border-stone-200">
              {orders.length === 0 ? 'No bills have been created yet.' : 'No bills match this search/filter.'}
            </div>
          ) : (
            <div className="max-h-[58vh] overflow-y-auto divide-y divide-stone-100 border border-stone-200 rounded-xl">
              {filtered.map((o) => {
                const cancelled = o.status === 'cancelled';
                return (
                  <button
                    key={o._id}
                    type="button"
                    onClick={() => setSelected(o)}
                    className="w-full text-left px-4 py-3 hover:bg-amber-50/50 transition-colors flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-stone-900">{o.orderId || `#${String(o._id).slice(-6).toUpperCase()}`}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${cancelled ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                          {cancelled ? 'Cancelled' : 'Paid'}
                        </span>
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5">
                        {fmtDateTime(o.createdAt)} • {o.customerName || 'Walk-in Customer'} • {paymentLabel(o.paymentMethod)}
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className={`font-bold text-sm ${cancelled ? 'text-stone-400 line-through' : 'text-stone-900'}`}>{money(o.total)}</span>
                      <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2.5 py-1.5 rounded-lg">View / Print</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      <OrderDetailModal
        order={selected}
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        onChanged={handleChanged}
        onDeleted={handleDeleted}
        zIndex={75}
      />
    </>
  );
}
