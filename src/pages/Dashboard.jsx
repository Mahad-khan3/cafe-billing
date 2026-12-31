import { useEffect, useMemo, useState } from 'react'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts'
import { Link } from 'react-router-dom'
import { api, money, fmtDate, fmtDateTime, paymentLabel } from '../api'

const FILTERS = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'custom', label: 'Custom Date' },
]

const COLORS = ['#b45309', '#1f1410', '#059669', '#2563eb', '#dc2626']

function StatCard({ label, value, sub, tone = 'amber' }) {
  const tones = {
    amber: 'bg-amber-50 text-amber-700 border-amber-100',
    green: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    red: 'bg-red-50 text-red-700 border-red-100',
    stone: 'bg-stone-50 text-stone-700 border-stone-100',
    blue: 'bg-blue-50 text-blue-700 border-blue-100',
  }
  return (
    <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm">
      <div className="text-sm text-stone-500 mb-1">{label}</div>
      <div className="text-2xl font-bold text-stone-800">{value}</div>
      {sub && <div className={`inline-block mt-2 text-xs px-2 py-0.5 rounded-full border ${tones[tone]}`}>{sub}</div>}
    </div>
  )
}

export default function Dashboard() {
  const [filter, setFilter] = useState('today')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [data, setData] = useState(null)
  const [stockAlerts, setStockAlerts] = useState({ outOfStock: [], lowStock: [], outCount: 0, lowCount: 0, totalCount: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ filter })
      if (filter === 'custom' && from && to) {
        params.set('from', from)
        params.set('to', to)
      }
      const [res, alerts] = await Promise.all([
        api.get(`/dashboard?${params.toString()}`),
        api.get('/inventory/alerts/summary'),
      ])
      setData(res)
      setStockAlerts(alerts)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (filter === 'custom') {
      if (from && to) load()
      else setLoading(false)
      return
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter])

  const paymentData = useMemo(() => {
    if (!data?.paymentSummary) return []
    return data.paymentSummary.map((p) => ({
      name: paymentLabel(p.method),
      value: p.total,
      count: p.count,
    }))
  }, [data])

  const rangeLabel = useMemo(() => {
    if (!data?.range) return ''
    return `${fmtDate(data.range.from)} - ${fmtDate(data.range.to)}`
  }, [data])

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Dashboard</h1>
          <p className="text-sm text-stone-500 mt-1">Overview of your cafe&apos;s business activity</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors ${
                filter === f.key
                  ? 'bg-[#1f1410] text-amber-50 border-[#1f1410]'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              {f.label}
            </button>
          ))}
          {filter === 'custom' && (
            <div className="flex items-center gap-2 ml-1">
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white" />
              <span className="text-stone-400 text-sm">to</span>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white" />
              <button onClick={load} className="px-3 py-2 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700">Apply</button>
            </div>
          )}
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>}

      {loading ? (
        <div className="py-20 text-center text-stone-500">Loading dashboard...</div>
      ) : data ? (
        <>
          <div className="flex items-center justify-between">
            <div className="text-xs text-stone-500">Showing: <span className="font-medium text-stone-700">{rangeLabel}</span></div>
            <button onClick={load} className="text-sm text-amber-700 hover:underline">Refresh</button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <StatCard label={filter === 'today' ? "Today's Sales" : 'Sales'} value={money(data.cards.todaySales)} sub="Paid orders" tone="green" />
            <StatCard label={filter === 'today' ? "Today's Total Orders" : 'Total Orders'} value={data.cards.todayOrders} sub="In period" tone="blue" />
            <StatCard label="Total Products in Menu" value={data.cards.totalProducts} sub="Active items" tone="stone" />
            <StatCard label="Total Inventory Items" value={data.cards.totalInventoryItems} sub="Tracked items" tone="stone" />
            <StatCard label="Low Stock Items" value={data.cards.lowStockItems} sub="Need attention" tone={data.cards.lowStockItems > 0 ? 'red' : 'green'} />
            <StatCard label="Out of Stock Items" value={data.cards.outOfStockItems} sub="Restock now" tone={data.cards.outOfStockItems > 0 ? 'red' : 'green'} />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-semibold text-stone-800">Daily Sales</h2>
                  <p className="text-xs text-stone-500">Sales for selected period</p>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailySales}>
                    <defs>
                      <linearGradient id="salesG" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#b45309" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#b45309" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => v.slice(5)} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => money(v)} />
                    <Area type="monotone" dataKey="total" stroke="#b45309" fill="url(#salesG)" strokeWidth={2} name="Sales" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-semibold text-stone-800">Monthly Sales</h2>
                  <p className="text-xs text-stone-500">Daily breakdown for the month</p>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlySales}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} interval={1} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => money(v)} />
                    <Bar dataKey="total" fill="#1f1410" radius={[4, 4, 0, 0]} name="Sales" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-sm xl:col-span-1">
              <h2 className="font-semibold text-stone-800 mb-1">Payment Summary</h2>
              <p className="text-xs text-stone-500 mb-4">For selected period</p>
              {paymentData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-stone-400 text-sm">No payments in this period</div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={paymentData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={80} paddingAngle={3}>
                        {paymentData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v) => money(v)} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div className="mt-3 space-y-2">
                {paymentData.map((p) => (
                  <div key={p.name} className="flex justify-between text-sm">
                    <span className="text-stone-600">{p.name} ({p.count})</span>
                    <span className="font-medium text-stone-800">{money(p.value)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-sm">
              <h2 className="font-semibold text-stone-800 mb-1">Best-Selling Products</h2>
              <p className="text-xs text-stone-500 mb-4">Top items in selected period</p>
              {data.bestSellers.length === 0 ? (
                <div className="py-10 text-center text-stone-400 text-sm">No sales data yet</div>
              ) : (
                <div className="space-y-3">
                  {data.bestSellers.map((item, i) => (
                    <div key={item.name} className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-xs font-bold">{i + 1}</div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-stone-800 truncate">{item.name}</div>
                        <div className="text-xs text-stone-500">{item.qty} sold</div>
                      </div>
                      <div className="text-sm font-semibold text-stone-700">{money(item.revenue)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`rounded-xl border p-5 shadow-sm ${stockAlerts.totalCount > 0 ? 'bg-red-50/40 border-red-200' : 'bg-white border-stone-200'}`}>
              <h2 className="font-semibold text-stone-800 mb-1">Stock Alerts Summary</h2>
              <p className="text-xs text-stone-500 mb-4">Live stock health (all inventory items)</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-red-600">{stockAlerts.outCount}</div>
                  <div className="text-xs text-red-700 font-medium mt-1">Out of Stock</div>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-amber-700">{stockAlerts.lowCount}</div>
                  <div className="text-xs text-amber-800 font-medium mt-1">Low Stock</div>
                </div>
              </div>
              <a href="#dashboard-low-stock" className="mt-4 block text-center py-2 rounded-lg bg-[#1f1410] text-amber-50 text-xs font-semibold hover:bg-[#3a2720]">
                View Dedicated Low Stock Section ↓
              </a>
            </div>
          </div>

          {/* DEDICATED LOW STOCK SECTION */}
          <div id="dashboard-low-stock" className="rounded-2xl border-2 border-amber-300 bg-white shadow-sm overflow-hidden scroll-mt-24">
            <div className="px-5 py-4 bg-gradient-to-r from-amber-50 to-red-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-stone-900">Low Stock Section — Stock Alerts &amp; Notifications</h2>
                <p className="text-xs text-stone-600 mt-0.5">All items at or below minimum stock level, highlighted by status and remaining quantity</p>
              </div>
              <Link to="/inventory" className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700">
                Manage &amp; Restock Inventory →
              </Link>
            </div>

            {stockAlerts.totalCount === 0 ? (
              <div className="p-6">
                <div className="py-8 text-center bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm font-medium">
                  All inventory items are above their minimum stock levels. No low stock or out-of-stock alerts right now.
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-stone-200">
                <div className="p-5 bg-red-50/20">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-bold text-red-700 text-sm flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> Out of Stock Items
                    </h3>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-red-100 text-red-700">{stockAlerts.outCount} item(s)</span>
                  </div>
                  {stockAlerts.outOfStock.length === 0 ? (
                    <div className="py-8 text-center text-xs text-stone-400 bg-white rounded-xl border border-dashed border-stone-200">No items are currently out of stock.</div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {stockAlerts.outOfStock.map((item) => (
                        <div key={item._id} className="bg-red-50 border-2 border-red-300 rounded-xl p-3.5 ring-1 ring-red-100">
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-semibold text-red-950 text-sm leading-snug">{item.name}</div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white shrink-0">Out of Stock</span>
                          </div>
                          <div className="text-[11px] text-red-700/80 mt-0.5">{item.category}</div>
                          <div className="mt-3 flex items-end justify-between">
                            <div>
                              <div className="text-[10px] text-red-700 uppercase font-semibold">Remaining</div>
                              <div className="text-lg font-bold text-red-700">{item.currentStock} {item.unit}</div>
                            </div>
                            <div className="text-[11px] text-red-800 text-right">Min alert: {item.minimumStockAlert} {item.unit}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-5 bg-amber-50/20">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-bold text-amber-800 text-sm flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Low Stock Items (Below / At Minimum)
                    </h3>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">{stockAlerts.lowCount} item(s)</span>
                  </div>
                  {stockAlerts.lowStock.length === 0 ? (
                    <div className="py-8 text-center text-xs text-stone-400 bg-white rounded-xl border border-dashed border-stone-200">No items are in the low stock range.</div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {stockAlerts.lowStock.map((item) => (
                        <div key={item._id} className="bg-amber-50 border-2 border-amber-300 rounded-xl p-3.5 ring-1 ring-amber-100">
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-semibold text-amber-950 text-sm leading-snug">{item.name}</div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white shrink-0">Low Stock</span>
                          </div>
                          <div className="text-[11px] text-amber-800/80 mt-0.5">{item.category}</div>
                          <div className="mt-3 flex items-end justify-between">
                            <div>
                              <div className="text-[10px] text-amber-800 uppercase font-semibold">Remaining</div>
                              <div className="text-lg font-bold text-amber-800">{item.currentStock} {item.unit}</div>
                            </div>
                            <div className="text-[11px] text-amber-900 text-right">Min alert: {item.minimumStockAlert} {item.unit}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-semibold text-stone-800">Recent Orders</h2>
                <p className="text-xs text-stone-500">Latest orders in selected period</p>
              </div>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-stone-500 border-b border-stone-200">
                    <th className="py-2 pr-4 font-medium">Order ID</th>
                    <th className="py-2 pr-4 font-medium">Time</th>
                    <th className="py-2 pr-4 font-medium">Items</th>
                    <th className="py-2 pr-4 font-medium">Payment</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentOrders.length === 0 ? (
                    <tr><td colSpan={6} className="py-10 text-center text-stone-400">No orders found for this period</td></tr>
                  ) : data.recentOrders.map((o) => (
                    <tr key={o._id} className="border-b border-stone-100 last:border-0">
                      <td className="py-3 pr-4 font-medium text-stone-800 text-xs">{o.orderId || `#${o._id.slice(-6).toUpperCase()}`}</td>
                      <td className="py-3 pr-4 text-stone-600">{fmtDateTime(o.createdAt)}</td>
                      <td className="py-3 pr-4 text-stone-600">{o.items?.length || 0} items</td>
                      <td className="py-3 pr-4 text-stone-600">{paymentLabel(o.paymentMethod)}</td>
                      <td className="py-3 pr-4">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${o.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                          {o.status === 'paid' ? 'Paid' : 'Cancelled'}
                        </span>
                      </td>
                      <td className={`py-3 text-right font-semibold ${o.status === 'paid' ? 'text-stone-800' : 'text-stone-400 line-through'}`}>{money(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
