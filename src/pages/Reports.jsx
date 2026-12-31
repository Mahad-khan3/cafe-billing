import { useEffect, useState } from 'react';
import { api, money, fmtDate, paymentLabel, toInputDate } from '../api';
import {
  downloadPdf,
  downloadExcel,
  printReport,
  renderPrintTable,
  renderPrintKpiGrid,
} from '../utils/exportReports';

const FILTERS = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'prev_month', label: 'Previous Month' },
  { key: 'custom', label: 'Custom Date Range' },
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

function monthLabel(ym) {
  const [y, m] = String(ym || '').split('-').map(Number);
  if (!y || !m) return ym || '-';
  return new Date(y, m - 1, 1).toLocaleDateString('en-PK', { month: 'long', year: 'numeric' });
}

function KpiCard({ label, value, sub, tone = 'stone' }) {
  const tones = {
    stone: 'border-stone-200 text-stone-900',
    green: 'border-emerald-200 text-emerald-700 bg-emerald-50/30',
    amber: 'border-amber-200 text-amber-800 bg-amber-50/40',
    red: 'border-red-200 text-red-600 bg-red-50/30',
    blue: 'border-blue-200 text-blue-700 bg-blue-50/20',
    dark: 'border-[#1f1410] text-stone-900 bg-stone-50',
  };
  return (
    <div className={`rounded-xl border shadow-sm p-4 ${tones[tone] || tones.stone}`}>
      <div className="text-xs font-semibold text-stone-600">{label}</div>
      <div className="text-2xl font-bold mt-1.5">{value}</div>
      {sub && <div className="text-[11px] text-stone-500 mt-1.5 leading-snug">{sub}</div>}
    </div>
  );
}

function DataTable({ headers, rows, align = [], footer = null }) {
  return (
    <div className="overflow-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-stone-50 text-xs text-stone-500 border-b border-stone-200">
            {headers.map((h, i) => (
              <th key={i} className={`py-2.5 px-3 font-semibold whitespace-nowrap text-${align[i] || 'left'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={headers.length} className="py-8 text-center text-stone-400 text-xs">No records found for this period.</td>
            </tr>
          ) : (
            rows.map((r, ri) => (
              <tr key={ri} className="border-b border-stone-100 last:border-0 hover:bg-stone-50/70">
                {r.map((cell, ci) => (
                  <td key={ci} className={`py-2.5 px-3 text-xs whitespace-nowrap text-${align[ci] || 'left'} ${ci === 0 ? 'font-medium text-stone-800' : 'text-stone-700'}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
        {footer && (
          <tfoot>
            <tr className="bg-stone-100/80 border-t border-stone-200 font-bold text-xs text-stone-900">
              {footer.map((cell, i) => (
                <td key={i} className={`py-2.5 px-3 text-${align[i] || 'left'} whitespace-nowrap`}>{cell}</td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

export default function Reports() {
  const todayStr = toInputDate(new Date());
  const defaultFrom = `${currentMonthKey()}-01`;

  const [tab, setTab] = useState('daily');
  const [filter, setFilter] = useState('month');
  const [fromInput, setFromInput] = useState(defaultFrom);
  const [toInput, setToInput] = useState(todayStr);
  const [activeQuery, setActiveQuery] = useState({ filter: 'month' });

  const [salesData, setSalesData] = useState(null);
  const [salesLoading, setSalesLoading] = useState(true);
  const [salesError, setSalesError] = useState('');

  const [expMonth, setExpMonth] = useState(currentMonthKey);
  const [expReport, setExpReport] = useState(null);
  const [expLoading, setExpLoading] = useState(true);
  const [expError, setExpError] = useState('');
  const [history, setHistory] = useState([]);

  async function loadSalesReport(query) {
    setSalesLoading(true);
    setSalesError('');
    try {
      const params = new URLSearchParams({ filter: query.filter });
      if (query.filter === 'custom') {
        params.set('from', query.from);
        params.set('to', query.to);
      }
      const data = await api.get(`/reports/sales?${params.toString()}`);
      setSalesData(data);
      setActiveQuery(query);
    } catch (err) {
      setSalesError(err.message);
    } finally {
      setSalesLoading(false);
    }
  }

  async function loadExpenseReport(month) {
    setExpLoading(true);
    setExpError('');
    try {
      const [rep, hist] = await Promise.all([
        api.get(`/reports/expenses?month=${encodeURIComponent(month)}`),
        api.get('/reports/history'),
      ]);
      setExpReport(rep);
      setExpMonth(rep.month);
      setHistory(Array.isArray(hist) ? hist : []);
    } catch (err) {
      setExpError(err.message);
    } finally {
      setExpLoading(false);
    }
  }

  useEffect(() => {
    loadSalesReport({ filter: 'month' });
    loadExpenseReport(currentMonthKey());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleFilterClick(key) {
    setFilter(key);
    if (key === 'custom') {
      loadSalesReport({ filter: 'custom', from: fromInput, to: toInput });
    } else {
      loadSalesReport({ filter: key });
    }
  }

  function applyCustomRange() {
    if (!fromInput || !toInput) {
      setSalesError('Please choose both From and To dates for a custom date range.');
      return;
    }
    if (fromInput > toInput) {
      setSalesError('From date cannot be after To date.');
      return;
    }
    loadSalesReport({ filter: 'custom', from: fromInput, to: toInput });
  }

  const s = salesData?.summary;
  const rangeInfo = salesData?.range;
  const periodText = rangeInfo
    ? `${rangeInfo.label}: ${fmtDate(rangeInfo.from)} - ${fmtDate(rangeInfo.to)}`
    : 'Loading period...';

  function dailyKpis() {
    if (!s) return [];
    return [
      { label: 'Total Orders', value: s.totalOrders },
      { label: 'Total Items Sold', value: s.itemsSold },
      { label: 'Gross Sales', value: money(s.grossSales) },
      { label: 'Discounts', value: money(s.discounts) },
      { label: 'Refunds', value: money(s.refunds) },
      { label: 'Net Sales', value: money(s.netSales) },
      { label: 'Cash Sales', value: money(s.cashSales) },
      { label: 'Online Sales', value: money(s.onlineSales) },
      { label: 'Tax Collected (info)', value: money(s.taxCollected) },
      { label: 'Card Sales (info)', value: money(s.cardSales) },
      { label: 'Bank Transfer Sales (info)', value: money(s.bankTransferSales) },
    ];
  }

  function monthlyKpis() {
    if (!s) return [];
    return [
      { label: 'Total Orders', value: s.totalOrders },
      { label: 'Total Products Sold', value: s.itemsSold },
      { label: 'Gross Revenue', value: money(s.grossSales) },
      { label: 'Discounts', value: money(s.discounts) },
      { label: 'Refunds', value: money(s.refunds) },
      { label: 'Net Sales', value: money(s.netSales) },
      { label: 'Cost of Goods Sold (COGS, tracked packaging)', value: money(s.cogs) },
      { label: 'Gross Profit (Net Sales - COGS)', value: money(s.grossProfit) },
      { label: 'Paid Operating Expenses', value: money(s.paidExpenses) },
      { label: 'Unpaid Expenses (not deducted)', value: money(s.unpaidExpenses) },
      { label: 'Net Profit (Gross Profit - Paid Expenses)', value: money(s.netProfit) },
    ];
  }

  function expenseKpis() {
    if (!expReport) return [];
    return [
      { label: 'Total Paid Expenses', value: money(expReport.totalPaidExpenses) },
      { label: 'Total Unpaid Expenses (not deducted)', value: money(expReport.totalUnpaidExpenses) },
      { label: 'Total Expenses (Paid + Unpaid)', value: money(expReport.totalExpenses) },
      { label: 'Net Profit (Gross Profit - Paid Expenses)', value: money(expReport.netProfit) },
    ];
  }

  function dailyTableRows() {
    return (salesData?.dailySeries || []).map((d) => [
      d.date,
      d.totalOrders,
      d.itemsSold,
      money(d.grossSales),
      money(d.discounts),
      money(d.refunds),
      money(d.netSales),
      money(d.cashSales),
      money(d.onlineSales),
    ]);
  }

  const dailyHeaders = ['Date', 'Orders', 'Items Sold', 'Gross Sales', 'Discounts', 'Refunds', 'Net Sales', 'Cash Sales', 'Online Sales'];

  function packagingTableRows() {
    return (s?.packagingBreakdown || []).map((p) => [
      p.name,
      p.unit,
      p.qtyUsed,
      money(p.unitCost),
      money(p.totalCost),
    ]);
  }

  function monthlyTableRows() {
    return (salesData?.monthlySeries || []).map((m) => [
      m.label || m.month,
      m.totalOrders,
      m.itemsSold,
      money(m.grossSales),
      money(m.discounts),
      money(m.netSales),
      money(m.cogs),
      money(m.grossProfit),
      money(m.paidExpenses),
      money(m.unpaidExpenses),
      money(m.netProfit),
    ]);
  }

  function getExportModel() {
    if (tab === 'daily') {
      const title = 'Daily Sales Report';
      const subtitle = periodText;
      const blocks = [
        { type: 'section', text: 'Sales Summary (Gross Sales - Discounts - Refunds = Net Sales)' },
        { type: 'kv', items: dailyKpis() },
        {
          type: 'note',
          text: 'Note: Cash Sales, Online Sales, Card and Bank Transfer figures show net amounts collected via each payment method (order total minus refunds, including tax). Gross Sales and Net Sales are pre-tax revenue figures.',
        },
        { type: 'section', text: 'Daily Breakdown' },
        {
          type: 'table',
          headers: dailyHeaders,
          rows: dailyTableRows(),
          widths: [14, 8, 10, 12, 11, 10, 12, 12, 11],
          align: ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r'],
        },
      ];
      const sheets = [
        { name: 'Daily Summary', rows: [['Metric', 'Value'], ...dailyKpis().map((k) => [k.label, k.value])], widths: [260, 180] },
        {
          name: 'Daily Breakdown',
          rows: [dailyHeaders, ...dailyTableRows()],
          widths: [100, 70, 80, 100, 100, 90, 100, 100, 100],
        },
      ];
      const bodyHtml =
        `<h2>Sales Summary</h2>${renderPrintKpiGrid(dailyKpis())}` +
        `<div class="note">Cash/Online/Card/Bank Transfer amounts reflect net payments collected (including tax, net of refunds). Net Sales = Gross Sales - Discounts - Refunds.</div>` +
        `<h2>Daily Breakdown</h2>${renderPrintTable(dailyHeaders, dailyTableRows(), ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r'])}`;
      return { title, subtitle, blocks, sheets, bodyHtml };
    }

    if (tab === 'monthly') {
      const title = 'Monthly Sales Report';
      const subtitle = periodText;
      const pkgHeaders = ['Packaging Item', 'Unit', 'Qty Used', 'Unit Cost', 'Total Cost'];
      const mHeaders = [
        'Month', 'Orders', 'Products Sold', 'Gross Revenue', 'Discounts', 'Net Sales', 'COGS',
        'Gross Profit', 'Paid Expenses', 'Unpaid Expenses', 'Net Profit',
      ];
      const blocks = [
        { type: 'note', text: s?.cogsDisclaimer || '' },
        { type: 'section', text: 'Profit & Sales Summary' },
        { type: 'kv', items: monthlyKpis() },
        {
          type: 'note',
          text: `Formulas: Net Sales = Gross Sales - Discounts - Refunds = ${money(s?.grossSales)} - ${money(s?.discounts)} - ${money(s?.refunds)} = ${money(s?.netSales)}. Gross Profit = Net Sales - COGS = ${money(s?.grossProfit)}. Net Profit = Gross Profit - Paid Operating Expenses = ${money(s?.netProfit)}. Unpaid expenses (${money(s?.unpaidExpenses)}) are displayed separately and are NOT subtracted. Inventory purchases are not counted as operating expenses.`,
        },
        { type: 'section', text: 'Tracked Packaging Cost (COGS) Breakdown' },
        {
          type: 'table',
          headers: pkgHeaders,
          rows: packagingTableRows(),
          widths: [36, 12, 14, 18, 20],
          align: ['l', 'l', 'r', 'r', 'r'],
        },
        { type: 'section', text: 'Monthly Breakdown' },
        {
          type: 'table',
          headers: mHeaders,
          rows: monthlyTableRows(),
          widths: [17, 7, 9, 10, 9, 10, 9, 10, 10, 10, 10],
          align: ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r'],
          fontSize: 7.5,
        },
      ];
      const sheets = [
        { name: 'Monthly Summary', rows: [['Metric', 'Value'], ...monthlyKpis().map((k) => [k.label, k.value]), [], ['COGS & Profit Note', s?.cogsDisclaimer || '']], widths: [320, 200] },
        { name: 'Packaging COGS', rows: [pkgHeaders, ...packagingTableRows()], widths: [180, 80, 90, 100, 110] },
        { name: 'Monthly Breakdown', rows: [mHeaders, ...monthlyTableRows()], widths: [140, 70, 90, 110, 90, 100, 90, 100, 100, 100, 100] },
      ];
      const bodyHtml =
        `<div class="note">${escapeHtmlLocal(s?.cogsDisclaimer || '')}</div>` +
        `<h2>Sales & Profit Summary</h2>${renderPrintKpiGrid(monthlyKpis())}` +
        `<h2>Tracked Packaging Cost (COGS) Breakdown</h2>${renderPrintTable(pkgHeaders, packagingTableRows(), ['l', 'l', 'r', 'r', 'r'])}` +
        `<h2>Monthly Breakdown</h2>${renderPrintTable(mHeaders, monthlyTableRows(), ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r'])}`;
      return { title, subtitle, blocks, sheets, bodyHtml };
    }

    const title = `Expense Report - ${monthLabel(expMonth)}`;
    const subtitle = `Monthly expense details for ${monthLabel(expMonth)}`;
    const catRows = (expReport?.expenseCategoryBreakdown || []).map((c) => [
      c.category,
      money(c.paidAmount),
      money(c.unpaidAmount),
      money(c.totalAmount),
    ]);
    const paidRows = (expReport?.paidExpenses || []).map((e) => [
      e.title,
      e.category,
      fmtDate(e.paymentDate || e.date),
      paymentLabel(e.paymentMethod),
      money(e.amount),
    ]);
    const unpaidRows = (expReport?.unpaidExpenses || []).map((e) => [
      e.title,
      e.category,
      fmtDate(e.paymentDate || e.date),
      paymentLabel(e.paymentMethod),
      money(e.amount),
    ]);
    const histRows = history.map((h) => [
      monthLabel(h.month),
      money(h.totalExpenses),
      money(h.paidExpenses),
      money(h.unpaidExpenses),
      money(h.netProfit),
    ]);

    const eHeaders = ['Expense Title', 'Category', 'Payment Date', 'Payment Method', 'Amount'];
    const catHeaders = ['Category', 'Paid Amount', 'Unpaid Amount', 'Total Amount'];
    const histHeaders = ['Month', 'Total Expenses', 'Paid Expenses', 'Unpaid Expenses', 'Net Profit'];

    const blocks = [
      { type: 'note', text: expReport?.ruleNote || '' },
      { type: 'section', text: 'Expense Totals' },
      { type: 'kv', items: expenseKpis() },
      { type: 'section', text: 'Expense Category Breakdown' },
      { type: 'table', headers: catHeaders, rows: catRows, widths: [40, 20, 20, 20], align: ['l', 'r', 'r', 'r'] },
      { type: 'section', text: `Paid Expenses (Total Paid: ${money(expReport?.totalPaidExpenses)})` },
      { type: 'table', headers: eHeaders, rows: paidRows, widths: [28, 24, 16, 16, 16], align: ['l', 'l', 'l', 'l', 'r'] },
      { type: 'section', text: `Unpaid Expenses - Displayed Separately, Not Deducted From Profit (Total: ${money(expReport?.totalUnpaidExpenses)})` },
      { type: 'table', headers: eHeaders, rows: unpaidRows, widths: [28, 24, 16, 16, 16], align: ['l', 'l', 'l', 'l', 'r'] },
      { type: 'section', text: 'Monthly Expense History' },
      { type: 'table', headers: histHeaders, rows: histRows, widths: [24, 19, 19, 19, 19], align: ['l', 'r', 'r', 'r', 'r'] },
    ];
    const sheets = [
      {
        name: 'Summary & Categories',
        rows: [
          ['Metric', 'Amount / Value'],
          ...expenseKpis().map((k) => [k.label, k.value]),
          [],
          catHeaders,
          ...catRows,
        ],
        widths: [260, 180, 150, 150],
      },
      { name: 'Paid Expenses', rows: [eHeaders, ...paidRows], widths: [180, 150, 110, 120, 110] },
      { name: 'Unpaid Expenses', rows: [eHeaders, ...unpaidRows], widths: [180, 150, 110, 120, 110] },
      { name: 'Monthly History', rows: [histHeaders, ...histRows], widths: [150, 120, 120, 120, 120] },
    ];
    const bodyHtml =
      `<div class="note">${escapeHtmlLocal(expReport?.ruleNote || '')}</div>` +
      `<h2>Expense Totals</h2>${renderPrintKpiGrid(expenseKpis())}` +
      `<h2>Expense Category Breakdown</h2>${renderPrintTable(catHeaders, catRows, ['l', 'r', 'r', 'r'])}` +
      `<h2>Paid Expenses (Total Paid Expenses: ${escapeHtmlLocal(money(expReport?.totalPaidExpenses))})</h2>${renderPrintTable(eHeaders, paidRows, ['l', 'l', 'l', 'l', 'r'])}` +
      `<h2>Unpaid Expenses (Displayed Separately - Excluded from Net Profit)</h2>${renderPrintTable(eHeaders, unpaidRows, ['l', 'l', 'l', 'l', 'r'])}` +
      `<h2>Monthly Expense History</h2>${renderPrintTable(histHeaders, histRows, ['l', 'r', 'r', 'r', 'r'])}`;
    return { title, subtitle, blocks, sheets, bodyHtml };
  }

  function handleDownloadPdf() {
    const m = getExportModel();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadPdf({ filename: `${m.title.replace(/[^a-z0-9]+/gi, '_')}_${stamp}.pdf`, title: m.title, subtitle: m.subtitle, blocks: m.blocks });
  }

  function handleDownloadExcel() {
    const m = getExportModel();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadExcel({ filename: `${m.title.replace(/[^a-z0-9]+/gi, '_')}_${stamp}.xls`, sheets: m.sheets });
  }

  function handlePrint() {
    const m = getExportModel();
    printReport({ title: m.title, subtitle: m.subtitle, bodyHtml: m.bodyHtml });
  }

  const exportDisabled = tab === 'expenses' ? !expReport || expLoading : !salesData || salesLoading;

  return (
    <div className="space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Reports &amp; Sales</h1>
          <p className="text-sm text-stone-500 mt-1">Daily sales, monthly profit, COGS, and expense reports generated from actual database records</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadPdf}
            disabled={exportDisabled}
            className="px-4 py-2.5 rounded-lg bg-[#1f1410] text-amber-50 text-sm font-semibold hover:bg-[#3a2720] disabled:opacity-50"
          >
            Download PDF
          </button>
          <button
            onClick={handleDownloadExcel}
            disabled={exportDisabled}
            className="px-4 py-2.5 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50"
          >
            Download Excel
          </button>
          <button
            onClick={handlePrint}
            disabled={exportDisabled}
            className="px-4 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-50"
          >
            Print Reports
          </button>
        </div>
      </div>

      {/* Main Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {[
          { key: 'daily', label: 'Daily Sales Report' },
          { key: 'monthly', label: 'Monthly Sales Report' },
          { key: 'expenses', label: 'Expense Reports' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold border transition-colors ${
              tab === t.key
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Sales Filters */}
      {tab !== 'expenses' && (
        <div className="bg-white rounded-xl border border-stone-200 shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  onClick={() => handleFilterClick(f.key)}
                  className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition-colors ${
                    filter === f.key
                      ? 'bg-[#1f1410] text-amber-50 border-[#1f1410]'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-stone-500 font-medium">{periodText}</span>
              <button
                onClick={() => loadSalesReport(activeQuery)}
                className="text-xs text-amber-700 font-semibold hover:underline"
              >
                Refresh
              </button>
            </div>
          </div>
          {filter === 'custom' && (
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-stone-100">
              <label className="text-xs font-medium text-stone-600 flex items-center gap-2">
                From
                <input type="date" value={fromInput} onChange={(e) => setFromInput(e.target.value)} className="px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white" />
              </label>
              <label className="text-xs font-medium text-stone-600 flex items-center gap-2">
                To
                <input type="date" value={toInput} onChange={(e) => setToInput(e.target.value)} className="px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white" />
              </label>
              <button onClick={applyCustomRange} className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700">
                Apply Date Range
              </button>
            </div>
          )}
        </div>
      )}

      {(salesError && tab !== 'expenses') && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{salesError}</div>
      )}
      {expError && tab === 'expenses' && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{expError}</div>
      )}

      {/* DAILY SALES REPORT */}
      {tab === 'daily' && (
        salesLoading ? (
          <div className="py-20 text-center text-stone-500 bg-white rounded-xl border border-stone-200">Loading sales report...</div>
        ) : s ? (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-stone-800">Daily Sales Report</h2>
              <p className="text-xs text-stone-500 mt-0.5">Period: {periodText} • Net Sales = Gross Sales − Discounts − Refunds</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard label="Total Orders" value={s.totalOrders} sub="Paid, non-cancelled orders" tone="blue" />
              <KpiCard label="Total Items Sold" value={s.itemsSold} sub="Total quantity of items sold" />
              <KpiCard label="Gross Sales" value={money(s.grossSales)} sub="Before discounts & tax" />
              <KpiCard label="Refunds" value={money(s.refunds)} sub={s.refunds > 0 ? 'Refunds recorded on orders' : 'No refunds in this period'} tone={s.refunds > 0 ? 'red' : 'stone'} />
              <KpiCard label="Net Sales" value={money(s.netSales)} sub="Gross Sales − Discounts − Refunds" tone="green" />
              <KpiCard label="Cash Sales" value={money(s.cashSales)} sub="Collected via Cash payment" tone="dark" />
              <KpiCard label="Online Sales" value={money(s.onlineSales)} sub="Collected via Online Payment" tone="dark" />
            </div>

            <div className="bg-white rounded-xl border border-stone-200 shadow-sm p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-stone-800 text-sm">Payment Method Breakdown</h3>
                <span className="text-xs text-stone-500">Tax collected in period: <strong className="text-stone-700">{money(s.taxCollected)}</strong> • Digital (Card + Bank Transfer + Online): <strong className="text-stone-700">{money(s.digitalSales)}</strong></span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {s.paymentBreakdown.map((p) => (
                  <div key={p.method} className="bg-stone-50 rounded-lg p-3 border border-stone-100">
                    <div className="text-xs text-stone-500">{p.label}</div>
                    <div className="font-bold text-stone-800 mt-0.5">{money(p.amount)}</div>
                    <div className="text-[11px] text-stone-400 mt-0.5">{p.count} orders</div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-stone-400">
                Payment method amounts show net cash/receipt collected (order total incl. tax minus refunds), whereas Gross Sales and Net Sales are revenue figures before tax.
              </p>
            </div>

            <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-stone-200 bg-stone-50/70 flex items-center justify-between">
                <h3 className="font-semibold text-stone-800 text-sm">Daily Sales Breakdown ({periodText})</h3>
                <span className="text-xs text-stone-500">{salesData.dailySeries.length} day(s)</span>
              </div>
              <DataTable
                headers={dailyHeaders}
                rows={dailyTableRows()}
                align={['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r']}
              />
            </div>
          </div>
        ) : null
      )}

      {/* MONTHLY SALES REPORT */}
      {tab === 'monthly' && (
        salesLoading ? (
          <div className="py-20 text-center text-stone-500 bg-white rounded-xl border border-stone-200">Loading monthly report...</div>
        ) : s ? (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-stone-800">Monthly Sales Report</h2>
              <p className="text-xs text-stone-500 mt-0.5">Period: {periodText} • Only Paid operating expenses affect Net Profit</p>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 space-y-1.5">
              <div className="font-bold text-amber-900">COGS &amp; Profit Calculation — Important Transparency Note</div>
              <p className="leading-relaxed">{s.cogsDisclaimer}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard label="Total Orders" value={s.totalOrders} sub="Completed paid orders" tone="blue" />
              <KpiCard label="Total Products Sold" value={s.itemsSold} sub="Total items across orders" />
              <KpiCard label="Gross Revenue" value={money(s.grossSales)} sub="Total sales before discounts" />
              <KpiCard label="Net Sales" value={money(s.netSales)} sub="Gross Sales − Discounts − Refunds" tone="green" />
              <KpiCard label="Cost of Goods Sold (COGS)" value={money(s.cogs)} sub="Tracked packaging cost only (recipes)" tone="amber" />
              <KpiCard label="Gross Profit" value={money(s.grossProfit)} sub="Net Sales − COGS" tone="blue" />
              <KpiCard label="Paid Operating Expenses" value={money(s.paidExpenses)} sub="Deducted in Net Profit (paid only)" />
              <KpiCard label="Unpaid Expenses (Separate)" value={money(s.unpaidExpenses)} sub="Displayed separately — NOT deducted from profit" tone="amber" />
              <KpiCard
                label="Net Profit"
                value={money(s.netProfit)}
                sub="Gross Profit − Paid Operating Expenses"
                tone={s.netProfit >= 0 ? 'green' : 'red'}
              />
              <KpiCard label="Refunds" value={money(s.refunds)} sub="Included in Net Sales formula" />
              <KpiCard label="Tax Collected (Info)" value={money(s.taxCollected)} sub="Included in customer receipts" />
            </div>

            <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-stone-200 bg-stone-50/70 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-stone-800 text-sm">Tracked Packaging COGS Breakdown (from Configured Recipes)</h3>
                <span className="text-xs font-semibold text-amber-800">Total Tracked Packaging Cost: {money(s.cogs)}</span>
              </div>
              <DataTable
                headers={['Packaging Item', 'Unit', 'Quantity Used', 'Unit Cost (Price ÷ Purchase Qty)', 'Total Cost']}
                rows={packagingTableRows()}
                align={['l', 'l', 'r', 'r', 'r']}
              />
              <div className="px-4 py-3 bg-amber-50/50 border-t border-amber-100 text-[11px] text-amber-900 leading-relaxed">
                Raw-material costs (milk, coffee beans, tea, sugar, flour, cream, etc.) are untracked because raw-material consumption is not recorded per order. They are excluded from the COGS above, so Net Profit here is not full ingredient-level profit.
              </div>
            </div>

            <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-stone-200 bg-stone-50/70">
                <h3 className="font-semibold text-stone-800 text-sm">Monthly Financial Breakdown</h3>
              </div>
              <DataTable
                headers={['Month', 'Orders', 'Products Sold', 'Gross Revenue', 'Discounts', 'Net Sales', 'COGS', 'Gross Profit', 'Paid Expenses', 'Unpaid (Sep.)', 'Net Profit']}
                rows={monthlyTableRows()}
                align={['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r']}
              />
            </div>
          </div>
        ) : null
      )}

      {/* EXPENSE REPORTS */}
      {tab === 'expenses' && (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-stone-200 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button onClick={() => loadExpenseReport(shiftMonth(expMonth, -1))} className="px-3 py-2 rounded-lg border border-stone-200 text-xs font-semibold hover:bg-stone-50">← Prev</button>
              <input type="month" value={expMonth} onChange={(e) => e.target.value && loadExpenseReport(e.target.value)} className="px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white font-medium" />
              <button onClick={() => loadExpenseReport(shiftMonth(expMonth, 1))} className="px-3 py-2 rounded-lg border border-stone-200 text-xs font-semibold hover:bg-stone-50">Next →</button>
              <span className="text-sm font-semibold text-stone-700 ml-2">{monthLabel(expMonth)}</span>
            </div>
            <button onClick={() => loadExpenseReport(expMonth)} className="text-xs font-semibold text-amber-700 hover:underline">Refresh Expense Report</button>
          </div>

          {expLoading ? (
            <div className="py-16 text-center text-stone-500 bg-white rounded-xl border border-stone-200">Loading expense report...</div>
          ) : expReport ? (
            <>
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-900 leading-relaxed">
                {expReport.ruleNote}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard label="Total Paid Expenses" value={money(expReport.totalPaidExpenses)} sub={`${expReport.paidCount} paid expense record(s) — included in net profit`} tone="green" />
                <KpiCard label="Unpaid Expenses (Separate)" value={money(expReport.totalUnpaidExpenses)} sub={`${expReport.unpaidCount} unpaid record(s) — NOT included in net profit`} tone="amber" />
                <KpiCard label="All Monthly Expenses (Paid + Unpaid)" value={money(expReport.totalExpenses)} sub={`${expReport.paidCount + expReport.unpaidCount} total records`} />
                <KpiCard label="Monthly Net Profit" value={money(expReport.netProfit)} sub={`Gross Profit ${money(expReport.grossProfit)} − Paid Expenses`} tone={expReport.netProfit >= 0 ? 'blue' : 'red'} />
              </div>

              {/* Expense Category Breakdown */}
              <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-stone-200 bg-stone-50/70">
                  <h3 className="font-semibold text-stone-800 text-sm">Expense Category Breakdown — {monthLabel(expMonth)}</h3>
                </div>
                <DataTable
                  headers={['Expense Category', 'Paid Amount', 'Unpaid Amount (Separate)', 'Total Category Amount']}
                  rows={(expReport.expenseCategoryBreakdown || []).map((c) => [c.category, money(c.paidAmount), money(c.unpaidAmount), money(c.totalAmount)])}
                  align={['l', 'r', 'r', 'r']}
                  footer={['Total', money(expReport.totalPaidExpenses), money(expReport.totalUnpaidExpenses), money(expReport.totalExpenses)]}
                />
              </div>

              {/* Paid & Unpaid expense lists */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div className="bg-white rounded-xl border border-emerald-200 shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-emerald-100 bg-emerald-50/60 flex items-center justify-between">
                    <h3 className="font-semibold text-emerald-900 text-sm">Paid Expenses</h3>
                    <span className="text-xs font-bold text-emerald-800">{money(expReport.totalPaidExpenses)}</span>
                  </div>
                  <DataTable
                    headers={['Title', 'Category', 'Payment Date', 'Method', 'Amount']}
                    rows={expReport.paidExpenses.map((e) => [e.title, e.category, fmtDate(e.paymentDate || e.date), paymentLabel(e.paymentMethod), money(e.amount)])}
                    align={['l', 'l', 'l', 'l', 'r']}
                    footer={['Total Paid Expenses', '', '', '', money(expReport.totalPaidExpenses)]}
                  />
                </div>

                <div className="bg-white rounded-xl border border-amber-200 shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-amber-100 bg-amber-50/60 flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-amber-900 text-sm">Unpaid Expenses</h3>
                      <div className="text-[11px] text-amber-700">Displayed separately — do not affect net profit</div>
                    </div>
                    <span className="text-xs font-bold text-amber-800">{money(expReport.totalUnpaidExpenses)}</span>
                  </div>
                  <DataTable
                    headers={['Title', 'Category', 'Date Recorded', 'Method', 'Amount']}
                    rows={expReport.unpaidExpenses.map((e) => [e.title, e.category, fmtDate(e.paymentDate || e.date), paymentLabel(e.paymentMethod), money(e.amount)])}
                    align={['l', 'l', 'l', 'l', 'r']}
                    footer={['Total Unpaid (Not Deducted)', '', '', '', money(expReport.totalUnpaidExpenses)]}
                  />
                </div>
              </div>

              {/* Monthly Expense History */}
              <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-stone-200 bg-stone-50/70 flex items-center justify-between">
                  <h3 className="font-semibold text-stone-800 text-sm">Monthly Expense History (Permanent Records)</h3>
                  <span className="text-[11px] text-stone-500">Click a row to view that month&apos;s paid/unpaid breakdown</span>
                </div>
                <div className="overflow-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-stone-50 text-xs text-stone-500 border-b border-stone-200">
                        <th className="py-2.5 px-4 text-left font-semibold">Month</th>
                        <th className="py-2.5 px-4 text-right font-semibold">Total Expenses</th>
                        <th className="py-2.5 px-4 text-right font-semibold">Paid Expenses</th>
                        <th className="py-2.5 px-4 text-right font-semibold">Unpaid Expenses</th>
                        <th className="py-2.5 px-4 text-right font-semibold">Net Profit (Paid Only)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.length === 0 ? (
                        <tr><td colSpan={5} className="py-8 text-center text-stone-400 text-xs">No expense history available yet.</td></tr>
                      ) : (
                        history.map((h) => (
                          <tr
                            key={h.month}
                            onClick={() => loadExpenseReport(h.month)}
                            className={`border-b border-stone-100 last:border-0 cursor-pointer hover:bg-amber-50/40 ${h.month === expMonth ? 'bg-amber-50/60' : ''}`}
                          >
                            <td className="py-3 px-4 text-xs font-semibold text-stone-800">{monthLabel(h.month)}</td>
                            <td className="py-3 px-4 text-xs text-right font-medium text-stone-800">{money(h.totalExpenses)}</td>
                            <td className="py-3 px-4 text-xs text-right text-emerald-700 font-medium">{money(h.paidExpenses)}</td>
                            <td className="py-3 px-4 text-xs text-right text-amber-700 font-medium">{money(h.unpaidExpenses)}</td>
                            <td className={`py-3 px-4 text-xs text-right font-bold ${h.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{money(h.netProfit)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

function escapeHtmlLocal(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
