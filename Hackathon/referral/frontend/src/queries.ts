import { useQueryClient } from '@tanstack/react-query'

/** Anything that changes a referral or a job can change the lists, counts, the open referral and the dashboard. Refresh whichever are on screen. */
export function useRefreshAll(): () => void {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['jobs', 'mine', 'referrals', 'referral', 'summary', 'dashboard', 'skills']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}
