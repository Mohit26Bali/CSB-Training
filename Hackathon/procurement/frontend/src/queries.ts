import { useQueryClient } from '@tanstack/react-query'

/** Anything that changes a request can change the lists, the open request, the totals and the dashboard. Refresh whichever are on screen. */
export function useRefreshAll(): () => void {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['review', 'mine', 'request', 'summary', 'dashboard', 'similar']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}
