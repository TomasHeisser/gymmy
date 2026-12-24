import { useState } from 'react'
import { paths } from '../../app/route'
import { createRoutine } from '../../db/routines'
import { db } from '../../db/schema'
import { isCloudConfigured, loadCloud } from '../../sync/start'
import { useCloudStatus } from '../../sync/status'
import { NameForm } from '../routines/parts'
import { Title } from '../../ui/Title'

const card = 'w-full rounded-xl px-4 py-3 text-left disabled:opacity-50'

interface ChoiceProps {
  title: string
  hint: string
  /** La que conviene a casi todos. */
  isMain?: boolean
  disabled?: boolean
  onClick: () => void
}

function Choice({ title, hint, isMain = false, disabled, onClick }: ChoiceProps) {
  return (
    <button onClick={onClick} disabled={disabled} className={`${card} ${isMain ? 'bg-acento text-sobre-acento' : 'border border-linea'}`}>
      <span className="block text-xl font-semibold leading-tight">{title}</span>
      <span className={isMain ? 'text-sobre-acento-suave' : 'text-suave'}>{hint}</span>
    </button>
  )
}

/** Primera vez en este dispositivo: sin esto, alguien nuevo ve una rutina ajena sin saber de dónde salió. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const cloud = useCloudStatus()
  const [isNaming, setIsNaming] = useState(false)
  const [isLeaving, setIsLeaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function signIn() {
    setIsLeaving(true)
    setFailed(false)
    try {
      await (await loadCloud()).signIn()
    } catch (error) {
      console.error(error)
      setFailed(true)
      setIsLeaving(false)
    }
  }

  // Con la sesión recién iniciada, puede que la rutina propia esté por bajar.
  if (cloud.phase === 'signed-in' && cloud.activity === 'syncing') return <p role="status" className="mt-10 text-center text-suave">Buscando tus datos…</p>

  const canSignIn = isCloudConfigured && cloud.phase !== 'signed-in'
  return (
    <>
      <Title className="mt-6">Te damos la bienvenida a Gymmy</Title>
      <p className="mb-6 mt-2 text-suave">¿Cómo querés empezar?</p>
      {canSignIn && (
        <>
          <Choice isMain title="Iniciar sesión con Google" hint="Lo recomendado: guarda tus entrenamientos y, si ya usaste Gymmy, los trae" disabled={isLeaving} onClick={() => void signIn()} />
          <p className="mb-3 mt-6 text-suave">O sin cuenta. Podés iniciar sesión más adelante.</p>
        </>
      )}
      <div className="space-y-3">
        {isNaming ? (
          <NameForm
            label="Nombre de la rutina"
            save="Crear"
            onCancel={() => setIsNaming(false)}
            onSave={async (name) => {
              const id = await createRoutine(db, name)
              onDone()
              window.location.hash = paths.routine(id)
            }}
          />
        ) : (
          <Choice title="Crear mi rutina" hint="Si ya tenés una: elegís los días y los ejercicios" onClick={() => setIsNaming(true)} />
        )}
        <Choice title="Usar una rutina de ejemplo" hint="Para entrenar hoy mismo: Lower, Upper, Leg, Push y Pull. Se puede cambiar" onClick={onDone} />
      </div>
      {failed && <p role="alert" className="mt-4">No se pudo abrir el inicio de sesión. Revisá la conexión y probá de nuevo.</p>}
      <a href={paths.data} className="mt-4 inline-flex min-h-11 items-center font-semibold text-acento">Tengo un backup</a>
    </>
  )
}
