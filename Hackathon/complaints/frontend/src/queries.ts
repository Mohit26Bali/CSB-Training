import { useQueryClient } from '@tanstack/react-query'

/**
 * Anything that changes a complaint can leave the lists, its counts, the open complaint, the agents' loads and the statistics out of date.
 * This refreshes whichever of them are on screen.
 */
export function useRefreshAll(): () => void {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['queue', 'counts', 'mine', 'complaint', 'agents', 'statistics', 'similar']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}
