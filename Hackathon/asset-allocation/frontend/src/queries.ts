import { useQueryClient } from '@tanstack/react-query'

/**
 * Anything that changes an asset or an assignment can leave the register, its counts, the open asset, the queue, people and the dashboard out of
 * date. This refreshes whichever of them are on screen.
 */
export function useRefreshAll(): () => void {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['assets', 'asset', 'counts', 'history', 'events', 'queue', 'employees', 'dashboard', 'mine', 'myHistory']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}
