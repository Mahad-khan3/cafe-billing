import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, money, fmtDate, toInputDate, paymentLabel } from '../api';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';

const EXPENSE_CATEGORIES = [
  'Shop Rent',
  'Electricity Bill',
  'Gas Bill',
  'Employee Salaries',
  'Internet Bill',
  'Maintenance',
  'Other Monthly Expenses',
];

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'online', label: 'Online Payment' },
];

function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-PK', { month: 'long', year: 'numeric' });
}

function defaultPaymentDate(month) {
  const today = toInputDate(new Date());
  return today.slice(0, 7) === month ? today : `${month}-01`;
}

function emptyForm(month) {
  return {
    title: '',
    category: 'Shop Rent',
    amount: '',
    expenseMonth: month,
    paymentDate: defaultPaymentDate(month),
    paymentStatus: 'Unpaid',
    paymentMethod: 'cash',
    description: '',
  };
}

export default function Expenses() {
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() => emptyForm(currentMonthKey()));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async (month) => {
    setLoading(true);
    setError('');
    try {
      const [list, sum] = await Promise.all([
        api.get(`/expenses?month=${encodeURIComponent(month)}`),
        api.get(`/expenses/summary?month=${encodeURIComponent(month)}`),
      ]);
      setExpenses(list);
      setSummary(sum);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(selectedMonth);
  }, [selectedMonth, loadData]);

  function openAddModal() {
    setEditingId(null);
    setForm(emptyForm(selectedMonth));
    setFormError('');
    setModalOpen(true);
  }

  function openEditModal(exp) {
    setEditingId(exp._id);
    setForm({
      title: exp.title || '',
      category: exp.category || 'Other Monthly Expenses',
      amount: String(exp.amount ?? ''),
      expenseMonth: exp.expenseMonth || selectedMonth,
      paymentDate: exp.paymentDate || exp.date ? toInputDate(exp.paymentDate || exp.date) : toInputDate(new Date()),
      paymentStatus: exp.paymentStatus === 'Paid' ? 'Paid' : 'Unpaid',
      paymentMethod: exp.paymentMethod || 'cash',
      description: exp.description || exp.note || '',
    });
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    const cleanTitle = form.title.trim();
    const cleanCat = form.category.trim();
    const amount = Number(form.amount);

    if (!cleanTitle) return setFormError('Expense title is required');
    if (!cleanCat) return setFormError('Expense category is required');
    if (!(amount > 0) || form.amount === '') return setFormError('Enter a valid amount greater than 0');
    if (!/^\d{4}-\d{2}$/.test(form.expenseMonth)) return setFormError('Select a valid Expense Month');

    const dupLocal = expenses.find(
      (x) =>
        x._id !== editingId &&
        (x.expenseMonth || selectedMonth) === form.expenseMonth &&
        String(x.title || '').trim().toLowerCase() === cleanTitle.toLowerCase()
    );
    if (dupLocal) {
      return setFormError(`Duplicate expense: "${cleanTitle}" is already recorded for ${form.expenseMonth}. Edit the existing entry instead.`);
    }

    setSaving(true);
    try {
      const payload = { ...form, title: cleanTitle, category: cleanCat, amount };
      if (editingId) {
        await api.put(`/expenses/${editingId}`, payload);
      } else {
        await api.post('/expenses', payload);
      }
      setModalOpen(false);
      if (form.expenseMonth !== selectedMonth) {
        setSelectedMonth(form.expenseMonth);
      } else {
        await loadData(selectedMonth);
      }
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(exp, status) {
    setError('');
    try {
      await api.patch(`/expenses/${exp._id}/status`, {
        paymentStatus: status,
        paymentMethod: exp.paymentMethod || 'cash',
      });
      await loadData(selectedMonth);
    } catch (err) {
      setError(err.message);
    }
  }

  function handleDelete(exp) {
    setDeleteTarget(exp);
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setError('');
    try {
      await api.del(`/expenses/${deleteTarget._id}`);
      setDeleteTarget(null);
      await loadData(selectedMonth);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  const isCurrentMonth = selectedMonth === currentMonthKey();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Monthly Expense Management</h1>
          <p className="text-sm text-stone-500 mt-1">Monthly accounting records. Nothing is auto-marked paid; history is never deleted.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/reports"
            className="px-4 py-2 rounded-lg border border-stone-300 bg-white text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            View Historical Reports
          </Link>
          <button
            onClick={openAddModal}
            className="px-4 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700"
          >
            + Add Expense
          </button>
        </div>
      </div>

      {/* Month Selector Bar */}
      <div className="bg-white rounded-xl border border-stone-200 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
            className="px-3 py-2 rounded-lg border border-stone-300 text-sm hover:bg-stone-50"
          >
            ← Prev
          </button>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
            className="px-3 py-2 rounded-lg border border-stone-300 text-sm font-medium"
          />
          <button
            onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
            className="px-3 py-2 rounded-lg border border-stone-300 text-sm hover:bg-stone-50"
          >
            Next →
          </button>
          {!isCurrentMonth && (
            <button
              onClick={() => setSelectedMonth(currentMonthKey())}
              className="px-3 py-2 rounded-lg bg-amber-50 text-amber-800 text-sm font-medium hover:bg-amber-100"
            >
              Back to Current Month
            </button>
          )}
        </div>
        <div className="text-sm">
          <span className="text-stone-500">Showing:</span>{' '}
          <span className="font-semibold text-stone-800">{formatMonthLabel(selectedMonth)}</span>
          {isCurrentMonth ? (
            <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-medium">Current Month</span>
          ) : (
            <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 font-medium">Previous Month (Saved)</span>
          )}
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-stone-200 shadow-sm p-4">
          <div className="text-xs text-stone-500 font-medium">Total Monthly Expenses</div>
          <div className="text-2xl font-bold text-stone-900 mt-1">{money(summary?.totalAmount || 0)}</div>
          <div className="text-[11px] text-stone-400 mt-1">Paid + unpaid entries ({summary?.count || 0})</div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 shadow-sm p-4">
          <div className="text-xs text-emerald-700 font-medium">Paid Expenses Total</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{money(summary?.paidAmount || 0)}</div>
          <div className="text-[11px] text-emerald-600 mt-1">Included in net profit</div>
        </div>
        <div className="bg-white rounded-xl border border-amber-200 shadow-sm p-4">
          <div className="text-xs text-amber-700 font-medium">Unpaid / Pending Total</div>
          <div className="text-2xl font-bold text-amber-700 mt-1">{money(summary?.unpaidAmount || 0)}</div>
          <div className="text-[11px] text-amber-600 mt-1">Excluded from net profit</div>
        </div>
      </div>

      <div className="bg-amber-50/70 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 leading-relaxed">
        Only Paid expenses reduce Monthly Net Profit; Unpaid expenses are shown separately. COGS covers tracked packaging items only — raw materials are not auto-tracked. Full report:{' '}
        <Link to="/reports" className="font-semibold underline text-amber-800">Reports &amp; Sales</Link>.
      </div>

      {/* Expenses Table */}
      <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-200 flex items-center justify-between bg-stone-50/70">
          <h2 className="font-semibold text-stone-800 text-sm">Expenses for {formatMonthLabel(selectedMonth)}</h2>
          <button onClick={() => loadData(selectedMonth)} className="text-xs text-amber-700 hover:underline font-medium">
            Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-stone-500 border-b border-stone-200 bg-white text-xs">
                <th className="py-3 px-4 font-medium">Title / Category</th>
                <th className="py-3 px-4 font-medium">Payment Date</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Method</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-stone-400">
                    Loading expenses...
                  </td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-stone-400">
                    No expenses recorded for {formatMonthLabel(selectedMonth)} yet.
                  </td>
                </tr>
              ) : (
                expenses.map((exp) => {
                  const paid = exp.paymentStatus === 'Paid';
                  return (
                    <tr key={exp._id} className="border-b border-stone-100 last:border-0 hover:bg-amber-50/20">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-stone-800">{exp.title}</div>
                        <div className="text-xs text-stone-500">{exp.category}</div>
                        {(exp.description || exp.note) && (
                          <div className="text-xs text-stone-400 mt-0.5 max-w-xs truncate" title={exp.description || exp.note}>
                            {exp.description || exp.note}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-stone-600">{fmtDate(exp.paymentDate || exp.date)}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                            paid ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {paid ? 'Paid' : 'Unpaid'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-stone-600 text-xs">{paymentLabel(exp.paymentMethod)}</td>
                      <td className="py-3 px-4 text-right font-bold text-stone-800">{money(exp.amount)}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          {paid ? (
                            <button
                              onClick={() => changeStatus(exp, 'Unpaid')}
                              className="px-2.5 py-1 rounded-md border border-stone-200 text-xs text-stone-600 hover:bg-stone-50"
                              title="Mark as Unpaid"
                            >
                              Mark Unpaid
                            </button>
                          ) : (
                            <button
                              onClick={() => changeStatus(exp, 'Paid')}
                              className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                            >
                              Mark as Paid
                            </button>
                          )}
                          <button
                            onClick={() => openEditModal(exp)}
                            className="px-2.5 py-1 rounded-md border border-stone-300 text-xs text-stone-700 hover:bg-stone-50"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(exp)}
                            className="px-2.5 py-1 rounded-md border border-red-200 text-xs text-red-600 hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Expense Modal */}
      <Modal title={editingId ? 'Edit Expense' : 'Add Monthly Expense'} open={modalOpen} onClose={() => setModalOpen(false)} wide>
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2.5 rounded-lg text-sm">{formError}</div>}

          <div className="bg-stone-50 rounded-lg p-3">
            <div className="text-xs font-medium text-stone-600 mb-2">Quick Fill by Category</div>
            <div className="flex flex-wrap gap-1.5">
              {EXPENSE_CATEGORIES.map((cat) => (
                <button
                  type="button"
                  key={cat}
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      category: cat,
                      title: f.title.trim() === '' || EXPENSE_CATEGORIES.includes(f.title.trim()) ? cat : f.title,
                    }))
                  }
                  className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                    form.category === cat
                      ? 'bg-[#1f1410] text-white border-[#1f1410]'
                      : 'bg-white text-stone-600 border-stone-200 hover:bg-amber-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Expense Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Shop Rent"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Expense Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Amount (Rs) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="e.g. 20000"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Expense Month *</label>
              <input
                type="month"
                value={form.expenseMonth}
                onChange={(e) => {
                  const m = e.target.value;
                  setForm((f) => ({
                    ...f,
                    expenseMonth: m,
                    paymentDate: f.expenseMonth !== m ? defaultPaymentDate(m) : f.paymentDate,
                  }));
                }}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Payment Date *</label>
              <input
                type="date"
                value={form.paymentDate}
                onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Payment Status *</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, paymentStatus: 'Unpaid' })}
                  className={`py-2 rounded-lg text-sm font-medium border ${
                    form.paymentStatus === 'Unpaid'
                      ? 'bg-amber-100 text-amber-800 border-amber-400'
                      : 'bg-white text-stone-600 border-stone-300'
                  }`}
                >
                  Unpaid
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, paymentStatus: 'Paid' })}
                  className={`py-2 rounded-lg text-sm font-medium border ${
                    form.paymentStatus === 'Paid'
                      ? 'bg-emerald-100 text-emerald-700 border-emerald-400'
                      : 'bg-white text-stone-600 border-stone-300'
                  }`}
                >
                  Paid
                </button>
              </div>
              <p className="text-[11px] text-stone-400 mt-1">New expenses always start as Unpaid by default.</p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Payment Method</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm.value} value={pm.value}>
                    {pm.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Description (Optional)</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Any additional notes..."
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-stone-300 text-sm text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingId ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Move expense to Archive?"
        message={deleteTarget ? `Move expense "${deleteTarget.title}" of ${money(deleteTarget.amount)} to Archive? It will be removed from the current month's expense ledger and reports. You can restore it or permanently delete it from Archive.` : ''}
        confirmText="Move to Archive"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => { if (!deleting) setDeleteTarget(null) }}
      />
    </div>
  );
}
