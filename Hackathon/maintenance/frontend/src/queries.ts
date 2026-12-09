import { useQueryClient } from '@tanstack/react-query'

/**
 * After anything changes a request (assigning, a status move, a note, a cancel...) the queue, the tab counts, a resident's list, the open
 * request, its history, the technicians' loads and the dashboard can all be out of date. This refreshes whichever of them are on screen.
 */
export function useRefreshAll(): () => void {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['queue', 'counts', 'mine', 'request', 'events', 'technicians', 'dashboard', 'similar']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}
