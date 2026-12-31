import { useEffect, useRef, useState } from 'react';
import { api, money, paymentLabel, fmtDateTime } from '../api';
import Modal from './Modal';
import Receipt from './Receipt';
import ConfirmDialog from './ConfirmDialog';
import Icon from './Icons';
import { usePrinter } from '../context/printerStore';

export default function OrderDetailModal({ order, open, onClose, onChanged, onDeleted, showCancel = true, zIndex = 70 }) {
  const { settings, printReceipt } = usePrinter();
  const orderRef = useRef(order);
  const [current, setCurrent] = useState(order || null);
  const [format, setFormat] = useState(settings.receiptFormat || '80mm');
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundQty, setRefundQty] = useState({});
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refunding, setRefunding] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    orderRef.current = order;
  }, [order]);

  useEffect(() => {
    if (!open) return;
    const next = orderRef.current;
    setCurrent(next || null);
    setCancelConfirm(false);
    setCancelReason('');
    setDeleteConfirm(false);
    setRefundOpen(false);
    setRefundQty({});
    setRefundAmount('');
    setRefundReason('');
    setNotice('');
    setError('');
  }, [order?._id, open]);

  useEffect(() => {
    if (settings.receiptFormat) setFormat(String(settings.receiptFormat).toLowerCase());
  }, [settings.receiptFormat]);

  async function handleCancel() {
    if (!current || cancelling) return;
    setCancelling(true);
    setError('');
    try {
      const updated = await api.post(`/orders/${current._id}/cancel`, { reason: cancelReason.trim() });
      setCurrent(updated);
      setCancelConfirm(false);
      setNotice(updated.alreadyCancelled ? 'This order was already cancelled.' : 'Order cancelled. Order record preserved.');
      if (onChanged) onChanged(updated);
    } catch (err) {
      setError(err.message || 'Failed to cancel order');
    } finally {
      setCancelling(false);
    }
  }

  async function handleDelete() {
    if (!current || deleting) return;
    setDeleting(true);
    setError('');
    try {
      await api.del(`/orders/${current._id}`);
      setDeleteConfirm(false);
      if (onDeleted) onDeleted(current);
      if (onClose) onClose();
    } catch (err) {
      setError(err.message || 'Failed to move sale to Archive');
    } finally {
      setDeleting(false);
    }
  }

  const isCancelled = current?.status === 'cancelled';
  const total = Math.max(0, Number(current?.total || 0));
  const alreadyRefunded = Math.max(0, Number(current?.refundAmount || 0));
  const remaining = Math.max(0, total - alreadyRefunded);

  const returnedByIndex = {};
  for (const r of current?.returnedItems || []) {
    if (r.index !== undefined && r.index !== null && r.index >= 0) {
      returnedByIndex[r.index] = (returnedByIndex[r.index] || 0) + Number(r.qty || 0);
    }
  }

  function maxReturnable(idx) {
    const ordered = Number((current?.items || [])[idx]?.qty || 0);
    return Math.max(0, ordered - Number(returnedByIndex[idx] || 0));
  }

  function sumSelectedItems(qtyMap) {
    return (current?.items || []).reduce((sum, it, idx) => {
      return sum + Number(it.price || 0) * Number(qtyMap[idx] || 0);
    }, 0);
  }

  function openRefund() {
    const full = {};
    (current?.items || []).forEach((_it, idx) => {
      const max = maxReturnable(idx);
      if (max > 0) full[idx] = max;
    });
    setRefundQty(full);
    setRefundAmount(String(Math.round(remaining * 100) / 100));
    setRefundReason('');
    setError('');
    setRefundOpen(true);
  }

  function updateRefundQty(idx, raw) {
    const max = maxReturnable(idx);
    const val = Math.max(0, Math.min(max, Math.floor(Number(raw) || 0)));
    const next = { ...refundQty, [idx]: val };
    setRefundQty(next);
    setRefundAmount(String(Math.round(sumSelectedItems(next) * 100) / 100));
  }

  async function handleRefund() {
    if (!current || refunding || remaining <= 0) return;
    const amount = Number(refundAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a refund amount greater than 0.');
      return;
    }
    if (amount > remaining) {
      setError(`Refund cannot exceed ${money(remaining)} remaining on this invoice.`);
      return;
    }
    setRefunding(true);
    setError('');
    try {
      const returnItems = Object.entries(refundQty)
        .filter(([, qty]) => Number(qty) > 0)
        .map(([index, qty]) => ({ index: Number(index), qty: Number(qty) }));
      const updated = await api.post(`/orders/${current._id}/refund`, {
        amount,
        reason: refundReason.trim(),
        returnItems,
      });
      setCurrent(updated);
      setRefundOpen(false);
      setNotice(`Payment refunded: ${money(updated.refundedNow || amount)}. Net paid now: ${money(Math.max(0, Number(updated.total || 0) - Number(updated.refundAmount || 0)))}.`);
      if (onChanged) onChanged(updated);
    } catch (err) {
      setError(err.message || 'Failed to process refund');
    } finally {
      setRefunding(false);
    }
  }

  return (
    <>
      <Modal title={current ? `Order ${current.orderId || ''}` : 'Order Details'} open={Boolean(open && current)} onClose={onClose} size="xl" zIndex={zIndex}>
        {current && (
          <div className="space-y-4">
            {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-xl text-sm">{error}</div>}
            {notice && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl text-sm">{notice}</div>}

            <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-5 items-start">
              <div className="flex justify-center bg-stone-100 rounded-xl p-4 overflow-auto max-h-[68vh]">
                <Receipt order={current} settings={settings} format={format} />
              </div>

              <div className="space-y-3.5">
                <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500">Status</span>
                    {isCancelled ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 font-bold">Cancelled</span>
                    ) : alreadyRefunded >= total && total > 0 ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 font-bold">Fully Refunded</span>
                    ) : alreadyRefunded > 0 ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">Partially Refunded</span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold">Paid / Completed</span>
                    )}
                  </div>
                  <div className="flex justify-between"><span className="text-stone-500">Date & Time</span><span className="font-medium text-stone-800">{fmtDateTime(current.createdAt)}</span></div>
                  <div className="flex justify-between"><span className="text-stone-500">Customer</span><span className="font-medium text-stone-800 text-right ml-2">{current.customerName || 'Walk-in Customer'}</span></div>
                  {current.customerPhone ? <div className="flex justify-between"><span className="text-stone-500">Phone</span><span className="text-stone-700">{current.customerPhone}</span></div> : null}
                  <div className="flex justify-between"><span className="text-stone-500">Payment</span><span className="font-medium text-stone-800">{paymentLabel(current.paymentMethod)}</span></div>
                  <div className="flex justify-between pt-2 border-t border-stone-200 text-sm"><span className="font-semibold text-stone-700">Total</span><span className="font-bold text-stone-900">{money(current.total)}</span></div>
                  {alreadyRefunded > 0 && (
                    <>
                      <div className="flex justify-between text-red-700"><span>Refunded</span><span className="font-semibold">-{money(alreadyRefunded)}</span></div>
                      <div className="flex justify-between text-sm font-bold text-stone-900"><span>Net Paid</span><span>{money(Math.max(0, total - alreadyRefunded))}</span></div>
                    </>
                  )}
                  {alreadyRefunded > 0 && current.refundedAt && (
                    <div className="pt-1 text-[11px] text-stone-500">Last refund: {fmtDateTime(current.refundedAt)}{current.refundReason ? ` • ${current.refundReason}` : ''}</div>
                  )}
                  {isCancelled && current.cancelledAt && (
                    <div className="pt-2 border-t border-red-200 text-red-700 space-y-1">
                      <div><strong>Cancelled at:</strong> {fmtDateTime(current.cancelledAt)}</div>
                      {current.cancellationReason && <div><strong>Reason:</strong> {current.cancellationReason}</div>}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-xs font-semibold text-stone-600 mb-1.5">Receipt Paper Width</div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { v: '58mm', l: '58mm' },
                      { v: '80mm', l: '80mm' },
                      { v: 'a4', l: 'A4' },
                    ].map((f) => (
                      <button
                        key={f.v}
                        type="button"
                        onClick={() => setFormat(f.v)}
                        className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                          format === f.v ? 'bg-[#1f1410] text-white border-[#1f1410]' : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                        }`}
                      >
                        {f.l}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => printReceipt(current, format)}
                    className="w-full py-2.5 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 flex items-center justify-center gap-2"
                  >
                    <Icon name="printer" size={16} />
                    Print Receipt
                  </button>
                  <button
                    type="button"
                    onClick={() => printReceipt(current, format)}
                    className="w-full py-2 rounded-xl border border-stone-300 text-stone-700 text-xs font-semibold hover:bg-stone-50 flex items-center justify-center gap-2"
                  >
                    <Icon name="receipt" size={14} />
                    Reprint Receipt
                  </button>
                </div>

                {!isCancelled && remaining > 0 && (
                  <button
                    type="button"
                    onClick={openRefund}
                    className="w-full py-2.5 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold hover:bg-amber-200 transition-colors flex items-center justify-center gap-2"
                  >
                    <Icon name="refund" size={15} />
                    Return / Refund Payment
                  </button>
                )}

                {showCancel && !isCancelled && (
                  <button
                    type="button"
                    onClick={() => { setCancelConfirm(true); setError(''); }}
                    className="w-full py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors flex items-center justify-center gap-2"
                  >
                    <Icon name="ban" size={15} />
                    Cancel Order
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => { setDeleteConfirm(true); setError(''); }}
                  className="w-full py-2.5 rounded-xl border border-stone-300 bg-white text-stone-700 text-xs font-semibold hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors flex items-center justify-center gap-2"
                >
                  <Icon name="trash" size={15} />
                  Delete Sale (Archive)
                </button>

              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={cancelConfirm}
        title="Cancel this order?"
        message="The order record will be kept permanently with status Cancelled (and excluded from sales reports). Cancelled orders cannot be cancelled twice."
        confirmText="Yes, Cancel Order"
        cancelText="Keep Order"
        tone="danger"
        loading={cancelling}
        onConfirm={handleCancel}
        onCancel={() => { if (!cancelling) setCancelConfirm(false); }}
      >
        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-1">Cancellation reason (optional)</label>
          <input
            type="text"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g. Customer changed order before pickup"
            className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={deleteConfirm}
        title="Move this sale to Archive?"
        message="The sale will be removed from POS, Dashboard and Sales Reports, and kept in Archive. You can restore it or permanently delete it from the database in Archive."
        confirmText="Move to Archive"
        cancelText="Keep Sale"
        tone="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => { if (!deleting) setDeleteConfirm(false); }}
      />

      <Modal
        title={current ? `Return / Refund — ${current.orderId || ''}` : 'Return / Refund'}
        open={Boolean(refundOpen && current)}
        onClose={() => { if (!refunding) setRefundOpen(false); }}
        size="lg"
        zIndex={zIndex + 10}
      >
        <div className="space-y-4">
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-sm">{error}</div>}

          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-stone-50 border border-stone-200 rounded-xl p-3">
              <div className="text-[11px] text-stone-500">Invoice Total</div>
              <div className="font-bold text-stone-900 mt-0.5">{money(total)}</div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
              <div className="text-[11px] text-amber-800">Already Refunded</div>
              <div className="font-bold text-amber-900 mt-0.5">{money(alreadyRefunded)}</div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              <div className="text-[11px] text-emerald-700">Refundable Now</div>
              <div className="font-bold text-emerald-900 mt-0.5">{money(remaining)}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-stone-700">Select items to return (optional)</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openRefund}
                className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-semibold hover:bg-amber-200"
              >
                Full Return
              </button>
              <button
                type="button"
                onClick={() => { setRefundQty({}); setRefundAmount('0'); }}
                className="px-2.5 py-1 rounded-lg border border-stone-200 text-stone-600 text-[11px] font-semibold hover:bg-stone-50"
              >
                Payment Only
              </button>
            </div>
          </div>

          <div className="border border-stone-200 rounded-xl overflow-hidden divide-y divide-stone-100">
            {(current?.items || []).map((it, idx) => {
              const max = maxReturnable(idx);
              return (
                <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-stone-900">{it.name}{it.variant ? ` (${it.variant})` : ''}</div>
                    <div className="text-stone-500 mt-0.5">
                      {money(it.price)} each • Ordered {it.qty}
                      {Number(returnedByIndex[idx] || 0) > 0 ? ` • Already returned ${returnedByIndex[idx]}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-stone-500">Return</span>
                    <input
                      type="number"
                      min={0}
                      max={max}
                      step={1}
                      disabled={max <= 0}
                      value={refundQty[idx] || 0}
                      onChange={(e) => updateRefundQty(idx, e.target.value)}
                      className="w-16 px-2 py-1 rounded-lg border border-stone-300 text-center text-xs disabled:bg-stone-100"
                    />
                    <span className="text-stone-400">/ {max}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Refund Amount ({settings.currencySymbol || 'Rs.'})</label>
              <input
                type="number"
                min={0}
                max={remaining}
                step="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Reason (optional)</label>
              <input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="e.g. Customer returned item"
                className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm"
              />
            </div>
          </div>

          <p className="text-[11px] text-stone-500">
            Refunds are recorded on the invoice, shown on the printed receipt, and deducted from Dashboard and Sales Reports automatically.
          </p>

          <div className="flex justify-end gap-2 pt-3 border-t border-stone-100">
            <button
              type="button"
              onClick={() => setRefundOpen(false)}
              disabled={refunding}
              className="px-4 py-2 rounded-xl border border-stone-300 text-sm text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleRefund}
              disabled={refunding || remaining <= 0}
              className="px-5 py-2 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-50"
            >
              {refunding ? 'Processing...' : 'Confirm Refund'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
