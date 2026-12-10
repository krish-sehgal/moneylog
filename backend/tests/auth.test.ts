import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { Types } from 'mongoose'
import { UserModel } from '../src/model/user.js'

test('login requires confirmation before creating an account', async (t) => {
  process.env.JWT_SECRET = 'local-auth-test-secret'
  process.env.JWT_EXPIRES_IN = '1h'
  const { default: app } = await import('../src/app.js')

  type StoredUser = { _id: Types.ObjectId; phone: string; password: string }
  const users = new Map<string, StoredUser>()
  const { findOne, create } = UserModel
  Object.assign(UserModel, {
    findOne({ phone }: { phone: string }) {
      return { select: async () => users.get(phone) ?? null }
    },
    async create(user: Omit<StoredUser, '_id'>) {
      const record = { ...user, _id: new Types.ObjectId() }
      users.set(user.phone, record)
      return record
    },
  })
  t.after(() => {
    Object.assign(UserModel, { findOne, create })
  })

  const server = app.listen(0, '127.0.0.1')
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())))
  await once(server, 'listening')
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/auth/login`
  const credentials = { phone: '0123456789', password: 'test-password' }
  const login = (body: typeof credentials & { confirmAccountCreation?: boolean | string }) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

  for (const body of [credentials, { ...credentials, confirmAccountCreation: false }]) {
    const response = await login(body)
    assert.equal(response.status, 409)
    assert.equal((await response.json()).code, 'ACCOUNT_CREATION_CONFIRMATION_REQUIRED')
    assert.equal(response.headers.get('set-cookie'), null)
  }
  assert.equal((await login({ ...credentials, confirmAccountCreation: 'true' })).status, 400)
  assert.equal(users.size, 0)

  const created = await login({ ...credentials, confirmAccountCreation: true })
  assert.equal(created.status, 201)
  assert.match(created.headers.get('set-cookie') ?? '', /^moneylog_token=/)
  assert.equal(users.size, 1)

  const signedIn = await login(credentials)
  assert.equal(signedIn.status, 200)
  assert.match(signedIn.headers.get('set-cookie') ?? '', /^moneylog_token=/)
  assert.equal((await login({
    ...credentials,
    password: 'wrong-password',
    confirmAccountCreation: true,
  })).status, 401)
  assert.equal(users.size, 1)
})
