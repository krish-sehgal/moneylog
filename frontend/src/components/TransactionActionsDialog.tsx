import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Transaction } from '../pages/Home'
import { apiUrl } from '../lib/api'

function localDateTime(value: string) {
  const date = new Date(value)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

interface Props {
  transaction: Transaction | null
  onClose: () => void
  onUnauthorized: () => void
  onUpdated: (transaction: Transaction) => void
  onDeleted: () => void
}

export function TransactionActionsDialog({ transaction, onClose, onUnauthorized, onUpdated, onDeleted }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [amount, setAmount] = useState(transaction ? String(transaction.amount) : '')
  const [entry, setEntry] = useState<Transaction['entry']>(transaction?.entry ?? 'credit')
  const originalDate = transaction?.date ?? transaction?.createdAt
  const initialDate = originalDate ? localDateTime(originalDate) : ''
  const [date, setDate] = useState(initialDate)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const element = dialog.current!
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
      if (previousFocus instanceof HTMLElement) previousFocus.focus()
    }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError(null)
    const parsedAmount = Number(amount)
    const parsedDate = new Date(date)
    if (transaction && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
      setError('Enter an amount greater than 0.')
      return
    }
    if (transaction && (!date || Number.isNaN(parsedDate.getTime()))) {
      setError('Enter a valid date and time.')
      return
    }
    setSubmitting(true)
    try {
      const response = await fetch(apiUrl(`/api/v1/transactions${transaction ? `/${transaction._id}` : ''}`), {
        method: transaction ? 'PATCH' : 'DELETE',
        credentials: 'include',
        ...(transaction ? {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: parsedAmount,
            entry,
            date: date === initialDate ? originalDate : parsedDate.toISOString(),
          }),
        } : {}),
      })
      const body = await response.json().catch(() => null) as { message?: string; data?: Transaction } | null
      if (response.status === 401) {
        onUnauthorized()
        return
      }
      if (!response.ok) throw new Error(body?.message ?? 'Could not save your changes. Please try again.')
      if (transaction) {
        if (!body?.data) throw new Error('The updated log was not returned. Please try again.')
        onUpdated(body.data)
      } else {
        onDeleted()
      }
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your changes. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const buttonClass = 'min-h-11 rounded-lg px-5 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50'
  const fieldClass = 'mt-2 w-full min-w-0 rounded-lg border border-stone-300 bg-white p-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2'

  return (
    <dialog
      ref={dialog}
      aria-labelledby="transaction-action-title"
      aria-describedby={transaction ? undefined : 'delete-records-description'}
      onCancel={(event) => { event.preventDefault(); if (!submitting) onClose() }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-stone-200 bg-white p-0 text-stone-950 shadow-2xl backdrop:bg-stone-950/55"
    >
      <h2 id="transaction-action-title" className="border-b border-stone-200 px-5 py-5 text-2xl font-semibold tracking-tight sm:px-6">
        {transaction ? 'Edit log' : 'Delete all records?'}
      </h2>
      <form onSubmit={submit} noValidate className="space-y-5 p-5 sm:p-6" aria-busy={submitting}>
        {transaction ? (
          <fieldset disabled={submitting} className="space-y-5">
            <fieldset>
              <legend className="text-sm font-semibold">Type</legend>
              <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
                {(['credit', 'debit'] as const).map((option) => (
                  <label key={option} className="relative cursor-pointer">
                    <input
                      type="radio"
                      name="edit-entry"
                      value={option}
                      checked={entry === option}
                      onChange={() => setEntry(option)}
                      className="peer sr-only"
                    />
                    <span className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-transparent px-2 text-sm font-semibold text-stone-700 hover:bg-white/60 peer-checked:border-stone-200 peer-checked:bg-white peer-checked:text-stone-950 peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
                      <span aria-hidden="true">{option === 'credit' ? '+' : '−'}</span>
                      {option === 'credit' ? 'Money in' : 'Money out'}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="edit-amount" className="text-sm font-semibold">Amount (INR)</label>
              <input autoFocus id="edit-amount" type="number" inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="edit-date" className="text-sm font-semibold">Date and time</label>
              <input id="edit-date" type="datetime-local" required value={date} onChange={(event) => setDate(event.target.value)} className={fieldClass} />
            </div>
          </fieldset>
        ) : (
          <p id="delete-records-description" className="rounded-lg bg-red-50 p-4 text-sm leading-6 text-red-900">
            All your transaction records will be permanently deleted. This cannot be undone.
          </p>
        )}
        {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        <div className="flex flex-wrap justify-end gap-3 border-t border-stone-200 pt-5">
          <button type="button" autoFocus={!transaction} disabled={submitting} onClick={onClose} className={`${buttonClass} border border-black/30`}>Cancel</button>
          <button type="submit" disabled={submitting} className={`${buttonClass} text-white ${transaction ? 'bg-black hover:bg-black/85' : 'bg-red-700 hover:bg-red-800'}`}>
            {submitting ? (transaction ? 'Saving…' : 'Deleting…') : (transaction ? 'Save changes' : 'Delete all records')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
