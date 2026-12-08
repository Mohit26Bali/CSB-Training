import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { homePathFor, RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import { BoardPage } from './pages/admin/BoardPage'
import { RequestsPage } from './pages/admin/RequestsPage'
import { ResidentsPage } from './pages/admin/ResidentsPage'
import { RoomsAdminPage } from './pages/admin/RoomsAdminPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { MyRoomPage } from './pages/student/MyRoomPage'
import { RoomsPage } from './pages/student/RoomsPage'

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

      <Route element={<RequireRole role="STUDENT" />}>
        <Route element={<Layout />}>
          <Route path="/my-room" element={<MyRoomPage />} />
          <Route path="/rooms" element={<RoomsPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="HOSTEL_ADMIN" />}>
        <Route element={<Layout />}>
          <Route path="/admin" element={<BoardPage />} />
          <Route path="/admin/requests" element={<RequestsPage />} />
          <Route path="/admin/residents" element={<ResidentsPage />} />
          <Route path="/admin/rooms" element={<RoomsAdminPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
