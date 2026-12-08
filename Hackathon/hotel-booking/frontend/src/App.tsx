import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { homePathFor, RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import { BookingsAdminPage } from './pages/admin/BookingsAdminPage'
import { CalendarPage } from './pages/admin/CalendarPage'
import { DashboardPage } from './pages/admin/DashboardPage'
import { RoomsAdminPage } from './pages/admin/RoomsAdminPage'
import { MyBookingsPage } from './pages/guest/MyBookingsPage'
import { SearchPage } from './pages/guest/SearchPage'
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

      <Route element={<RequireRole role="CUSTOMER" />}>
        <Route element={<Layout />}>
          <Route path="/rooms" element={<SearchPage />} />
          <Route path="/bookings" element={<MyBookingsPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="HOTEL_ADMIN" />}>
        <Route element={<Layout />}>
          <Route path="/admin" element={<DashboardPage />} />
          <Route path="/admin/bookings" element={<BookingsAdminPage />} />
          <Route path="/admin/calendar" element={<CalendarPage />} />
          <Route path="/admin/rooms" element={<RoomsAdminPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
