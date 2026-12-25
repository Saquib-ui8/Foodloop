// Transparent calculation assumptions for India food rescue impact
export const IMPACT_ASSUMPTIONS = {
  kgPerMeal: 0.4, // Average 400g nutritious Indian meal per serving
  co2KgPerKgFood: 2.5, // UNEP/FAO food waste CO2e factor (~2.5 kg CO2e per kg rescued food)
  waterLitresPerKgFood: 850, // Embedded agricultural water footprint saved per kg food
  inrValuePerMeal: 45, // Conservative INR ₹45 value per rescued Indian meal
};

export interface ImpactBreakdown {
  kgDonated: number;
  mealsRescued: number;
  co2PreventedKg: number;
  waterSavedLitres: number;
  estimatedValueInr: number;
}

export function calculateFoodImpact(kgDonated: number, explicitServings?: number): ImpactBreakdown {
  const safeKg = Math.max(0, kgDonated);
  const mealsRescued =
    explicitServings && explicitServings > 0
      ? explicitServings
      : Math.round(safeKg / IMPACT_ASSUMPTIONS.kgPerMeal);

  return {
    kgDonated: Number(safeKg.toFixed(1)),
    mealsRescued,
    co2PreventedKg: Number((safeKg * IMPACT_ASSUMPTIONS.co2KgPerKgFood).toFixed(1)),
    waterSavedLitres: Math.round(safeKg * IMPACT_ASSUMPTIONS.waterLitresPerKgFood),
    estimatedValueInr: Math.round(mealsRescued * IMPACT_ASSUMPTIONS.inrValuePerMeal),
  };
}
