import { useQueryClient } from '@tanstack/react-query'

/** Anything that changes a product or claim can change the lists, counts and the open claim. Refresh whichever are on screen. */
export function useRefreshAll(): () => void {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['products', 'mine', 'claim', 'summary', 'queue', 'counts']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}
