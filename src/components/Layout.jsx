import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { api, fmtDate, clearAuthToken } from '../api';
import { usePrinter } from '../context/printerStore';
import Icon from './Icons';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/pos', label: 'POS / Billing', icon: 'pos' },
  { to: '/menu', label: 'Menu', icon: 'menu' },
  { to: '/inventory', label: 'Inventory', icon: 'inventory' },

  { to: '/customers', label: 'Customers', icon: 'customers' },
  { to: '/expenses', label: 'Expenses', icon: 'expenses' },
  { to: '/reports', label: 'Reports', icon: 'reports' },
  { to: '/archive', label: 'Archive', icon: 'archive' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];

export default function Layout() {
  const location = useLocation();
  const { settings } = usePrinter();
  const [alerts, setAlerts] = useState({ outOfStock: [], lowStock: [], outCount: 0, lowCount: 0, totalCount: 0 });
  const [bellOpen, setBellOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const bellRef = useRef(null);

  useEffect(() => {
    setLogoError(false);
  }, [settings.cafeLogo]);

  async function loadAlerts() {
    try {
      const data = await api.get('/inventory/alerts/summary');
      setAlerts(data);
    } catch {
      // ignore transient polling errors
    }
  }

  useEffect(() => {
    loadAlerts();
    const timer = setInterval(loadAlerts, 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setBellOpen(false);
    setMobileOpen(false);
    loadAlerts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  useEffect(() => {
    function handleOutside(e) {
      if (bellRef.current && !bellRef.current.contains(e.target)) setBellOpen(false);
    }
    function handleKey(e) {
      if (e.key === 'Escape') {
        setBellOpen(false);
        setMobileOpen(false);
      }
    }
    if (bellOpen || mobileOpen) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleKey);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [bellOpen, mobileOpen]);

  const cafeName = settings.cafeName || 'Cafe & Bakery';
  const businessType = settings.businessType || 'Cafe & Bakery';
  const initials = cafeName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || 'CB';

  const activeItem = NAV_ITEMS.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)));

  const sidebarContent = (
    <>
      <div className="px-5 py-5 border-b border-white/[0.08]">
        <div className="flex items-center gap-3 min-w-0">
          {settings.cafeLogo && !logoError ? (
            <img
              src={settings.cafeLogo}
              alt={cafeName}
              onError={() => setLogoError(true)}
              className="w-11 h-11 rounded-xl bg-white object-contain p-1 shrink-0 shadow-sm"
            />
          ) : (
            <div className="w-11 h-11 rounded-xl bg-amber-600 flex items-center justify-center text-white shrink-0 shadow-sm">
              <Icon name="coffee" size={22} />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-bold text-white leading-tight tracking-tight truncate" title={cafeName}>{cafeName}</div>
            <div className="text-[11px] text-stone-400 mt-0.5 truncate" title={businessType}>{businessType}</div>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={Boolean(item.end)}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-stone-300 hover:bg-white/[0.07] hover:text-white'
              }`
            }
          >
            <Icon name={item.icon} size={18} className="shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-white/[0.08] text-[11px] text-stone-400">
        <div className="font-medium text-stone-300 truncate">{cafeName} POS</div>
        <div className="mt-0.5">Point of Sale System</div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#f5f3ef] text-stone-800 flex">
      {/* Desktop static sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#1f1915] text-amber-50 flex-col shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile / tablet off-canvas drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-stone-950/60 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-72 max-w-[85vw] bg-[#1f1915] text-amber-50 flex flex-col shadow-2xl">
            <div className="absolute right-2.5 top-3.5">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="w-8 h-8 rounded-lg text-stone-300 hover:bg-white/10 flex items-center justify-center"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-stone-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-10 h-10 rounded-xl border border-stone-200 flex flex-col items-center justify-center gap-1 hover:bg-stone-50 shrink-0"
            >
              <span className="w-4 h-0.5 bg-stone-700 rounded" />
              <span className="w-4 h-0.5 bg-stone-700 rounded" />
              <span className="w-4 h-0.5 bg-stone-700 rounded" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] text-stone-500 truncate hidden sm:block">{cafeName}</div>
              <div className="font-bold text-stone-900 truncate text-sm sm:text-base">{activeItem ? activeItem.label : 'Cafe POS'}</div>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <div className="relative" ref={bellRef}>
              <button
                type="button"
                onClick={() => setBellOpen((v) => !v)}
                title="Stock Alerts & Notifications"
                aria-label="Stock alerts"
                className={`relative w-10 h-10 rounded-xl flex items-center justify-center border transition-colors ${
                  alerts.outCount > 0
                    ? 'bg-red-50 border-red-200 text-red-600 hover:bg-red-100'
                    : alerts.totalCount > 0
                      ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                      : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                {alerts.totalCount > 0 && (
                  <span className={`absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center ${alerts.outCount > 0 ? 'bg-red-600' : 'bg-amber-500'}`}>
                    {alerts.totalCount > 99 ? '99+' : alerts.totalCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-96 max-w-[92vw] bg-white rounded-2xl shadow-xl border border-stone-200 z-50 overflow-hidden">
                  <div className="px-4 py-3 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
                    <div className="font-semibold text-sm text-stone-800">Stock Alerts &amp; Notifications</div>
                    <button type="button" onClick={loadAlerts} className="text-xs text-amber-700 font-semibold hover:underline">Refresh</button>
                  </div>
                  <div className="max-h-[60vh] overflow-auto">
                    {alerts.totalCount === 0 ? (
                      <div className="p-6 text-center text-sm text-emerald-700 bg-emerald-50/50">All stock levels are healthy. No low or out-of-stock items.</div>
                    ) : (
                      <div className="divide-y divide-stone-100">
                        {alerts.outCount > 0 && (
                          <div className="p-3 space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wide text-red-700">Out of Stock ({alerts.outCount})</div>
                            {alerts.outOfStock.map((item) => (
                              <Link key={item._id} to="/inventory" className="flex items-center justify-between gap-2 p-2 rounded-lg bg-red-50 hover:bg-red-100/80 transition-colors">
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-red-900 truncate">{item.name}</div>
                                  <div className="text-[11px] text-red-700">Out of Stock - {item.currentStock} {item.unit} remaining</div>
                                </div>
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-600 text-white font-semibold shrink-0">Out</span>
                              </Link>
                            ))}
                          </div>
                        )}
                        {alerts.lowCount > 0 && (
                          <div className="p-3 space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">Low Stock ({alerts.lowCount})</div>
                            {alerts.lowStock.map((item) => (
                              <Link key={item._id} to="/inventory" className="flex items-center justify-between gap-2 p-2 rounded-lg bg-amber-50 hover:bg-amber-100/80 transition-colors">
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-amber-950 truncate">{item.name}</div>
                                  <div className="text-[11px] text-amber-800">Only {item.currentStock} {item.unit} left (min {item.minimumStockAlert} {item.unit})</div>
                                </div>
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500 text-white font-semibold shrink-0">Low</span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="px-4 py-2.5 bg-stone-50 border-t border-stone-200 text-right">
                    <Link to="/inventory" className="text-xs font-semibold text-amber-700 hover:underline">Manage Inventory</Link>
                  </div>
                </div>
              )}
            </div>

            <div className="text-right hidden sm:block">
              <div className="text-[11px] text-stone-500">Today</div>
              <div className="text-xs font-semibold text-stone-700">{fmtDate(new Date())}</div>
            </div>

            <button
              type="button"
              onClick={async () => { try { await api.post('/auth/logout', {}); } catch {} clearAuthToken(); window.location.href='/login'; }}
              className="px-3 py-2 rounded-lg border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-50"
              title="Logout"
            >
              Logout
            </button>

            <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-xs shrink-0" title={cafeName}>
              {initials}
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 lg:p-6 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

