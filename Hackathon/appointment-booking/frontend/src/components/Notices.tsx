import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { noticeApi } from '../api/endpoints'
import { formatDate } from '../format'
import { Button, Modal } from './ui'

/** What changed since you last looked. Opening the list marks it read. */
export function Notices() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const list = useQuery({ queryKey: ['notices'], queryFn: noticeApi.latest, refetchInterval: 30_000 })
  const unread = list.data?.unread ?? 0
  const close = () => {
    setOpen(false)
    void noticeApi.markRead().then(() => queryClient.invalidateQueries({ queryKey: ['notices'] }))
  }
  return (
    <>
      <button type="button" className="btn btn-secondary btn-compact" onClick={() => setOpen(true)}>
        Notices
        {unread > 0 && (
          <span className="ml-2 min-w-6 bg-accent px-1.5 py-0.5 text-center text-[0.8125rem] font-semibold leading-none text-accent-ink">
            {unread}
            <span className="sr-only"> unread</span>
          </span>
        )}
      </button>
      {open && (
        <Modal title="Notices" onClose={close} dismissOnBackdrop>
          {list.data?.items.length ? (
            <ul className="max-h-96 divide-y divide-line overflow-y-auto" tabIndex={0} aria-label="Notice list">
              {list.data.items.map((n) => (
                <li key={n.id} className="py-2">
                  <p className={n.read ? '' : 'font-semibold'}>{n.message}</p>
                  <p className="text-sm text-muted">{formatDate(n.createdAt)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">Nothing yet.</p>
          )}
          <div className="mt-4 flex justify-end">
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
