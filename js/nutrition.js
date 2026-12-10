// Nutrition math: daily totals, BMR/TDEE, calorie and macro targets.

import { sum, toKg } from './utils.js';

export function foodTotals(foods = []) {
  const t = (k) => sum(foods, f => (f[k] || 0) * (f.servings || 1));
  return { cal: t('cal'), protein: t('protein'), carbs: t('carbs'), fat: t('fat'), fiber: t('fiber'), sugar: t('sugar'), sodium: t('sodium') };
}

export const ACTIVITY = {
  sedentary: { label: 'Sedentary', desc: 'Desk job, little exercise', mult: 1.2 },
  light: { label: 'Lightly active', desc: 'Exercise 1–3 days/week', mult: 1.375 },
  moderate: { label: 'Moderately active', desc: 'Exercise 3–5 days/week', mult: 1.55 },
  active: { label: 'Very active', desc: 'Hard exercise 6–7 days/week', mult: 1.725 },
  very: { label: 'Athlete', desc: 'Physical job + training', mult: 1.9 },
};

/** Mifflin-St Jeor BMR. */
export function bmr({ weightKg, heightCm, age, sex }) {
  if (!weightKg || !heightCm || !age) return null;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'female' ? -161 : 5);
}

/**
 * Recommend calories & macros.
 * Fat loss: deficit from weekly rate (1 lb ≈ 3500 kcal), floored at a safe minimum.
 * Protein: ~0.8 g per lb of goal-ish bodyweight (1.8 g/kg), fat ~0.3 g/lb, rest carbs.
 */
export function recommend(profile, currentWeight, currentUnit) {
  const weightKg = toKg(currentWeight, currentUnit || profile.units);
  const b = bmr({ weightKg, heightCm: profile.heightCm, age: profile.age, sex: profile.sex });
  if (!b) return null;
  const tdee = b * (ACTIVITY[profile.activity]?.mult || 1.55);
  const rateKg = profile.units === 'kg' ? profile.weeklyRate : profile.weeklyRate * 0.4536;
  const dailyDelta = (rateKg * 7700) / 7;
  let cal = tdee;
  if (profile.goal === 'lose') cal = tdee - dailyDelta;
  if (profile.goal === 'gain') cal = tdee + Math.min(dailyDelta, 500);
  const floor = profile.sex === 'female' ? 1200 : 1500;
  cal = Math.max(floor, Math.round(cal / 10) * 10);
  const goalKg = profile.goalWeight ? toKg(profile.goalWeight, profile.units) : weightKg;
  const refKg = profile.goal === 'lose' ? (weightKg + goalKg) / 2 : weightKg;
  const protein = Math.round(refKg * 1.8 / 5) * 5;
  const fat = Math.round((cal * 0.27) / 9);
  const carbs = Math.max(50, Math.round((cal - protein * 4 - fat * 9) / 4));
  return { bmr: Math.round(b), tdee: Math.round(tdee), cal, protein, fat, carbs, unsafe: cal === floor };
}

export function bmi(weightKg, heightCm) {
  if (!weightKg || !heightCm) return null;
  return weightKg / ((heightCm / 100) ** 2);
}

export function bmiLabel(b) {
  if (!b) return '';
  if (b < 18.5) return 'Underweight';
  if (b < 25) return 'Healthy';
  if (b < 30) return 'Overweight';
  return 'Obese';
}

/** Estimated calories burned for a workout (MET × kg × hours). */
export function workoutCalories(met, weightKg, minutes) {
  if (!weightKg || !minutes) return 0;
  return Math.round(met * weightKg * (minutes / 60));
}

/** Rough calories from steps (≈0.04 kcal per step for 70 kg, scaled by weight). */
export function stepCalories(steps, weightKg = 75) {
  return Math.round((steps || 0) * 0.04 * (weightKg / 70));
}
