import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { homePathFor, RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import { JobsPage } from './pages/employee/JobsPage'
import { MyReferralsPage } from './pages/employee/MyReferralsPage'
import { LoginPage } from './pages/LoginPage'
import { RecruiterDashboardPage } from './pages/recruiter/RecruiterDashboardPage'
import { RecruiterJobsPage } from './pages/recruiter/RecruiterJobsPage'
import { RecruiterReferralsPage } from './pages/recruiter/RecruiterReferralsPage'
import { ReferralPage } from './pages/ReferralPage'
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

      <Route element={<RequireRole role="EMPLOYEE" />}>
        <Route element={<Layout />}>
          <Route path="/jobs" element={<JobsPage />} />
          <Route path="/referrals" element={<MyReferralsPage />} />
          <Route path="/referrals/:id" element={<ReferralPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="RECRUITER" />}>
        <Route element={<Layout />}>
          <Route path="/recruiter" element={<RecruiterDashboardPage />} />
          <Route path="/recruiter/referrals" element={<RecruiterReferralsPage />} />
          <Route path="/recruiter/referrals/:id" element={<ReferralPage />} />
          <Route path="/recruiter/jobs" element={<RecruiterJobsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
