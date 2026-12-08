import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { bookApi, loanApi, PAGE_SIZE } from '../../api/endpoints'
import type { Book } from '../../api/types'
import { BookCover } from '../../components/BookCover'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, PageHeader, SelectField, StatusBadge, Switch } from '../../components/ui'
import { copiesText } from '../../format'
import { useDebounced } from '../../hooks'

export function CataloguePage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [availableOnly, setAvailableOnly] = useState(false)
  const q = useDebounced(search)

  const books = useInfiniteQuery({
    queryKey: ['books', q, category, availableOnly],
    queryFn: ({ pageParam }) => bookApi.search(q || undefined, category || undefined, availableOnly, pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const categories = useQuery({ queryKey: ['categories'], queryFn: bookApi.categories })
  const items = books.data?.pages.flat() ?? []

  const reserve = useMutation({
    mutationFn: (book: Book) => loanApi.reserve(book.id),
    onSuccess: (l) => toast.success(`“${l.bookTitle}” is reserved. Collect it from the desk`),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => queryClient.invalidateQueries(), // copies may have changed under us
  })
  const filtered = search !== '' || category !== '' || availableOnly

  return (
    <>
      <PageHeader title="Catalogue" subtitle="Search the shelves, then reserve a copy. Collect it from the desk." />
      <div className="mb-5 flex flex-wrap items-end gap-4">
        <div className="min-w-56 flex-1">
          <Field label="Search" type="search" placeholder="Title, author or ISBN" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="w-56 max-w-full">
          <SelectField label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {(categories.data ?? []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex items-center gap-1 pb-0.5">
          <Switch checked={availableOnly} onChange={setAvailableOnly} label="Only books I can reserve now" />
          <span aria-hidden="true">Only books I can reserve now</span>
        </div>
      </div>

      {books.isPending ? (
        <LoadingState />
      ) : books.isError ? (
        <ErrorState message={errorMessage(books.error)} onRetry={() => books.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={filtered ? 'No books match your search' : 'The catalogue is empty'} hint={filtered ? 'Try fewer words, or another category.' : undefined} />
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-4 p-4">
              <BookCover title={b.title} author={b.author} category={b.category} className="h-28 w-20 shrink-0" />
              <div className="min-w-0 flex-1 basis-52 space-y-0.5">
                <h2 className="font-display text-xl font-medium leading-snug">{b.title}</h2>
                <p>{b.author}</p>
                <p className="text-muted">
                  {b.category}
                  {b.publishedYear && `, ${b.publishedYear}`}
                </p>
                {b.description && <p className="line-clamp-2 text-muted">{b.description}</p>}
              </div>
              <div className="flex min-w-40 flex-col items-start gap-2 sm:items-end">
                {b.myLoanStatus ? (
                  <StatusBadge status={b.myLoanStatus} label={b.myLoanStatus === 'RESERVED' ? 'You reserved it' : 'You have it'} />
                ) : (
                  <p className={`font-medium ${b.availableCopies > 0 ? 'text-ready' : 'text-bad'}`}>{b.availableCopies > 0 ? `${copiesText(b.availableCopies, b.totalCopies)}` : 'All copies out'}</p>
                )}
                {!b.myLoanStatus && (
                  <Button compact disabled={b.availableCopies === 0 || reserve.isPending} loading={reserve.isPending && reserve.variables?.id === b.id} onClick={() => reserve.mutate(b)} aria-label={`Reserve ${b.title}`}>
                    Reserve
                  </Button>
                )}
              </div>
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
    </>
  )
}
