import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { agentApi, productApi } from '../api/endpoints'
import { useRefreshAll } from '../queries'
import { Notice } from './parts'
import { Button, Field, LoadingState, Modal } from './ui'

/** Fetched with the sign-in token and shown from memory, so a receipt never has a public address. */
function Preview({ productId, name, agent, onClose }: { productId: number; name: string; agent: boolean; onClose: () => void }) {
  const data = useQuery({ queryKey: ['receipt', productId], queryFn: () => (agent ? agentApi.receipt(productId) : productApi.receipt(productId)), gcTime: 0 })
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!data.data) return
    const made = URL.createObjectURL(data.data)
    // an object URL is an external resource that must be made and released with the effect
    // eslint-disable-next-line react/set-state-in-effect
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [data.data])
  return (
    <Modal title={name} onClose={onClose} dismissOnBackdrop>
      {data.isLoading && <LoadingState label="Loading the file…" />}
      {data.isError && <Notice tone="bad">{errorMessage(data.error)}</Notice>}
      {url && (
        <div className="space-y-3">
          {name.endsWith('.pdf') ? <iframe src={url} title={name} className="h-96 w-full border border-line" /> : <img src={url} alt={name} className="max-h-96 w-full object-contain" />}
          <a href={url} download={name} className="btn btn-secondary btn-compact">
            Download
          </a>
        </div>
      )}
      <Button variant="secondary" className="mt-3" onClick={onClose}>
        Close
      </Button>
    </Modal>
  )
}

/** The proof of purchase of one product: see it, and (for its owner) add or replace it. */
export function Receipt({ productId, file, label, agent, canUpload }: { productId: number; file: string | null; label: string; agent?: boolean; canUpload?: boolean }) {
  const refresh = useRefreshAll()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const add = useMutation({
    mutationFn: (chosen: File) => productApi.upload(productId, chosen),
    onSuccess: () => {
      setError(null)
      refresh()
    },
    onError: (e) => setError(e instanceof ApiError && e.fieldErrors.file ? e.fieldErrors.file : errorMessage(e)),
  })
  return (
    <div className="space-y-2">
      {file ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 break-all text-sm">Receipt: {file}</span>
          <Button variant="secondary" compact onClick={() => setOpen(true)} aria-label={`View receipt for ${label}`}>
            View
          </Button>
        </div>
      ) : (
        <p className="text-sm font-semibold text-[var(--asked)]">No proof of purchase yet</p>
      )}
      {canUpload && (
        <Field
          label={`${file ? 'Replace' : 'Add'} the receipt for ${label}`}
          hint="PDF, JPEG or PNG, up to 5 MB"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          disabled={add.isPending}
          onChange={(e) => {
            const chosen = e.target.files?.[0]
            if (chosen) add.mutate(chosen)
            // so choosing the same file again is a change too
            e.target.value = ''
          }}
        />
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-bad">
          {error}
        </p>
      )}
      {open && file && <Preview productId={productId} name={file} agent={!!agent} onClose={() => setOpen(false)} />}
    </div>
  )
}
