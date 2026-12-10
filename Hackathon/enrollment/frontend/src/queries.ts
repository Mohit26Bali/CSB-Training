import { useQueryClient } from '@tanstack/react-query'

/** Anything that moves a seat can change course counts, both lists, a roster, a history and the dashboard. Refresh whichever are on screen. */
export function useRefreshAll(): () => void {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['courses', 'mine', 'enrollments', 'roster', 'history', 'dashboard', 'categories']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}
