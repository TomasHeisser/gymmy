import { useState } from 'react'
import { CHANGES, hasUnseenChanges, markChangesSeen } from '../../app/changes'
import { switchVersion, useHasUpdate } from '../../app/update'
import { primary } from '../../ui/button-styles'
import { Sheet } from '../../ui/Sheet'
import { noticeRow, noticeText } from '../../ui/notice-styles'

/** Avisos de la app en Hoy. No van durante un entrenamiento: ahí nada tiene que interrumpir. */
export function Notices() {
  const hasUpdate = useHasUpdate()
  const [isUpdating, setIsUpdating] = useState(false)
  const [isNews, setIsNews] = useState(hasUnseenChanges)

  function closeNews() {
    markChangesSeen()
    setIsNews(false)
  }

  return (
    <>
      <div role="status">
        {hasUpdate && (
          <p className={`${noticeRow} mb-3 rounded-2xl bg-panel py-1 pl-4 pr-2`}>
            <span className={noticeText}>Hay una versión nueva</span>
            <button
              disabled={isUpdating}
              onClick={() => {
                setIsUpdating(true)
                switchVersion()
              }}
              className="min-h-11 shrink-0 px-2 font-semibold disabled:opacity-50"
            >
              {isUpdating ? 'Actualizando…' : 'Actualizar'}
            </button>
          </p>
        )}
      </div>
      {isNews && (
        <Sheet title="Qué cambió" onClose={closeNews}>
          <ul className="mb-4 mt-1 list-disc space-y-2 pl-5">{CHANGES.lines.map((line) => <li key={line}>{line}</li>)}</ul>
          <button onClick={closeNews} className={`${primary} w-full`}>Entendido</button>
        </Sheet>
      )}
    </>
  )
}
