import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { homePathFor, RequireRole } from './auth/RequireRole'
import { CartProvider } from './cart/CartProvider'
import { Layout } from './components/Layout'
import { BoardPage } from './pages/admin/BoardPage'
import { MenuAdminPage } from './pages/admin/MenuAdminPage'
import { SalesPage } from './pages/admin/SalesPage'
import { CartPage } from './pages/customer/CartPage'
import { CheckoutPage } from './pages/customer/CheckoutPage'
import { MenuPage } from './pages/customer/MenuPage'
import { OrdersPage } from './pages/customer/OrdersPage'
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
    <CartProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route element={<RequireRole role="CUSTOMER" />}>
          <Route element={<Layout />}>
            <Route path="/menu" element={<MenuPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/orders" element={<OrdersPage />} />
          </Route>
        </Route>

        <Route element={<RequireRole role="RESTAURANT_ADMIN" />}>
          <Route element={<Layout />}>
            <Route path="/admin" element={<BoardPage />} />
            <Route path="/admin/menu" element={<MenuAdminPage />} />
            <Route path="/admin/sales" element={<SalesPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </CartProvider>
  )
}
