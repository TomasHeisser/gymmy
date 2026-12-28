import { describe, expect, it } from 'vitest'
import {
  ageOn, type BodyData, caloriePlan, expectedRate, inRange, LIMITS, needsWeight, restingCalories, suggestAdjustment, weeklyAverages, weightTrend,
} from './nutrition'

const today = new Date(2026, 11, 21, 18) // Lunes
const body: BodyData = { heightCm: 180, birthDate: '1996-05-10', sex: 'male', activityLevel: 'moderate', goal: 'maintain' }
const plan = (changes: Partial<BodyData> = {}, weightKg = 80) => caloriePlan({ ...body, ...changes }, weightKg, today)!
const kg = (date: string, weightKg: number) => ({ date, weightKg })

describe('gasto y objetivo', () => {
  it('calcula la edad, también el día antes del cumpleaños', () => {
    expect(ageOn('2008-12-21', today)).toBe(18)
    expect(ageOn('2008-12-22', today)).toBe(17)
  })

  it('aplica Mifflin-St Jeor', () => {
    expect(restingCalories(80, 180, 30, 'male')).toBe(1780) // 800 + 1125 − 150 + 5
    expect(restingCalories(60, 165, 25, 'female')).toBe(1345.25) // 600 + 1031,25 − 125 − 161
  })

  it('suma actividad y objetivo', () => {
    expect(plan().expenditure).toBeCloseTo(2759) // 1780 × 1,55
    expect(plan().target).toBeCloseTo(2759)
    expect(plan({ goal: 'bulk' }).target).toBeCloseTo(3034.9) // + 10 %
    expect(plan({ goal: 'cut' }).target).toBeCloseTo(2345.15) // − 15 %
    expect(plan({ goal: 'bulk' })).toMatchObject({ low: 2900, high: 3200 }) // 2883 y 3187, a 50 kcal
  })

  it('reparte los macros sin pasarse del objetivo', () => {
    const { proteinG, fatG, carbsG, target } = plan({ goal: 'bulk' })
    expect(proteinG).toBeCloseTo(144) // 80 × 1,8
    expect(fatG).toBeCloseTo(67.44) // 20 % de 3034,9, más que 80 × 0,8 = 64
    expect(carbsG).toBeCloseTo(462.98) // (3034,9 − 576 − 606,98) / 4
    expect(proteinG * 4 + fatG * 9 + carbsG * 4).toBeCloseTo(target)
  })
})

describe('límites seguros', () => {
  it('no calcula calorías para menores de 18', () => {
    expect(caloriePlan({ ...body, birthDate: '2008-12-22' }, 80, today)).toBeNull()
    expect(caloriePlan({ ...body, birthDate: '2008-12-21' }, 80, today)).not.toBeNull()
  })

  it('con IMC menor a 18,5 no propone bajar', () => {
    expect(plan({ goal: 'cut' }, 59.9)).toMatchObject({ goal: 'maintain', isLowBmi: true }) // 59,9 / 3,24 = 18,49
    expect(plan({ goal: 'cut' }, 60)).toMatchObject({ goal: 'cut', isLowBmi: false }) // 18,52
  })

  it('limita el déficit a 500 kcal', () => {
    const big = plan({ goal: 'cut', heightCm: 200, activityLevel: 'very_high' }, 120)
    expect(big.expenditure - big.target).toBeCloseTo(500) // El 15 % serían 660
    expect(big.low).toBeGreaterThanOrEqual(big.expenditure - 500)
  })

  it('nunca propone menos que el gasto en reposo ni que 1200, salvo que se gaste menos', () => {
    for (const sex of ['male', 'female'] as const) {
      for (const activityLevel of ['sedentary', 'moderate', 'very_high'] as const) {
        for (const heightCm of [120, 150, 180, 230]) {
          for (const weightKg of [30, 50, 80, 150, 300]) {
            for (const birthDate of ['1930-01-01', '1980-01-01', '2005-01-01']) {
              const p = plan({ goal: 'cut', sex, activityLevel, heightCm, birthDate }, weightKg)
              const minimum = Math.min(p.expenditure, Math.max(p.resting, 1200))
              expect(p.target).toBeGreaterThanOrEqual(minimum)
              expect(p.low).toBeGreaterThanOrEqual(minimum)
              expect(p.high).toBeGreaterThanOrEqual(p.low)
            }
          }
        }
      }
    }
  })

  it('valida rangos', () => {
    expect(inRange(80, LIMITS.weightKg)).toBe(true)
    expect(inRange(8, LIMITS.weightKg)).toBe(false)
    expect(inRange(null, LIMITS.weightKg)).toBe(false)
    expect(inRange(1.8, LIMITS.heightCm)).toBe(false)
  })
})

describe('promedios y tendencia', () => {
  it('agrupa de lunes a domingo', () => {
    const weeks = weeklyAverages([kg('2026-12-21', 81), kg('2026-12-14', 80), kg('2026-12-20', 80.5)])
    expect(weeks).toMatchObject([
      { weekStart: '2026-12-14', averageKg: 80.25, count: 2 },
      { weekStart: '2026-12-21', averageKg: 81, count: 1 },
    ])
  })

  it('funciona con un solo peso por semana', () => {
    const trend = weightTrend([kg('2026-12-07', 80), kg('2026-12-14', 80.25), kg('2026-12-21', 80.5)], today)
    expect(trend).toEqual({ status: 'ready', kgPerWeek: expect.closeTo(0.25) })
  })

  it('una semana a medio cargar no distorsiona el ritmo', () => {
    // Sube 0,1 kg por día; la última semana tiene solo el lunes.
    const daily = Array.from({ length: 15 }, (_, i) => kg(`2026-12-${String(i + 7).padStart(2, '0')}`, 80 + i * 0.1))
    expect(weightTrend(daily, today)).toEqual({ status: 'ready', kgPerWeek: expect.closeTo(0.7) })
  })

  it('dice cuánto falta', () => {
    expect(weightTrend([], today)).toEqual({ status: 'missing_weeks', weeks: 3 })
    expect(weightTrend([kg('2026-12-14', 80), kg('2026-12-21', 80)], today)).toEqual({ status: 'missing_weeks', weeks: 1 })
    expect(weightTrend([kg('2026-12-13', 80), kg('2026-12-16', 80), kg('2026-12-21', 80)], today)).toEqual({ status: 'missing_days', days: 6 })
  })

  it('ignora los pesos anteriores a definir el objetivo', () => {
    const weights = [kg('2026-12-01', 80), kg('2026-12-07', 80), kg('2026-12-14', 80), kg('2026-12-21', 80)]
    expect(weightTrend(weights, today).status).toBe('ready')
    expect(weightTrend(weights, today, '2026-12-14')).toEqual({ status: 'missing_weeks', weeks: 1 })
  })

  it('no usa datos viejos', () => {
    expect(weightTrend([kg('2026-11-16', 80), kg('2026-11-23', 80), kg('2026-12-01', 80)], today)).toEqual({ status: 'stale' })
    expect(weightTrend([kg('2026-10-05', 80), kg('2026-10-12', 80), kg('2026-10-19', 80)], today)).toEqual({ status: 'missing_weeks', weeks: 3 })
  })
})

describe('ajuste', () => {
  it('estima el ritmo del objetivo', () => {
    expect(expectedRate(plan({ goal: 'bulk' }))).toBeCloseTo(0.25) // 275,9 × 7 / 7700
    expect(expectedRate(plan({ goal: 'cut' }))).toBeCloseTo(-0.376) // −413,85 × 7 / 7700
    expect(expectedRate(plan())).toBe(0)
  })

  it('no cambia nada si el ritmo se parece al esperado', () => {
    expect(suggestAdjustment(plan({ goal: 'bulk' }), 0.35, 80)).toEqual({ status: 'on_track' })
  })

  it('propone un cambio moderado', () => {
    expect(suggestAdjustment(plan({ goal: 'bulk' }), 0, 80)).toEqual({ status: 'add', kcal: 150 })
    expect(suggestAdjustment(plan({ goal: 'bulk' }), 0.8, 80)).toEqual({ status: 'reduce', kcal: 150 })
    expect(suggestAdjustment(plan({ goal: 'cut' }), -1.2, 80)).toEqual({ status: 'add', kcal: 150 })
  })

  it('uno guardado corrige el gasto y el objetivo, no el ritmo esperado', () => {
    const before = plan({ goal: 'bulk' })
    const after = plan({ goal: 'bulk', calorieAdjustment: 150 })
    expect(after.expenditure - before.expenditure).toBeCloseTo(150)
    expect(after.target - before.target).toBeCloseTo(150)
    expect(expectedRate(after)).toBeCloseTo(expectedRate(before))
  })

  it('varios hacia abajo no mueven el piso', () => {
    const cut = plan({ goal: 'cut', calorieAdjustment: -600 })
    expect(cut.floor).toBe(plan({ goal: 'cut' }).floor)
    expect(cut.target).toBe(cut.floor)
    expect(suggestAdjustment(cut, 1, 80)).toEqual({ status: 'at_limit' })
  })

  it('no propone bajar del límite ni comer menos con IMC bajo', () => {
    const cut = plan({ goal: 'cut' }) // 2345 contra un piso de 2259: queda lugar para 50
    expect(suggestAdjustment(cut, 0, 80)).toEqual({ status: 'reduce', kcal: 50 })
    const sedentary = plan({ goal: 'cut', activityLevel: 'sedentary' }) // 1816 contra 1780
    expect(suggestAdjustment(sedentary, 0, 80)).toEqual({ status: 'at_limit' })
    expect(suggestAdjustment(plan({ goal: 'bulk' }, 55), 1, 55)).toEqual({ status: 'at_limit' })
  })
})

describe('needsWeight', () => {
  const thursday = new Date(2026, 11, 31, 10)
  const at = (...dates: string[]) => dates.map((date) => ({ date, weightKg: 72 }))

  it('lo pide una vez por semana, hasta que se carga', () => {
    expect(needsWeight(at('2026-12-27', '2026-12-20'), thursday)).toBe(true)
    expect(needsWeight(at('2026-12-28', '2026-12-20'), thursday)).toBe(false)
  })

  it('no molesta a quien nunca lo registró ni a quien dejó de hacerlo', () => {
    expect(needsWeight([], thursday)).toBe(false)
    expect(needsWeight(at('2026-11-01'), thursday)).toBe(false)
  })
})
