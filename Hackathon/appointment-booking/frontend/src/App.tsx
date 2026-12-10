import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { homePathFor, RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import { AdminProviderPage } from './pages/admin/AdminProviderPage'
import { AdminPage } from './pages/admin/AdminPage'
import { MyAppointmentsPage } from './pages/customer/MyAppointmentsPage'
import { ProviderPage } from './pages/customer/ProviderPage'
import { ProvidersPage } from './pages/customer/ProvidersPage'
import { LoginPage } from './pages/LoginPage'
import { AppointmentsPage } from './pages/provider/AppointmentsPage'
import { CalendarPage } from './pages/provider/CalendarPage'
import { DashboardPage } from './pages/provider/DashboardPage'
import { HoursPage } from './pages/provider/HoursPage'
import { ProfilePage } from './pages/provider/ProfilePage'
import { RegisterPage } from './pages/RegisterPage'

function Home() {
  const { user } = useAuth()
  return <Navigate to={user ? homePathFor(user.role) : '/login'} replace />
}

function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="font-display text-6xl font-medium text-muted">404</p>
      <h1 className="text-xl font-semibold">That page doesn’t exist</h1>
      <Link to="/" className="btn btn-secondary">
        Go to the start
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

      <Route element={<RequireRole role="CUSTOMER" />}>
        <Route element={<Layout />}>
          <Route path="/providers" element={<ProvidersPage />} />
          <Route path="/providers/:id" element={<ProviderPage />} />
          <Route path="/appointments" element={<MyAppointmentsPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="SERVICE_PROVIDER" />}>
        <Route element={<Layout />}>
          <Route path="/provider" element={<DashboardPage />} />
          <Route path="/provider/calendar" element={<CalendarPage />} />
          <Route path="/provider/appointments" element={<AppointmentsPage />} />
          <Route path="/provider/profile" element={<ProfilePage />} />
          <Route path="/provider/hours" element={<HoursPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="ADMIN" />}>
        <Route element={<Layout />}>
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/providers/:id" element={<AdminProviderPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
