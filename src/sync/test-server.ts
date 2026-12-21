import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { errorKind, type PushResult, type Remote, RemoteError } from './remote'

/** Lo mínimo de Supabase que usa la migración, con sus mismos permisos por defecto. */
const SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, email text);
  create table auth.identities (user_id uuid references auth.users (id) on delete cascade, provider text);
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  $$;
`

/** Postgres real, en memoria, con la migración que se usa en Supabase. */
export async function createServer() {
  const pg = await PGlite.create()
  await pg.exec(SUPABASE)
  const folder = new URL('../../supabase/migrations/', import.meta.url)
  for (const file of readdirSync(folder).sort()) await pg.exec(readFileSync(new URL(file, folder), 'utf8'))

  /** Ejecuta como lo haría la API: con el rol y la cuenta del token. */
  async function as<T = Record<string, unknown>>(userId: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
    return pg.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [userId ? JSON.stringify({ sub: userId }) : ''])
      await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
      return (await tx.query<T>(sql, params)).rows
    })
  }

  async function addUser(email: string, { allowed = true, provider = 'google' } = {}): Promise<string> {
    const id = crypto.randomUUID()
    await pg.query('insert into auth.users values ($1, $2)', [id, email])
    await pg.query('insert into auth.identities values ($1, $2)', [id, provider])
    if (allowed) await pg.query('insert into private.allowed_emails (email) values (lower($1)) on conflict do nothing', [email])
    return id
  }

  /** `session` es la cuenta del token, que puede no ser la que cree estar usando el motor. */
  function remoteFor(session: string): Remote {
    async function call<T>(sql: string, params: unknown[]): Promise<T> {
      try {
        return (await as<{ result: T }>(session, sql, params))[0]!.result
      } catch (error) {
        throw new RemoteError(errorKind((error as { code?: string }).code), (error as Error).message)
      }
    }
    return {
      pull: (userId, after, limit) => call('select public.sync_pull($1, $2, $3) as result', [userId, after, limit]),
      push: (userId, changes) => call<PushResult[]>('select public.sync_push($1, $2::jsonb) as result', [userId, JSON.stringify(changes)]),
    }
  }

  return { pg, as, addUser, remoteFor }
}

export type TestServer = Awaited<ReturnType<typeof createServer>>
