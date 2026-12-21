import { expect, it } from 'vitest'
import { isCloudConfigured, readCallback, startCloud } from './start'
import { getStatus } from './status'

it('sin variables de entorno no hace nada', async () => {
  expect(isCloudConfigured).toBe(false)
  await startCloud() // En Node no hay `window`: si intentara algo, cambiaría el estado.
  expect(getStatus()).toEqual({ phase: 'loading' })
})

it('reconoce la vuelta de Google y no la confunde con una ruta', () => {
  expect(readCallback({ search: '', hash: '#/datos' })).toBeNull()
  expect(readCallback({ search: '', hash: '' })).toBeNull()
  expect(readCallback({ search: '?code=abc', hash: '' })).toEqual({ code: 'abc', error: null })
  expect(readCallback({ search: '?error=access_denied&error_description=No+quiso', hash: '' })).toEqual({ code: null, error: 'No quiso' })
  expect(readCallback({ search: '', hash: '#error=server_error' })).toEqual({ code: null, error: 'server_error' })
})
