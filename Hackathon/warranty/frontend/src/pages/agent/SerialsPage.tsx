import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { errorMessage } from '../../api/client'
import { agentApi } from '../../api/endpoints'
import { RemoveDialog } from '../../components/Dialogs'
import { Notice } from '../../components/parts'
import { Button, Field, PageHeader } from '../../components/ui'

export function SerialsPage() {
  const [serial, setSerial] = useState('')
  const [removing, setRemoving] = useState(false)
  const find = useMutation({ mutationFn: () => agentApi.bySerial(serial.trim()) })
  const held = find.data
  return (
    <>
      <PageHeader title="Serial numbers" subtitle="When a customer cannot register because someone else holds their serial number." />
      <form
        className="card flex flex-wrap items-end gap-3 p-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          if (serial.trim()) find.mutate()
        }}
      >
        <div className="min-w-0 flex-1">
          <Field label="Serial number" value={serial} onChange={(e) => setSerial(e.target.value)} maxLength={40} />
        </div>
        <Button type="submit" loading={find.isPending}>
          Find
        </Button>
      </form>
      <div className="mt-4 space-y-3">
        {find.isError && <Notice tone="bad">{errorMessage(find.error)}</Notice>}
        {held && (
          <section aria-label="Registered product" className="card space-y-2 p-4">
            <h2 className="break-words font-display text-lg font-semibold">
              {held.brand} {held.name}
            </h2>
            <p className="break-all text-muted">
              Serial {held.serialNumber}, registered by {held.ownerName}
            </p>
            {held.removable ? (
              <Button variant="danger" onClick={() => setRemoving(true)}>
                Remove this registration
              </Button>
            ) : (
              <Notice>It has claims, so it cannot be removed.</Notice>
            )}
          </section>
        )}
      </div>
      {removing && held && <RemoveDialog name={held.name} run={() => agentApi.release(held.id)} onClose={() => setRemoving(false)} onDone={() => find.reset()} />}
    </>
  )
}
