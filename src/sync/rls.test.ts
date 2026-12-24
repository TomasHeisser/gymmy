import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  type Base, type BodyMeasurement, type BodyWeight, type Exercise, type Gym, GymmyDb, newRow, type Profile, type Routine,
  type RoutineDay, type RoutineExercise, type Session, type SessionExercise, type Settings, type TrainingWeek, type WorkoutSet,
} from '../db/schema'
import { fromRemote, remoteName, SYNC_TABLES, type SyncTable, toRemote } from './rows'
import { createServer, type TestServer } from './test-server'

const now = new Date('2026-12-21T21:00:00.123Z')
const at = now.toISOString()
const base = (id: string) => newRow(now, id)

interface Rows {
  gyms: Gym; exercises: Exercise; routines: Routine; routineDays: RoutineDay; routineExercises: RoutineExercise
  settings: Settings; trainingWeeks: TrainingWeek; sessions: Session; sessionExercises: SessionExercise; sets: WorkoutSet
  profile: Profile; bodyWeights: BodyWeight; bodyMeasurements: BodyMeasurement
}

/** Si se agrega un campo en schema.ts, esto deja de compilar; al completarlo, el test pide la columna en SQL. */
const SAMPLES: { [T in SyncTable]: Required<Rows[T]> } = {
  gyms: { ...base('g'), name: 'Gimnasio' },
  exercises: {
    ...base('e'), name: 'Remo', equipment: 'machine', primaryMuscle: 'lats', secondaryMuscles: ['biceps'], isUnilateral: true,
    usesTwoDumbbells: false, weightStepKg: 2.5, defaultRestSeconds: 180, notes: 'Asiento en 4',
  },
  routines: { ...base('r'), name: 'Rutina', gymId: 'g' },
  routineDays: { ...base('d'), routineId: 'r', name: 'Lower', position: 0, plannedWeekday: null },
  routineExercises: {
    ...base('re'), routineDayId: 'd', exerciseId: 'e', position: 0, sets: 3, repsMin: 8, repsMax: 12, repsBySet: [12, 10, 8], failureGoal: 'last', warmupSets: 2, restSeconds: null,
    initialWeightKg: 32.5, supersetGroup: 'a',
  },
  settings: { ...base('settings'), activeRoutineId: 'r', keepScreenOn: true },
  trainingWeeks: {
    ...base('w'), weekStart: '2026-12-21', routineId: 'r', isDeload: false, isPaused: true,
    plan: [{ dayId: 'd', dayName: 'Lower', exercises: [{ routineExerciseId: 're', exerciseId: 'e', sets: 3, repsMin: 8, repsMax: 12 }] }],
  },
  sessions: {
    ...base('s'), weekStart: '2026-12-21', date: '2026-12-21', gymId: 'g', routineDayId: 'd', dayName: 'Lower', startedAt: at,
    finishedAt: null, isBadDay: false, restStartedAt: at, restEndsAt: at, notes: '',
  },
  sessionExercises: {
    ...base('se'), sessionId: 's', exerciseId: 'e', routineExerciseId: null, position: 0, sets: 3, repsMin: 8, repsMax: 12, restSeconds: 180,
  },
  sets: { ...base('x'), deletedAt: at, sessionExerciseId: 'se', position: 0, type: 'working', weightKg: 101.25, reps: 8, toFailure: true, completedAt: at },
  profile: { ...base('profile'), heightCm: 170, birthDate: '2000-01-31', sex: 'female', activityLevel: 'light', goal: 'maintain', calorieAdjustment: -150 },
  bodyWeights: { ...base('bw'), date: '2026-12-21', weightKg: 70.4 },
  bodyMeasurements: { ...base('bm'), date: '2026-12-21', type: 'waist', valueCm: 80.5 },
}
const row = (table: SyncTable): Base => SAMPLES[table]

let server: TestServer
let ana: string
let beto: string
const push = (user: string, table: SyncTable, data: object = toRemote(row(table)), seq: number | null = null) =>
  server.remoteFor(user).push(user, [{ table: remoteName(table), base: seq, row: data as Record<string, unknown> }])

beforeAll(async () => {
  server = await createServer()
  ana = await server.addUser('ana@example.com')
  beto = await server.addUser('beto@example.com')
  for (const table of SYNC_TABLES) expect(await push(ana, table)).toMatchObject([{ status: 'ok' }])
})

it('todas las tablas de Dexie están en la sincronización', () => {
  expect([...SYNC_TABLES].sort()).toEqual(new GymmyDb('nombres').tables.map((t) => t.name).sort())
})

it('ninguna tabla queda sin RLS', async () => {
  const { rows } = await server.pg.query<{ name: string; rls: boolean }>(`
    select c.relname as name, c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private') and c.relkind = 'r'`)
  // Además, la lista de autorizados y los avisos de descanso.
  expect(rows).toHaveLength(SYNC_TABLES.length + 2)
  expect(rows.filter((r) => !r.rls)).toEqual([])
})

describe.each(SYNC_TABLES)('%s', (table) => {
  const name = remoteName(table)
  const id = row(table).id

  it('vuelve igual a como se guardó', async () => {
    const pulled = (await server.remoteFor(ana).pull(ana, 0, 1000)).find((r) => r.table === name)
    expect(fromRemote(pulled!.row)).toEqual(row(table))
  })

  it('no se leen ni modifican filas ajenas', async () => {
    expect(await server.as(beto, `select * from public.${name}`)).toEqual([])
    expect(await server.as(beto, `update public.${name} set updated_at = now(), deleted_at = now() returning id`)).toEqual([])
    expect(await server.as(ana, `select id from public.${name} where updated_at = $1`, [at])).toEqual([{ id }])
  })

  it('no se pueden crear filas a nombre de otro ni regalar las propias', async () => {
    const copy = `insert into public.${name} select (jsonb_populate_record(null::public.${name}, $1)).* returning user_id`
    // El servidor ignora el dueño que manda el cliente.
    expect(await server.as(beto, copy, [{ ...toRemote(row(table)), id: 'robo', user_id: ana }])).toEqual([{ user_id: beto }])
    expect(await server.as(beto, `update public.${name} set user_id = $1 returning user_id`, [ana])).toEqual([{ user_id: beto }])
    expect(await server.as(ana, `select id from public.${name}`)).toEqual([{ id }])
  })

  it('no se borra físicamente, ni lo propio', async () => {
    await expect(server.as(ana, `delete from public.${name}`)).rejects.toThrow('permission denied')
    await expect(server.as(ana, `truncate public.${name}`)).rejects.toThrow('permission denied')
  })

  it('sin iniciar sesión no hay acceso', async () => {
    await expect(server.as(null, `select * from public.${name}`)).rejects.toThrow('permission denied')
  })

  it('dos personas pueden tener el mismo id', async () => {
    expect(await push(beto, table)).toMatchObject([{ status: 'ok' }])
    expect(await server.as(ana, `select id from public.${name}`)).toEqual([{ id }])
  })
})

describe('lista de autorizados', () => {
  it('quien no está en la lista no ve ni guarda nada', async () => {
    const eva = await server.addUser('eva@example.com', { allowed: false })
    await expect(server.remoteFor(eva).pull(eva, 0, 10)).rejects.toMatchObject({ kind: 'not-allowed' })
    await expect(push(eva, 'gyms')).rejects.toMatchObject({ kind: 'not-allowed' })
    // Tampoco sin pasar por las funciones.
    for (const table of SYNC_TABLES) expect(await server.as(eva, `select * from public.${remoteName(table)}`)).toEqual([])
    await expect(server.as(eva, `insert into public.gyms (id, name, created_at, updated_at) values ('g', 'x', now(), now())`))
      .rejects.toThrow('row-level security')
  })

  it('no alcanza con registrarse con contraseña usando un mail autorizado', async () => {
    const fake = await server.addUser('ana@example.com', { provider: 'email' })
    await expect(server.remoteFor(fake).pull(fake, 0, 10)).rejects.toMatchObject({ kind: 'not-allowed' })
  })

  it('no distingue mayúsculas y sacar a alguien rige al instante', async () => {
    const leo = await server.addUser('Leo@Example.com')
    expect(await push(leo, 'gyms')).toMatchObject([{ status: 'ok' }])
    await server.pg.query(`delete from private.allowed_emails where email = 'leo@example.com'`)
    await expect(server.remoteFor(leo).pull(leo, 0, 10)).rejects.toMatchObject({ kind: 'not-allowed' })
    expect(await server.as(leo, 'select * from public.gyms')).toEqual([])
  })

  it('no se puede leer ni modificar desde la app', async () => {
    for (const user of [ana, null]) {
      await expect(server.as(user, 'select * from private.allowed_emails')).rejects.toThrow('permission denied')
      await expect(server.as(user, `insert into private.allowed_emails (email) values ('x@example.com')`)).rejects.toThrow('permission denied')
    }
  })
})

describe('invitar personas', () => {
  const people = (user: string | null) => server.as<{ email: string; is_admin: boolean; has_joined: boolean }>(user, 'select * from public.allowed_people()')
  const allow = (user: string | null, email: string | null) => server.as(user, 'select public.allow_person($1)', [email])
  const remove = (user: string | null, email: string) => server.as(user, 'select public.remove_person($1)', [email])
  let admin: string

  beforeAll(async () => {
    admin = await server.addUser('admin@example.com')
    await server.pg.query(`update private.allowed_emails set is_admin = true where email = 'admin@example.com'`)
  })

  it('quien administra invita, ve quién entró y quita', async () => {
    await allow(admin, ' Nora@Example.com ')
    await allow(admin, 'nora@example.com')
    const nora = async () => (await people(admin)).filter((p) => p.email === 'nora@example.com')
    expect(await nora()).toEqual([{ email: 'nora@example.com', is_admin: false, has_joined: false }])
    const id = await server.addUser('nora@example.com')
    expect(await nora()).toMatchObject([{ has_joined: true }])
    expect(await push(id, 'gyms')).toMatchObject([{ status: 'ok' }])
    await remove(admin, 'nora@example.com')
    expect(await nora()).toEqual([])
    await expect(push(id, 'gyms')).rejects.toMatchObject({ kind: 'not-allowed' })
  })

  it('los demás no ven la lista ni la cambian', async () => {
    const eva = await server.addUser('eva3@example.com', { allowed: false })
    // Un mail que administra, pero registrado con contraseña.
    const fake = await server.addUser('admin@example.com', { provider: 'email' })
    for (const user of [ana, eva, fake]) {
      expect(await people(user)).toEqual([])
      await expect(allow(user, 'x@example.com')).rejects.toThrow('Solo para quien administra')
      await expect(remove(user, 'ana@example.com')).rejects.toThrow('Solo para quien administra')
    }
    for (const call of [people(null), allow(null, 'x@example.com'), remove(null, 'ana@example.com')]) await expect(call).rejects.toThrow('permission denied')
    await expect(server.as(ana, 'select private.is_admin()')).rejects.toThrow('permission denied')
  })

  it('rechaza un mail inválido y no deja quitar a quien administra', async () => {
    for (const email of [null, '', 'nora', 'nora@example', 'a b@example.com', 'a@b@example.com']) await expect(allow(admin, email)).rejects.toThrow('Mail inválido')
    await remove(admin, 'admin@example.com')
    expect((await people(admin)).filter((p) => p.is_admin)).toHaveLength(1)
  })
})

describe('avisos de descanso', () => {
  // Lo mismo que hace la API con `resolution=merge-duplicates`.
  const save = (user: string | null, endsAt: string | null) => server.as(user, `
    insert into public.rest_alerts (device_id, ends_at) values ('00000000-0000-4000-8000-000000000001', $1)
    on conflict (user_id, device_id) do update set device_id = excluded.device_id, ends_at = excluded.ends_at`, [endsAt])
  const read = (user: string) => server.as(user, 'select ends_at from public.rest_alerts')

  it('cada persona anota, cancela y ve solo lo suyo', async () => {
    await save(ana, at)
    expect(await read(beto)).toEqual([])
    await save(beto, null)
    expect(await read(ana)).toEqual([{ ends_at: now }])
    await save(ana, null)
    expect(await read(ana)).toEqual([{ ends_at: null }])
  })

  it('no se puede anotar a nombre de otro', async () => {
    await expect(server.as(beto, `insert into public.rest_alerts (user_id, device_id) values ($1, gen_random_uuid())`, [ana])).rejects.toThrow('row-level security')
    await expect(server.as(beto, `update public.rest_alerts set user_id = $1`, [ana])).rejects.toThrow('row-level security')
  })

  it('sin iniciar sesión o sin autorización no hay acceso', async () => {
    const eva = await server.addUser('eva2@example.com', { allowed: false })
    await expect(save(eva, at)).rejects.toThrow('row-level security')
    await expect(save(null, at)).rejects.toThrow('permission denied')
    await expect(server.as(ana, 'delete from public.rest_alerts')).rejects.toThrow('permission denied')
  })
})

describe('sync_push y sync_pull', () => {
  it('sin iniciar sesión no se pueden usar', async () => {
    await expect(server.as(null, 'select public.sync_pull($1, 0)', [ana])).rejects.toThrow('permission denied')
    await expect(server.as(null, `select public.sync_push($1, '[]')`, [ana])).rejects.toThrow('permission denied')
  })

  it('rechaza los cambios si la cuenta del token no es la esperada', async () => {
    await expect(server.remoteFor(beto).push(ana, [])).rejects.toMatchObject({ kind: 'account-changed' })
    await expect(server.remoteFor(beto).pull(ana, 0, 10)).rejects.toMatchObject({ kind: 'account-changed' })
  })

  it('no pisa una versión que el dispositivo no conocía', async () => {
    const user = await server.addUser('cas@example.com')
    const [first] = await push(user, 'gyms')
    if (first?.status !== 'ok') throw new Error('no se guardó')
    const edited = { ...toRemote(row('gyms')), name: 'Otro' }
    expect(await push(user, 'gyms', edited)).toEqual([{ status: 'conflict' }])
    expect(await push(user, 'gyms', edited, first.seq)).toMatchObject([{ status: 'ok' }])
    expect(await push(user, 'gyms', edited, first.seq)).toEqual([{ status: 'conflict' }])
  })

  it('una fila inválida no frena a las demás', async () => {
    const user = await server.addUser('mal@example.com')
    const gym = toRemote(row('gyms'))
    const result = await server.remoteFor(user).push(user, [
      { table: 'gyms', base: null, row: { ...gym, name: null } },
      { table: 'gyms', base: null, row: { ...gym, nuevo: 1 } },
      { table: 'allowed_emails', base: null, row: {} },
      { table: 'gyms', base: null, row: gym },
    ])
    expect(result.map((r) => r.status)).toEqual(['error', 'error', 'error', 'ok'])
    expect(result[1]).toMatchObject({ message: 'Columna desconocida: gyms.nuevo' })
  })

  it('pagina en orden, sin saltear ni repetir', async () => {
    const remote = server.remoteFor(ana)
    const all = await remote.pull(ana, 0, 1000)
    const paged = []
    for (let after = 0; ; after = paged.at(-1)!.seq) {
      const page = await remote.pull(ana, after, 4)
      if (page.length === 0) break
      paged.push(...page)
    }
    expect(paged).toEqual(all)
    expect(all).toHaveLength(SYNC_TABLES.length)
  })
})
