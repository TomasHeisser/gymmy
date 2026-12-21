import type { SupabaseClient } from '@supabase/supabase-js'
import { errorKind, type PushResult, type Remote, RemoteError } from './remote'

const TIMEOUT_MS = 20_000

export function supabaseRemote(client: SupabaseClient): Remote {
  async function call<T>(name: string, args: object): Promise<T> {
    const { data, error, status } = await client.rpc(name, args).abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    // Estado 0: el pedido no llegó a destino.
    if (error) throw new RemoteError(status === 0 ? 'network' : errorKind(error.code), error.message)
    return data as T
  }
  return {
    pull: (userId, after, limit) => call('sync_pull', { p_user: userId, p_after: after, p_limit: limit }),
    push: (userId, changes) => call<PushResult[]>('sync_push', { p_user: userId, p_changes: changes }),
  }
}
