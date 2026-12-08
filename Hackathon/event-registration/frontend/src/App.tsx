import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { homePathFor, RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import { DashboardPage } from './pages/admin/DashboardPage'
import { EventPage } from './pages/admin/EventPage'
import { EventsAdminPage } from './pages/admin/EventsAdminPage'
import { EventsPage } from './pages/employee/EventsPage'
import { MyRegistrationsPage } from './pages/employee/MyRegistrationsPage'
import { LoginPage } from './pages/LoginPage'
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

      <Route element={<RequireRole role="EMPLOYEE" />}>
        <Route element={<Layout />}>
          <Route path="/events" element={<EventsPage />} />
          <Route path="/registrations" element={<MyRegistrationsPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="EVENT_ADMIN" />}>
        <Route element={<Layout />}>
          <Route path="/admin" element={<DashboardPage />} />
          <Route path="/admin/events" element={<EventsAdminPage />} />
          <Route path="/admin/events/:id" element={<EventPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
