import { Link, Navigate } from 'react-router-dom'
import { CartPanel } from '../../components/CartPanel'
import { PageHeader } from '../../components/ui'
import { useMediaQuery } from '../../hooks'

/** The cart as a page, for phones and tablets. On a wide screen the cart is the panel beside the menu, so this sends you there. */
export function CartPage() {
  const wide = useMediaQuery('(min-width: 1024px)')
  if (wide) return <Navigate to="/menu" replace />
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Your order" />
      <div className="card p-5">
        <CartPanel />
      </div>
      <p className="mt-6">
        <Link to="/menu" className="link">
          Back to the menu
        </Link>
      </p>
    </div>
  )
}
