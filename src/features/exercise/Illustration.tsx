/** Ejercicios del catálogo inicial con ilustración. El texto aclara en qué difiere el dibujo, si no es exactamente el mismo. */
const ILLUSTRATIONS: Record<string, string | null> = {
  hack: null, rdl: null, legExt: null, legCurl: null, adductor: null, crunch: null, inclineSmith: null, neutralPull: null,
  cableCross: null, legPress: null, calfPress: null, dbPress: null, shoulderPress: null, inclineDb: null,
  pecDeck: null, ohDb: null, pushdown: null, widePull: null, pullover: null, shrug: null, preacher: null, hammer: null,
  seatedRow: null, dbLateral: null, standingCalf: null,
  inclineBarbell: null, declineBarbell: null, dbFly: null, dip: null, pullUp: null, squat: null, ezCurl: null, bench: null,
  benchSmith: null, chestPress: null, pushUp: null, deadlift: null, dbRow: null, underhandPull: null, hyperext: null,
  barbellCurl: null, dbCurl: null, inclineCurl: null, cableCurl: null, concentration: null, frenchPress: null,
  barPushdown: null, closeGrip: null, benchDip: null, seatedCurl: null, smithSquat: null, lunge: null, abductor: null,
  kickback: null, seatedCalf: null, legRaise: null,
  calfHack: 'en máquina de pie',
  tRow: 'sin apoyo de pecho',
  lateral: 'con mancuernas',
  bayesian: 'de frente a la polea',
  ohCable: 'a una mano',
  bulgarian: 'con barra libre',
  bulgarianDb: 'con barra',
  chinUp: 'con agarre neutro',
  barbellRow: 'con agarre supino',
  barbellPress: 'sentado',
  dbShoulder: 'con el banco inclinado',
  rearFly: 'con la cabeza apoyada',
  abWheel: 'con una barra con discos',
}

const SEED = 'seed-ex-'

const keyOf = (exerciseId: string) => (exerciseId.startsWith(SEED) ? exerciseId.slice(SEED.length) : '')

export const ILLUSTRATION_ID = 'ilustracion'
export const hasIllustration = (exerciseId: string) => ILLUSTRATIONS[keyOf(exerciseId)] !== undefined

/** Al final de la pantalla, para no sumar scroll entre serie y serie. */
export function Illustration({ exerciseId, name }: { exerciseId: string; name: string }) {
  const key = keyOf(exerciseId)
  const difference = ILLUSTRATIONS[key]
  if (difference === undefined) return null
  return (
    <figure id={ILLUSTRATION_ID} className="mt-8">
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-panel p-4">
        {[1, 2].map((step) => (
          <img
            key={step}
            src={`${import.meta.env.BASE_URL}ejercicios/${key}-${step}.webp`}
            alt={`${name}, posición ${step}`}
            loading="lazy"
            // Dibujo negro sobre blanco: invertido, el fondo se funde con el panel.
            className="h-44 w-full object-contain mix-blend-screen invert"
          />
        ))}
      </div>
      <figcaption className="mt-2 text-[0.9375rem] text-suave">
        {difference && `En el dibujo, ${difference}. `}
        Ilustración de <a href="https://github.com/everkinetic/data" className="underline underline-offset-2">Everkinetic</a>,{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" className="underline underline-offset-2">CC BY-SA 4.0</a>
      </figcaption>
    </figure>
  )
}
