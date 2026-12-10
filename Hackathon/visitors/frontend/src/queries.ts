import { useQueryClient } from '@tanstack/react-query'

/** Anything that changes a visit can change the lists, counts, the open visit, arrivals and the day's numbers. Refresh whichever are on screen. */
export function useRefreshAll(): () => void {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['gate', 'mine', 'visit', 'summary', 'arrivals', 'overstays', 'stats']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}
