import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { homePathFor, RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import { AllocationsPage } from './pages/admin/AllocationsPage'
import { LotPage } from './pages/admin/LotPage'
import { RequestsPage } from './pages/admin/RequestsPage'
import { SlotsAdminPage } from './pages/admin/SlotsAdminPage'
import { FreeSlotsPage } from './pages/employee/FreeSlotsPage'
import { MyParkingPage } from './pages/employee/MyParkingPage'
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
          <Route path="/my-parking" element={<MyParkingPage />} />
          <Route path="/slots" element={<FreeSlotsPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="PARKING_ADMIN" />}>
        <Route element={<Layout />}>
          <Route path="/admin" element={<LotPage />} />
          <Route path="/admin/requests" element={<RequestsPage />} />
          <Route path="/admin/allocations" element={<AllocationsPage />} />
          <Route path="/admin/slots" element={<SlotsAdminPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
