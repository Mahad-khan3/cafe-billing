import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, money, fmtDate, fmtDateTime, paymentLabel, toInputDate } from '../api';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import OrderDetailModal from '../components/OrderDetailModal';
import Icon from '../components/Icons';

export default function Customers() {
  const [pageTab, setPageTab] = useState('customers');
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('recent');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '' });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [detailCustomer, setDetailCustomer] = useState(null);
  const [history, setHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [salesOrders, setSalesOrders] = useState([]);
  const [todaySummary, setTodaySummary] = useState({ todayTotal: 0, todayOrders: 0 });
  const [salesLoading, setSalesLoading] = useState(false);
  const [salesPeriod, setSalesPeriod] = useState('today');
  const [salesStatus, setSalesStatus] = useState('all');
  const [salesSearch, setSalesSearch] = useState('');

  const loadSales = useCallback(async () => {
    setSalesLoading(true);
    try {
      const [orders, summary] = await Promise.all([
        api.get('/orders?limit=500'),
        api.get('/orders/stats/summary'),
      ]);
      setSalesOrders(Array.isArray(orders) ? orders : []);
      setTodaySummary(summary || { todayTotal: 0, todayOrders: 0 });
    } catch (err) {
      setError(err.message || 'Failed to load sales history');
    } finally {
      setSalesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (pageTab === 'sales') loadSales();
  }, [pageTab, loadSales]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await api.get('/customers');
      setCustomers(list);
    } catch (err) {
      setError(err.message || 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4500);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter(
      (c) => !q || String(c.name || '').toLowerCase().includes(q) || String(c.phone || '').includes(q)
    );
    const sorted = [...list];
    if (sortBy === 'spending') sorted.sort((a, b) => (b.totalSpending || 0) - (a.totalSpending || 0));
    else if (sortBy === 'orders') sorted.sort((a, b) => (b.totalOrders || 0) - (a.totalOrders || 0));
    else if (sortBy === 'name') sorted.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    else sorted.sort((a, b) => new Date(b.registrationDate || b.createdAt || 0) - new Date(a.registrationDate || a.createdAt || 0));
    return sorted;
  }, [customers, search, sortBy]);

  const totals = useMemo(
    () => ({
      count: customers.length,
      paidOrders: customers.reduce((s, c) => s + Number(c.totalOrders || 0), 0),
      spending: customers.reduce((s, c) => s + Number(c.totalSpending || 0), 0),
    }),
    [customers]
  );

  function openAdd() {
    setEditing(null);
    setForm({ name: '', phone: '' });
    setFormError('');
    setFormOpen(true);
  }

  function openEdit(c) {
    setEditing(c);
    setForm({ name: c.name || '', phone: c.phone || '' });
    setFormError('');
    setFormOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.name.trim()) return setFormError('Customer name is required');
    setSaving(true);
    setFormError('');
    try {
      const payload = { name: form.name.trim(), phone: form.phone.trim() };
      const saved = editing
        ? await api.put(`/customers/${editing._id}`, payload)
        : await api.post('/customers', payload);
      setFormOpen(false);
      await load();
      if (detailCustomer && editing && String(detailCustomer._id) === String(editing._id)) {
        openHistory(saved);
      }
      flash(editing ? `Updated ${saved.name}'s details.` : `Customer ${saved.name} registered.`);
    } catch (err) {
      setFormError(err.message || 'Could not save customer');
    } finally {
      setSaving(false);
    }
  }

  async function openHistory(c) {
    setDetailCustomer(c);
    setHistory(null);
    setHistoryFilter('all');
    setHistoryLoading(true);
    try {
      const res = await api.get(`/customers/${c._id}/history`);
      setHistory(res);
      setDetailCustomer(res.customer);
    } catch (err) {
      setError(err.message || 'Could not load customer history');
      setDetailCustomer(null);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function refreshOpenHistory(customerId) {
    if (!customerId) return;
    try {
      const res = await api.get(`/customers/${customerId}/history`);
      setHistory(res);
      setDetailCustomer(res.customer);
    } catch {
      // customer may have been deleted
    }
  }

  function requestDelete(c) {
    setDeleteTarget(c);
  }

  async function performDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await api.del(`/customers/${deleteTarget._id}`);
      setDeleteTarget(null);
      if (detailCustomer && String(detailCustomer._id) === String(deleteTarget._id)) {
        setDetailCustomer(null);
        setHistory(null);
      }
      await load();
      flash(res.message || 'Customer moved to Archive.');
    } catch (err) {
      setError(err.message || 'Could not archive customer');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const historyOrders = useMemo(() => {
    const all = history?.orders || [];
    if (historyFilter === 'paid') return all.filter((o) => (o.status || 'paid') === 'paid');
    if (historyFilter === 'cancelled') return all.filter((o) => o.status === 'cancelled');
    return all;
  }, [history, historyFilter]);

  const todayKey = toInputDate(new Date());
  const salesStats = useMemo(() => {
    const todayRows = salesOrders.filter((o) => toInputDate(new Date(o.createdAt)) === todayKey);
    const todayRefunds = todayRows.reduce((s, o) => s + Number(o.refundAmount || 0), 0);
    const allNet = salesOrders
      .filter((o) => (o.status || 'paid') === 'paid')
      .reduce((s, o) => s + Math.max(0, Number(o.total || 0) - Number(o.refundAmount || 0)), 0);
    return {
      todayOrders: todayRows.length,
      todayRefunds,
      todayNet: Number(todaySummary.todayTotal || 0),
      todayPaid: Number(todaySummary.todayOrders || 0),
      allNet,
      allCount: salesOrders.length,
    };
  }, [salesOrders, todaySummary, todayKey]);

  const visibleSales = useMemo(() => {
    const q = salesSearch.trim().toLowerCase();
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setHours(0, 0, 0, 0);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    return salesOrders.filter((o) => {
      const created = new Date(o.createdAt);
      if (salesPeriod === 'today' && toInputDate(created) !== todayKey) return false;
      if (salesPeriod === '7days' && created < sevenDaysAgo) return false;
      const cancelled = o.status === 'cancelled';
      const refund = Number(o.refundAmount || 0);
      if (salesStatus === 'paid' && (cancelled || refund > 0)) return false;
      if (salesStatus === 'refunded' && (cancelled || refund <= 0)) return false;
      if (salesStatus === 'cancelled' && !cancelled) return false;
      if (!q) return true;
      return [
        o.orderId,
        o.customerName,
        o.customerPhone,
        paymentLabel(o.paymentMethod),
        (o.items || []).map((it) => `${it.name}${it.variant ? ` (${it.variant})` : ''}`).join(' '),
      ]
        .filter(Boolean)
        .some((s) => String(s).toLowerCase().includes(q));
    });
  }, [salesOrders, salesPeriod, salesStatus, salesSearch, todayKey]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Customer Management</h1>
          <p className="text-sm text-stone-500 mt-1">
            {pageTab === 'sales'
              ? 'All invoices and sales history — view, return items, refund payments, and check daily totals.'
              : 'Customer directory, paid order totals, and complete order history. Walk-in customers never need registration.'}
          </p>
        </div>
        {pageTab === 'sales' ? (
          <button
            type="button"
            onClick={loadSales}
            disabled={salesLoading}
            className="px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-700 text-sm font-semibold hover:bg-stone-50 flex items-center justify-center gap-2"
          >
            <Icon name="refresh" size={16} />
            Refresh Sales
          </button>
        ) : (
          <button
            type="button"
            onClick={openAdd}
            className="px-4 py-2.5 rounded-xl bg-[#1f1915] text-white text-sm font-semibold hover:bg-[#34241d] flex items-center justify-center gap-2"
          >
            <Icon name="plus" size={16} />
            Add Customer
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { k: 'customers', l: 'Customers', icon: 'customers' },
          { k: 'sales', l: 'Sales / Invoices', icon: 'receipt' },
        ].map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setPageTab(t.k)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-2 ${
              pageTab === t.k
                ? 'bg-[#1f1915] text-white border-[#1f1915]'
                : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
            }`}
          >
            <Icon name={t.icon} size={15} />
            {t.l}
          </button>
        ))}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="font-bold px-1">x</button>
        </div>
      )}
      {notice && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm">{notice}</div>}

      {pageTab === 'customers' ? (
        <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm">
          <div className="text-xs text-stone-500">Registered Customers</div>
          <div className="text-2xl font-bold text-stone-900 mt-1">{totals.count}</div>
        </div>
        <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm">
          <div className="text-xs text-stone-500">Completed Paid Orders (Linked Customers)</div>
          <div className="text-2xl font-bold text-stone-900 mt-1">{totals.paidOrders}</div>
        </div>
        <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm">
          <div className="text-xs text-stone-500">Total Paid Sales from Customers</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{money(totals.spending)}</div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-stone-200 p-4 flex flex-col md:flex-row gap-3 md:items-center md:justify-between shadow-sm">
        <div className="relative flex-1 max-w-md">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"><Icon name="search" size={16} /></span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name or phone..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-amber-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-stone-500 font-medium">Sort:</label>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-xs bg-white font-medium text-stone-700">
            <option value="recent">Newest Registered</option>
            <option value="spending">Highest Spending</option>
            <option value="orders">Most Paid Orders</option>
            <option value="name">Name (A-Z)</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-stone-500">Loading customers...</div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-xl border border-stone-200 text-stone-500 text-sm">
          {customers.length === 0 ? 'No customers registered yet. Walk-in sales work without registration.' : 'No customers match your search.'}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead>
                <tr className="bg-stone-50 text-left text-xs text-stone-500 border-b border-stone-200">
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-4 font-semibold">Phone</th>
                  <th className="py-3 px-4 font-semibold">Registered</th>
                  <th className="py-3 px-4 font-semibold text-right">Paid Orders</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Paid Spending</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filtered.map((c) => (
                  <tr key={c._id} className="hover:bg-amber-50/40 transition-colors">
                    <td className="py-3 px-4">
                      <button type="button" onClick={() => openHistory(c)} className="font-semibold text-stone-900 hover:text-amber-700 text-left">
                        {c.name}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-stone-600">{c.phone || <span className="text-stone-400 text-xs">—</span>}</td>
                    <td className="py-3 px-4 text-xs text-stone-500">{fmtDate(c.registrationDate || c.createdAt)}</td>
                    <td className="py-3 px-4 text-right font-semibold text-stone-800">{c.totalOrders || 0}</td>
                    <td className="py-3 px-4 text-right font-bold text-stone-900">{money(c.totalSpending || 0)}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => openHistory(c)} className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 border border-amber-100">
                          History
                        </button>
                        <button type="button" onClick={() => openEdit(c)} className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50">
                          Edit
                        </button>
                        <button type="button" onClick={() => requestDelete(c)} className="px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50">
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

        </>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-4 shadow-sm">
              <div className="text-xs text-emerald-800">Today's Net Sales</div>
              <div className="text-2xl font-bold text-emerald-900 mt-1">{money(salesStats.todayNet)}</div>
              <div className="text-[11px] text-emerald-700 mt-0.5">After refunds • {todayKey}</div>
            </div>
            <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm">
              <div className="text-xs text-stone-500">Today's Paid Invoices</div>
              <div className="text-2xl font-bold text-stone-900 mt-1">{salesStats.todayPaid}</div>
              <div className="text-[11px] text-stone-400 mt-0.5">{salesStats.todayOrders} total invoice(s) created today</div>
            </div>
            <div className="bg-amber-50 rounded-xl border border-amber-200 p-4 shadow-sm">
              <div className="text-xs text-amber-800">Today's Refunds</div>
              <div className="text-2xl font-bold text-amber-900 mt-1">{money(salesStats.todayRefunds)}</div>
              <div className="text-[11px] text-amber-700 mt-0.5">Payment returned today</div>
            </div>
            <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm">
              <div className="text-xs text-stone-500">All-Time Net Sales</div>
              <div className="text-2xl font-bold text-stone-900 mt-1">{money(salesStats.allNet)}</div>
              <div className="text-[11px] text-stone-400 mt-0.5">{salesStats.allCount} invoice(s) on record</div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-stone-200 p-4 flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between shadow-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { k: 'today', l: "Today's Sales" },
                { k: '7days', l: 'Last 7 Days' },
                { k: 'all', l: 'All Invoices' },
              ].map((p) => (
                <button
                  key={p.k}
                  type="button"
                  onClick={() => setSalesPeriod(p.k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${salesPeriod === p.k ? 'bg-[#1f1915] text-white border-[#1f1915]' : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'}`}
                >
                  {p.l}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"><Icon name="search" size={16} /></span>
                <input
                  type="text"
                  value={salesSearch}
                  onChange={(e) => setSalesSearch(e.target.value)}
                  placeholder="Search invoice ID, customer, item..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-500"
                />
              </div>
              <select
                value={salesStatus}
                onChange={(e) => setSalesStatus(e.target.value)}
                className="px-3 py-2 rounded-lg border border-stone-300 text-xs bg-white font-medium text-stone-700"
              >
                <option value="all">All Status</option>
                <option value="paid">Paid (No Refund)</option>
                <option value="refunded">Refunded / Returned</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          {salesLoading ? (
            <div className="py-16 text-center text-stone-500 bg-white rounded-xl border border-stone-200">Loading sales history...</div>
          ) : visibleSales.length === 0 ? (
            <div className="py-16 text-center text-stone-500 bg-white rounded-xl border border-stone-200 text-sm">
              No invoices found for this filter.
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[880px]">
                  <thead>
                    <tr className="bg-stone-50 text-left text-xs text-stone-500 border-b border-stone-200">
                      <th className="py-3 px-4 font-semibold">Invoice</th>
                      <th className="py-3 px-4 font-semibold">Date & Time</th>
                      <th className="py-3 px-4 font-semibold">Customer</th>
                      <th className="py-3 px-4 font-semibold">Items</th>
                      <th className="py-3 px-4 font-semibold">Payment</th>
                      <th className="py-3 px-4 font-semibold text-right">Total</th>
                      <th className="py-3 px-4 font-semibold text-right">Refund</th>
                      <th className="py-3 px-4 font-semibold text-right">Net</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {visibleSales.map((o) => {
                      const cancelled = o.status === 'cancelled';
                      const refund = Number(o.refundAmount || 0);
                      const total = Number(o.total || 0);
                      const net = Math.max(0, total - refund);
                      const canRefund = !cancelled && net > 0;
                      return (
                        <tr key={o._id} className="hover:bg-amber-50/40 transition-colors">
                          <td className="py-3 px-4 font-semibold text-xs text-stone-900">{o.orderId || `#${String(o._id).slice(-6).toUpperCase()}`}</td>
                          <td className="py-3 px-4 text-xs text-stone-500">{fmtDateTime(o.createdAt)}</td>
                          <td className="py-3 px-4 text-xs text-stone-700">
                            <div className="font-medium">{o.customerName || 'Walk-in Customer'}</div>
                            {o.customerPhone && <div className="text-[11px] text-stone-400">{o.customerPhone}</div>}
                          </td>
                          <td className="py-3 px-4 text-xs text-stone-600 max-w-[240px] truncate" title={(o.items || []).map((it) => `${it.name}${it.variant ? ` (${it.variant})` : ''} x${it.qty}`).join(', ')}>
                            {(o.items || []).map((it) => `${it.name}${it.variant ? ` (${it.variant})` : ''} x${it.qty}`).join(', ')}
                          </td>
                          <td className="py-3 px-4 text-xs text-stone-600">{paymentLabel(o.paymentMethod)}</td>
                          <td className="py-3 px-4 text-right font-semibold text-stone-900">{money(total)}</td>
                          <td className="py-3 px-4 text-right text-xs font-semibold text-red-600">{refund > 0 ? `-${money(refund)}` : <span className="text-stone-300">—</span>}</td>
                          <td className="py-3 px-4 text-right font-bold text-stone-900">{money(net)}</td>
                          <td className="py-3 px-4">
                            {cancelled ? (
                              <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">Cancelled</span>
                            ) : refund >= total && total > 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">Refunded</span>
                            ) : refund > 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">Partial Refund</span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">Paid</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button type="button" onClick={() => setSelectedOrder(o)} className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 border border-amber-100">
                                View Invoice
                              </button>
                              {canRefund && (
                                <button type="button" onClick={() => setSelectedOrder(o)} className="px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-800 text-xs font-semibold hover:bg-amber-100">
                                  Return
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <Modal title={editing ? 'Edit Customer' : 'Register Customer'} open={formOpen} onClose={() => !saving && setFormOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-sm">{formError}</div>}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Full Name *</label>
            <input
              required
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Ali Raza"
              className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Phone Number</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="e.g. 0300-1234567 (optional)"
              className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm"
            />
            <p className="text-[11px] text-stone-500 mt-1">If provided, phone numbers must be unique. Walk-in orders do not require a customer record.</p>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
            <button type="button" onClick={() => setFormOpen(false)} disabled={saving} className="px-4 py-2 rounded-xl border border-stone-300 text-sm text-stone-700 hover:bg-stone-50">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#1f1915] text-white text-sm font-semibold hover:bg-[#34241d] disabled:opacity-50">
              {saving ? 'Saving...' : editing ? 'Update Customer' : 'Create Customer'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        title={detailCustomer ? `${detailCustomer.name} — Profile & History` : 'Customer Profile'}
        open={Boolean(detailCustomer)}
        onClose={() => { setDetailCustomer(null); setHistory(null); }}
        size="xxl"
      >
        {historyLoading ? (
          <div className="py-14 text-center text-stone-400 text-sm">Loading customer order history...</div>
        ) : detailCustomer && history ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5">
                <div className="text-[11px] text-stone-500">Phone Number</div>
                <div className="font-semibold text-stone-900 mt-0.5">{detailCustomer.phone || 'Not provided'}</div>
              </div>
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5">
                <div className="text-[11px] text-stone-500">Registration Date</div>
                <div className="font-semibold text-stone-900 mt-0.5">{fmtDate(history.registrationDate || detailCustomer.createdAt)}</div>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
                <div className="text-[11px] text-emerald-700">Total Paid Orders</div>
                <div className="font-bold text-emerald-900 text-xl mt-0.5">{history.totalOrders}</div>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
                <div className="text-[11px] text-emerald-700">Total Paid Spending</div>
                <div className="font-bold text-emerald-900 text-xl mt-0.5">{money(history.totalSpending)}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { k: 'all', l: `All Orders (${(history.orders || []).length})` },
                  { k: 'paid', l: `Paid (${history.totalOrders})` },
                  { k: 'cancelled', l: `Cancelled (${(history.orders || []).filter((o) => o.status === 'cancelled').length})` },
                ].map((f) => (
                  <button
                    key={f.k}
                    type="button"
                    onClick={() => setHistoryFilter(f.k)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${historyFilter === f.k ? 'bg-[#1f1915] text-white border-[#1f1915]' : 'bg-white text-stone-600 border-stone-200'}`}
                  >
                    {f.l}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => openEdit(detailCustomer)} className="px-3.5 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50">
                  Edit Details
                </button>
                <button type="button" onClick={() => requestDelete(detailCustomer)} className="px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100">
                  Delete Customer
                </button>
              </div>
            </div>

            <p className="text-[11px] text-stone-500 -mt-2">
              Only Paid orders count toward Total Orders and Total Paid Spending. Cancelled orders remain visible below for audit history and never count as revenue.
            </p>

            {historyOrders.length === 0 ? (
              <div className="py-10 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200 text-sm text-stone-400">
                No orders in this view for this customer.
              </div>
            ) : (
              <div className="border border-stone-200 rounded-xl overflow-hidden divide-y divide-stone-100 max-h-[45vh] overflow-y-auto">
                {historyOrders.map((o) => {
                  const cancelled = o.status === 'cancelled';
                  const refund = Number(o.refundAmount || 0);
                  const total = Number(o.total || 0);
                  const refundedLabel = cancelled
                    ? 'Cancelled'
                    : refund >= total && total > 0
                      ? 'Refunded'
                      : refund > 0
                        ? 'Partial Refund'
                        : 'Paid';
                  return (
                    <button
                      key={o._id}
                      type="button"
                      onClick={() => setSelectedOrder(o)}
                      className="w-full text-left px-4 py-3 hover:bg-amber-50/50 transition-colors flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-xs text-stone-900">{o.orderId || `#${String(o._id).slice(-6).toUpperCase()}`}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${cancelled || refund >= total ? 'bg-red-100 text-red-700' : refund > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>
                            {refundedLabel}
                          </span>
                        </div>
                        <div className="text-xs text-stone-500 mt-1">
                          {fmtDateTime(o.createdAt)} • {paymentLabel(o.paymentMethod)} • {(o.items || []).map((it) => `${it.name}${it.variant ? ` (${it.variant})` : ''} x${it.qty}`).join(', ')}
                        </div>
                        {cancelled && o.cancellationReason ? <div className="text-[11px] text-red-600 mt-0.5">Reason: {o.cancellationReason}</div> : null}
                        {refund > 0 ? <div className="text-[11px] text-amber-700 mt-0.5">Refunded: {money(refund)} • Net paid: {money(Math.max(0, total - refund))}</div> : null}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`font-bold text-sm ${cancelled ? 'text-stone-400 line-through' : 'text-stone-900'}`}>{money(cancelled ? total : Math.max(0, total - refund))}</span>
                        <span className="text-[11px] font-semibold text-amber-700">Receipt</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      <OrderDetailModal
        order={selectedOrder}
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        onChanged={(updated) => {
          setSelectedOrder(updated);
          if (detailCustomer) refreshOpenHistory(detailCustomer._id);
          load();
          if (pageTab === 'sales') loadSales();
        }}
        onDeleted={() => {
          setSelectedOrder(null);
          if (detailCustomer) refreshOpenHistory(detailCustomer._id);
          load();
          if (pageTab === 'sales') loadSales();
        }}
        zIndex={75}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Move customer to Archive?"
        message={deleteTarget ? `Move "${deleteTarget.name}" to Archive? Past orders and receipt history are preserved. You can restore the customer or permanently delete them from Archive.` : ''}
        confirmText="Move to Archive"
        cancelText="Keep Customer"
        tone="danger"
        loading={deleting}
        onConfirm={performDelete}
        onCancel={() => { if (!deleting) setDeleteTarget(null); }}
      />
    </div>
  );
}
