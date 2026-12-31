import { Suspense, lazy, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import PrinterProvider from './components/PrinterProvider'
import Layout from './components/Layout'
import Login from './pages/Login'
import { api, getAuthToken, clearAuthToken } from './api'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const POS = lazy(() => import('./pages/POS'))
const Menu = lazy(() => import('./pages/Menu'))
const Inventory = lazy(() => import('./pages/Inventory'))

const Customers = lazy(() => import('./pages/Customers'))
const Expenses = lazy(() => import('./pages/Expenses'))
const Reports = lazy(() => import('./pages/Reports'))
const Archive = lazy(() => import('./pages/Archive'))
const Settings = lazy(() => import('./pages/Settings'))

function PageLoader() {
  return (
    <div className="py-20 flex flex-col items-center justify-center gap-3 text-stone-500 text-sm">
      <div className="w-8 h-8 rounded-full border-2 border-amber-600 border-t-transparent animate-spin" />
      <span>Loading page...</span>
    </div>
  )
}

export default function App() {
  const [authState, setAuthState] = useState({ checking: true, authed: false })

  useEffect(() => {
    let active = true
    const token = getAuthToken()
    if (!token) {
      setAuthState({ checking: false, authed: false })
      return () => { active = false }
    }
    api.get('/auth/me')
      .then(() => { if (active) setAuthState({ checking: false, authed: true }) })
      .catch(() => { clearAuthToken(); if (active) setAuthState({ checking: false, authed: false }) })
    return () => { active = false }
  }, [])

  if (authState.checking) return <PageLoader />

  return (
    <PrinterProvider>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/login" element={authState.authed ? <Navigate to="/" replace /> : <Login onLoggedIn={() => setAuthState({ checking: false, authed: true })} />} />
            <Route element={authState.authed ? <Layout /> : <Navigate to="/login" replace />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/pos" element={<POS />} />
              <Route path="/menu" element={<Menu />} />
              <Route path="/inventory" element={<Inventory />} />

              <Route path="/customers" element={<Customers />} />
              <Route path="/expenses" element={<Expenses />} />
              <Route path="/orders" element={<Navigate to="/pos?bills=1" replace />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/archive" element={<Archive />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </PrinterProvider>
  )
}
