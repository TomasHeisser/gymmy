import { type ReactNode, useState } from 'react'
import { EditError } from '../../domain/routine-edits'
import { formatClock } from '../../ui/format'
import { danger, primary, secondary } from '../../ui/button-styles'
import { input } from './styles'

/** Ejecuta una edición y, si falla, guarda el motivo para mostrarlo. */
export function useAction() {
  const [error, setError] = useState<string | null>(null)
  async function run(action: () => Promise<unknown>) {
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(e instanceof EditError ? e.message : 'No se pudo guardar. Probá de nuevo.')
    }
  }
  return { error, run }
}

export function ErrorText({ children }: { children: string | null }) {
  // El contenedor existe siempre: si no, el lector de pantalla puede no anunciar el texto.
  return <div role="alert">{children && <p className="mt-3 rounded-xl border border-acento px-4 py-3">{children}</p>}</div>
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className="-ml-2 inline-block px-2 py-2.5 font-semibold text-acento">‹ {children}</a>
}

export function ActiveBadge() {
  return <span className="shrink-0 rounded-lg border border-acento px-2 py-0.5 text-[0.9375rem] font-semibold text-acento">Activa</span>
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-suave">{hint}</span>}
    </label>
  )
}

interface TextProps {
  value: string
  placeholder?: string
  onChange: (value: string) => void
}

export function TextInput({ value, placeholder, onChange }: TextProps) {
  return <input type="text" autoComplete="off" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={`${input} h-12`} />
}

interface SelectProps {
  value: string
  options: [value: string, label: string][]
  onChange: (value: string) => void
}

export function Select({ value, options, onChange }: SelectProps) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={`${input} h-12`}>
      {options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
  )
}

/** De 0:15 a 6:00. */
const REST_SECONDS = Array.from({ length: 24 }, (_, i) => (i + 1) * 15)

interface RestProps {
  value: number | null
  /** Descanso que vale con `null`. Sin esto, hay que elegir uno. */
  inherited?: number
  onChange: (seconds: number | null) => void
}

export function RestSelect({ value, inherited, onChange }: RestProps) {
  const seconds = value === null || REST_SECONDS.includes(value) ? REST_SECONDS : [...REST_SECONDS, value].sort((a, b) => a - b)
  const options = seconds.map((s): [string, string] => [String(s), formatClock(s)])
  if (inherited !== undefined) options.unshift(['', `${formatClock(inherited)}, como el ejercicio`])
  return <Select value={value === null ? '' : String(value)} options={options} onChange={(v) => onChange(v === '' ? null : Number(v))} />
}

interface NameFormProps {
  label: string
  initial?: string
  save?: string
  onSave: (name: string) => Promise<unknown>
  onCancel: () => void
}

export function NameForm({ label, initial = '', save = 'Guardar', onSave, onCancel }: NameFormProps) {
  const [name, setName] = useState(initial)
  const { error, run } = useAction()
  return (
    <form
      className="rounded-xl bg-panel p-4"
      onSubmit={(e) => {
        e.preventDefault()
        void run(() => onSave(name))
      }}
    >
      <Field label={label}><TextInput value={name} onChange={setName} /></Field>
      <ErrorText>{error}</ErrorText>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button type="button" onClick={onCancel} className={secondary}>Cancelar</button>
        <button className={primary}>{save}</button>
      </div>
    </form>
  )
}

interface ConfirmProps {
  text: string
  confirm: string
  onConfirm: () => void
  onCancel: () => void
}

export function Confirm({ text, confirm, onConfirm, onCancel }: ConfirmProps) {
  return (
    <div role="group" aria-label="Confirmar" className="mt-3 rounded-xl border border-linea bg-panel p-4">
      <p className="mb-3">{text}</p>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" autoFocus onClick={onCancel} className={secondary}>Cancelar</button>
        <button type="button" onClick={onConfirm} className={danger}>{confirm}</button>
      </div>
    </div>
  )
}
