import { useQueryClient } from '@tanstack/react-query'

/** Anything that changes a ticket can change the lists, counts, the open ticket, agent loads and the dashboard. Refresh whichever are on screen. */
export function useRefreshAll(): () => void {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['queue', 'counts', 'mine', 'ticket', 'agents', 'dashboard', 'similar']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}
