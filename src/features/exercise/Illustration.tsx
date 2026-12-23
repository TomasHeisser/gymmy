/** Ejercicios del catálogo inicial con ilustración. El texto aclara en qué difiere el dibujo, si no es exactamente el mismo. */
const ILLUSTRATIONS: Record<string, string | null> = {
  hack: null, rdl: null, legExt: null, legCurl: null, adductor: null, crunch: null, inclineSmith: null, neutralPull: null,
  cableCross: null, legPress: null, calfPress: null, dbPress: null, shoulderPress: null, inclineDb: null,
  pecDeck: null, ohDb: null, pushdown: null, widePull: null, pullover: null, shrug: null, preacher: null, hammer: null,
  seatedRow: null, dbLateral: null, standingCalf: null,
  calfHack: 'en máquina de pie',
  tRow: 'sin apoyo de pecho',
  lateral: 'con mancuernas',
  bayesian: 'de frente a la polea',
  ohCable: 'a una mano',
  bulgarian: 'con barra libre',
}

const SEED = 'seed-ex-'

/** Al final de la pantalla, para no sumar scroll entre serie y serie. */
export function Illustration({ exerciseId, name }: { exerciseId: string; name: string }) {
  const key = exerciseId.startsWith(SEED) ? exerciseId.slice(SEED.length) : ''
  const difference = ILLUSTRATIONS[key]
  if (difference === undefined) return null
  return (
    <figure className="mt-8">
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
      <figcaption className="mt-2 text-sm text-suave">
        {difference && `En el dibujo, ${difference}. `}
        Ilustración de <a href="https://github.com/everkinetic/data" className="underline underline-offset-2">Everkinetic</a>,{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" className="underline underline-offset-2">CC BY-SA 4.0</a>
      </figcaption>
    </figure>
  )
}
