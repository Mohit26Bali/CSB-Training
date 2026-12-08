import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { homePathFor, RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import { BooksPage } from './pages/librarian/BooksPage'
import { DeskPage } from './pages/librarian/DeskPage'
import { LoansPage } from './pages/librarian/LoansPage'
import { LoginPage } from './pages/LoginPage'
import { CataloguePage } from './pages/member/CataloguePage'
import { ShelfPage } from './pages/member/ShelfPage'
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

      <Route element={<RequireRole role="MEMBER" />}>
        <Route element={<Layout />}>
          <Route path="/catalogue" element={<CataloguePage />} />
          <Route path="/shelf" element={<ShelfPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="LIBRARIAN" />}>
        <Route element={<Layout />}>
          <Route path="/desk" element={<DeskPage />} />
          <Route path="/desk/loans" element={<LoansPage />} />
          <Route path="/desk/books" element={<BooksPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
