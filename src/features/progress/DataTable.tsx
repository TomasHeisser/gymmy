import type { ReactNode } from 'react'

interface Props {
  summary: string
  head: string[]
  rows: { key: string; cells: ReactNode[] }[]
  note?: string
}

/** Los mismos datos del gráfico, para leerlos exactos o con un lector de pantalla. */
export function DataTable({ summary, head, rows, note }: Props) {
  return (
    <details className="mt-2">
      <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">{summary}</summary>
      <div className="overflow-x-auto">
        <table className="w-full text-[0.9375rem] tabular-nums">
          <thead className="text-suave">
            <tr>{head.map((h, i) => <th key={i} scope="col" className={`py-2 font-normal ${i === 0 ? 'text-left' : 'pl-2 text-right'}`}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(({ key, cells }) => (
              <tr key={key} className="border-t border-linea">
                {cells.map((cell, i) => <td key={i} className={`py-2 ${i === 0 ? 'text-left' : 'pl-2 text-right'}`}>{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <p className="mt-2 text-[0.9375rem] text-suave">{note}</p>}
    </details>
  )
}
