import { workoutTags } from '../../domain/export'

export function Tags(workout: { isBadDay: boolean; isDeload: boolean }) {
  return workoutTags(workout).map((tag) => (
    <span key={tag} className="ml-2 inline-block whitespace-nowrap rounded-md border border-linea px-2 align-middle text-[0.9375rem] font-normal text-suave">{tag}</span>
  ))
}
