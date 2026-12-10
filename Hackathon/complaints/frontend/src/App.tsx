import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { homePathFor, RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import { QueuePage } from './pages/agent/QueuePage'
import { StatisticsPage } from './pages/agent/StatisticsPage'
import { ComplaintPage } from './pages/ComplaintPage'
import { MyComplaintsPage } from './pages/customer/MyComplaintsPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'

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

      <Route element={<RequireRole role={['CUSTOMER', 'SUPPORT_AGENT']} />}>
        <Route element={<Layout />}>
          <Route path="/complaints/:id" element={<ComplaintPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="CUSTOMER" />}>
        <Route element={<Layout />}>
          <Route path="/complaints" element={<MyComplaintsPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="SUPPORT_AGENT" />}>
        <Route element={<Layout />}>
          <Route path="/agent" element={<StatisticsPage />} />
          <Route path="/agent/queue" element={<QueuePage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
