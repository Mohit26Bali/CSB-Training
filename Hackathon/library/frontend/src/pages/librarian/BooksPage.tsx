import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { bookApi, librarianApi, PAGE_SIZE } from '../../api/endpoints'
import type { Book, BookInput } from '../../api/types'
import { BookCover } from '../../components/BookCover'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, TextAreaField } from '../../components/ui'
import { copiesText, latestYear } from '../../format'
import { useDebounced } from '../../hooks'

export function BooksPage() {
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Book | 'new' | null>(null)
  const q = useDebounced(search)
  const books = useInfiniteQuery({
    queryKey: ['books', q, '', false],
    queryFn: ({ pageParam }) => bookApi.search(q || undefined, undefined, false, pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const items = books.data?.pages.flat() ?? []

  return (
    <>
      <PageHeader title="Books" subtitle="The catalogue. Add titles, fix details and change the number of copies." actions={<Button onClick={() => setEditing('new')}>Add a book</Button>} />
      <div className="mb-4 max-w-md">
        <Field label="Search" type="search" placeholder="Title, author or ISBN" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {books.isPending ? (
        <LoadingState />
      ) : books.isError ? (
        <ErrorState message={errorMessage(books.error)} onRetry={() => books.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="No books found" />
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-4 p-3">
              <BookCover title={b.title} author={b.author} category={b.category} className="h-20 w-14 shrink-0" />
              <div className="min-w-0 flex-1 basis-52">
                <h2 className="font-semibold leading-snug">{b.title}</h2>
                <p>{b.author}</p>
                <p className="text-muted">
                  <span className="font-mono">{b.isbn}</span> · {b.category}
                </p>
              </div>
              <p className="font-medium">{copiesText(b.availableCopies, b.totalCopies)}</p>
              <Button compact variant="secondary" onClick={() => setEditing(b)} aria-label={`Edit ${b.title}`}>
                Edit
              </Button>
            </li>
          ))}
        </ul>
      )}
      {books.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" loading={books.isFetchingNextPage} onClick={() => books.fetchNextPage()}>
            Show more
          </Button>
        </div>
      )}
      {editing && <BookFormModal book={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function BookFormModal({ book, onClose }: { book: Book | null; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const categories = useQuery({ queryKey: ['categories'], queryFn: bookApi.categories })
  const [newest] = useState(() => latestYear(new Date()))
  const [form, setForm] = useState<BookInput>({
    title: book?.title ?? '',
    author: book?.author ?? '',
    isbn: book?.isbn ?? '',
    category: book?.category ?? '',
    description: book?.description ?? '',
    publishedYear: book?.publishedYear ?? '',
    totalCopies: book?.totalCopies ?? 1,
  })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => (book ? librarianApi.updateBook(book.id, form) : librarianApi.createBook(form)),
    onSuccess: (saved) => {
      toast.success(book ? `Saved “${saved.title}”` : `Added “${saved.title}”`)
      queryClient.invalidateQueries()
      onClose()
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
  const set = (key: keyof BookInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    save.mutate()
  }

  return (
    <Modal title={book ? 'Edit book' : 'Add a book'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && (
          <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {formError}
          </p>
        )}
        <Field label="Title" maxLength={150} value={form.title} onChange={set('title')} error={fieldErrors.title} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Author" maxLength={100} value={form.author} onChange={set('author')} error={fieldErrors.author} />
          <Field label="ISBN" placeholder="978-0-13-468599-1" maxLength={20} value={form.isbn} onChange={set('isbn')} error={fieldErrors.isbn} hint="10 or 13 digits; the last digit is checked" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Category" list="categories" maxLength={40} value={form.category} onChange={set('category')} error={fieldErrors.category} hint="Matches an existing one, ignoring capitals" />
          <Field label="Year (optional)" type="number" max={newest} value={form.publishedYear} onChange={set('publishedYear')} error={fieldErrors.publishedYear} />
          <Field label="Copies" type="number" min={1} max={100} value={form.totalCopies} onChange={set('totalCopies')} error={fieldErrors.totalCopies} />
        </div>
        <datalist id="categories">
          {(categories.data ?? []).map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <TextAreaField label="Description (optional)" rows={3} maxLength={1000} value={form.description} onChange={set('description')} error={fieldErrors.description} />
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Back
          </Button>
          <Button type="submit" loading={save.isPending}>
            {book ? 'Save changes' : 'Add book'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
