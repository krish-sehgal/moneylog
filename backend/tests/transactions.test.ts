import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import type { AddressInfo } from 'node:net'
import express from 'express'
import { Types } from 'mongoose'
import app from '../src/app.js'
import transactionRouter from '../src/router/transaction.router.js'
import { errorHandler } from '../src/middleware/errorHandler.js'
import { TransactionModel } from '../src/model/transaction.js'

// Exercise the real HTTP router and validation with an in-memory persistence
// substitute. The fixture supplies identities; actual unauthenticated requests
// are also checked against the application's real auth middleware below.
const owner = '111111111111111111111111'
const other = '222222222222222222222222'
const id = '333333333333333333333333'
const createdAt = '2026-01-01T00:00:00.000Z'
let records: Record<string, unknown>[] = []
let writes = 0
let failWrites = false
const originalUpdate = TransactionModel.findOneAndUpdate
const originalDelete = TransactionModel.deleteMany
const fixture = express()
fixture.use(express.json())
fixture.use((req, _res, next) => {
  const userId = req.header('x-test-user')
  if (userId) req.user = { id: userId, phone: '1234567890' }
  next()
})
fixture.use('/transactions', transactionRouter)
fixture.use(errorHandler)
const server = fixture.listen(0, '127.0.0.1')
const realServer = app.listen(0, '127.0.0.1')
let base: string

before(async () => {
  await Promise.all([server, realServer].map((instance) => instance.listening ? undefined : new Promise<void>((resolve) => instance.once('listening', resolve))))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  Object.assign(TransactionModel, {
    findOneAndUpdate(filter: { _id: Types.ObjectId; userId: Types.ObjectId }, update: { $set: Record<string, unknown> }) {
      writes++
      return { select: () => ({ lean: async () => {
        if (failWrites) throw new Error('Database unavailable')
        const record = records.find((item) => item._id === String(filter._id) && item.userId === String(filter.userId))
        if (!record) return null
        Object.assign(record, update.$set)
        return record
      } }) }
    },
    async deleteMany(filter: { userId: Types.ObjectId }) {
      writes++
      if (failWrites) throw new Error('Database unavailable')
      const count = records.length
      records = records.filter((item) => item.userId !== String(filter.userId))
      return { deletedCount: count - records.length }
    },
  })
})

after(async () => {
  TransactionModel.findOneAndUpdate = originalUpdate
  TransactionModel.deleteMany = originalDelete
  await Promise.all([server, realServer].map((instance) => new Promise<void>((resolve) => instance.close(() => resolve()))))
})

const patch = (data: unknown, user = owner, recordId = id) => fetch(`${base}/transactions/${recordId}`, {
  method: 'PATCH', headers: { 'Content-Type': 'application/json', 'x-test-user': user }, body: JSON.stringify(data),
})
const remove = () => fetch(`${base}/transactions`, { method: 'DELETE', headers: { 'x-test-user': owner } })

test('transaction updates and bulk deletion enforce validation and ownership', async () => {
  records = [
    { _id: id, userId: owner, amount: 100, entry: 'credit', notes: 'Original', createdAt },
    { _id: '444444444444444444444444', userId: other, amount: 200, createdAt },
  ]
  const date = '2026-03-02T10:15:00.000Z'
  let response = await patch({ amount: 0.5, date })
  assert.equal(response.status, 200)
  const updated = (await response.json()).data
  assert.equal(updated.amount, 0.5)
  assert.equal(updated.date, date)
  assert.equal(updated.createdAt, createdAt)
  assert.equal(updated.notes, 'Original')
  assert.equal(updated.entry, 'credit')

  for (const entry of ['debit', 'credit']) {
    const changed = await patch({ amount: 0.5, date, entry })
    assert.equal(changed.status, 200)
    assert.equal((await changed.json()).data.entry, entry)
  }
  assert.equal((await patch({ amount: 5, date, entry: 'transfer' })).status, 400)

  const previousWrites = writes
  for (const data of [{ amount: 0, date }, { amount: -1, date }, { amount: '5', date }, { amount: 5, date: 'invalid' }, { amount: 5 }, { amount: 5, date, userId: other }]) {
    assert.equal((await patch(data)).status, 400)
  }
  assert.equal((await patch({ amount: 5, date }, owner, 'invalid')).status, 400)
  assert.equal(writes, previousWrites)
  assert.equal((await patch({ amount: 5, date }, other)).status, 404)
  assert.equal((await patch({ amount: 5, date }, owner, '555555555555555555555555')).status, 404)
  assert.equal(records[0]?.amount, 0.5)

  failWrites = true
  assert.equal((await patch({ amount: 5, date })).status, 500)
  assert.equal((await remove()).status, 500)
  assert.equal(records.length, 2)
  failWrites = false
  response = await remove()
  assert.equal(response.status, 200)
  assert.equal((await response.json()).data.deletedCount, 1)
  assert.equal(records.length, 1)
  assert.equal(records[0]?.userId, other)
  assert.equal((await (await remove()).json()).data.deletedCount, 0)
})

test('real application rejects unauthenticated mutations', async () => {
  const realBase = `http://127.0.0.1:${(realServer.address() as AddressInfo).port}/api/v1/transactions`
  assert.equal((await fetch(`${realBase}/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: 10, date: createdAt }) })).status, 401)
  assert.equal((await fetch(realBase, { method: 'DELETE' })).status, 401)
})
