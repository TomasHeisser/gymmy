/** Guarda un archivo. En el iPhone, el menú Compartir permite dejarlo en Archivos o enviarlo a otra app. */
export async function saveFile(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] }) && navigator.maxTouchPoints > 0) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const link = Object.assign(document.createElement('a'), { href: url, download: file.name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
