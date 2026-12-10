import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status, retry } = useAuth()

  if (status === 'loading') {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-white px-6 text-black">
        <p role="status" className="text-sm">
          Checking session…
        </p>
      </main>
    )
  }

  if (status === 'error') {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-white px-6 text-center text-black">
        <p role="alert" className="text-sm">
          Unable to check your session. Please try again.
        </p>
        <button
          type="button"
          onClick={retry}
          className="bg-black px-6 py-3 text-sm text-white hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
        >
          Try again
        </button>
      </main>
    )
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace />
  }

  return children
}

export default ProtectedRoute
