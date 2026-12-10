import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { providerApi } from '../../api/endpoints'
import type { ProfileInput, Provider } from '../../api/types'
import { ProviderPhoto } from '../../components/ProviderPhoto'
import { useToast } from '../../components/Toast'
import { Button, ErrorState, Field, LoadingState, PageHeader, TextAreaField } from '../../components/ui'

export function ProfilePage() {
  const profile = useQuery({ queryKey: ['provider', 'profile'], queryFn: providerApi.profile })
  if (profile.isPending) return <LoadingState />
  if (profile.isError) return <ErrorState message={errorMessage(profile.error)} onRetry={() => profile.refetch()} />
  return <ProfileForm provider={profile.data} />
}

function ProfileForm({ provider }: { provider: Provider }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<ProfileInput>({ title: provider.title, description: provider.description ?? '', location: provider.location ?? '', noticeHours: provider.noticeHours })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => providerApi.updateProfile(form),
    onSuccess: () => {
      toast.success('Profile saved')
      queryClient.invalidateQueries()
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors)
        setFormError(null)
      } else {
        setFieldErrors({})
        setFormError(errorMessage(err))
      }
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    save.mutate()
  }

  return (
    <>
      <PageHeader title="Your profile" subtitle="This is what customers see when they browse providers." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <form onSubmit={submit} noValidate className="card space-y-5 p-5 sm:p-6">
          {formError && (
            <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
              {formError}
            </p>
          )}
          <Field label="Speciality" maxLength={60} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} error={fieldErrors.title} hint="For example Dentist or Career counsellor" />
          <TextAreaField label="About you" rows={3} maxLength={400} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} error={fieldErrors.description} />
          <Field label="Where" maxLength={100} value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} error={fieldErrors.location} />
          <Field
            label="Notice for cancelling (hours)"
            type="number"
            min={0}
            max={72}
            value={form.noticeHours}
            onChange={(e) => setForm((f) => ({ ...f, noticeHours: e.target.value }))}
            error={fieldErrors.noticeHours}
            hint="Later than this, a cancellation is marked late and the appointment cannot be moved"
          />
          <div className="flex justify-end">
            <Button type="submit" loading={save.isPending}>
              Save profile
            </Button>
          </div>
        </form>
        <aside aria-label="Preview" className="card h-fit p-5 text-center">
          <p className="mb-3 text-muted">How customers see you</p>
          <ProviderPhoto name={provider.name} title={form.title || provider.title} className="mx-auto size-24 text-3xl" />
          <h2 className="mt-3 font-display text-2xl font-medium">{provider.name}</h2>
          <p className="font-medium text-accent">{form.title}</p>
          {form.location && <p className="text-muted">{form.location}</p>}
          {form.description && <p className="mt-2">{form.description}</p>}
        </aside>
      </div>
    </>
  )
}
