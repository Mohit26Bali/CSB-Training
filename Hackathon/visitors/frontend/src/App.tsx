import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { homePathFor, RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import { InvitationsPage } from './pages/employee/InvitationsPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { GatePage } from './pages/security/GatePage'
import { ReportPage } from './pages/security/ReportPage'
import { VisitPage } from './pages/VisitPage'

function Home() {
  const { user } = useAuth()
  return <Navigate to={user ? homePathFor(user.role) : '/login'} replace />
}

function NotFound() {
  return (
    <main id="top" className="flex min-h-dvh flex-col items-center justify-center gap-2 px-4 text-center">
      <p className="font-display text-5xl text-muted">404</p>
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

      <Route element={<RequireRole role="EMPLOYEE" />}>
        <Route element={<Layout />}>
          <Route path="/invitations" element={<InvitationsPage />} />
          <Route path="/invitations/:id" element={<VisitPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="SECURITY_ADMIN" />}>
        <Route element={<Layout />}>
          <Route path="/gate" element={<GatePage />} />
          <Route path="/gate/reports" element={<ReportPage />} />
          <Route path="/gate/:id" element={<VisitPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
