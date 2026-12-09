import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { homePathFor, RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/manager/DashboardPage'
import { RequestsPage } from './pages/manager/RequestsPage'
import { TechniciansPage } from './pages/manager/TechniciansPage'
import { RegisterPage } from './pages/RegisterPage'
import { MyRequestsPage } from './pages/resident/MyRequestsPage'

function Home() {
  const { user } = useAuth()
  return <Navigate to={user ? homePathFor(user.role) : '/login'} replace />
}

function NotFound() {
  return (
    <main id="top" className="flex min-h-dvh flex-col items-center justify-center gap-2 px-4 text-center">
      <p className="font-display text-5xl font-semibold text-muted">404</p>
      <p className="text-muted">That page does not exist.</p>
      <Link to="/" className="link">
        Go home
      </Link>
    </main>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<RequireRole role="RESIDENT" />}>
        <Route element={<Layout />}>
          <Route path="/requests" element={<MyRequestsPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="FACILITY_MANAGER" />}>
        <Route element={<Layout />}>
          <Route path="/manager" element={<DashboardPage />} />
          <Route path="/manager/requests" element={<RequestsPage />} />
          <Route path="/manager/technicians" element={<TechniciansPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
