import { useQueryClient } from '@tanstack/react-query'

/** Anything that changes a claim can change both lists, the totals, the history and the dashboard. Refresh whichever are on screen. */
export function useRefreshAll(): () => void {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['mine', 'summary', 'claims', 'history', 'dashboard']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}
