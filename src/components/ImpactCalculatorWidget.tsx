import React, { useState } from 'react';
import { Calculator, Droplets, IndianRupee, Leaf, Utensils } from 'lucide-react';
import { calculateFoodImpact, IMPACT_ASSUMPTIONS } from '../utils/impactCalculator';

export const ImpactCalculatorWidget: React.FC = () => {
  const [kgInput, setKgInput] = useState<number>(25);
  const impact = calculateFoodImpact(kgInput);

  return (
    <div className="foodloop-card p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#10B981]">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-[#20251F] dark:text-[#FBF8F3]">              Food Waste Impact Calculator
            </h3>
            <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
              Estimate meals rescued &amp; environmental savings with transparent assumptions
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="impact-kg-slider" className="text-xs font-bold text-[#3D4A40] dark:text-[#C8D1CA] dark:text-slate-300">
            Surplus Food (kg):
          </label>
          <input
            id="impact-kg-slider"
            type="number"
            min={1}
            max={2000}
            value={kgInput}
            onChange={(e) => setKgInput(Math.max(0, Number(e.target.value)))}
            className="input-field !w-24 text-center font-bold"
          />
        </div>
      </div>

      <input
        aria-label="Food weight in kilograms"
        type="range"
        min={1}
        max={500}
        value={Math.min(500, kgInput)}
        onChange={(e) => setKgInput(Number(e.target.value))}
        className="w-full accent-[#FF5A5F] cursor-pointer"
      />

   
<div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
  <div className="rounded-xl bg-[#FFF1F2] dark:bg-rose-950/30 p-4">
    <Utensils className="w-4 h-4 text-[#FF5A5F] mb-1.5" />
    <div className="text-2xl font-extrabold text-[#143D2B] dark:text-white">{impact.mealsRescued}</div>
    <div className="text-xs font-medium text-[#454545] dark:text-slate-300">Meals Rescued</div>
  </div>

  <div className="rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/30 p-4">
    <Leaf className="w-4 h-4 text-[#10B981] mb-1.5" />
    <div className="text-2xl font-extrabold text-[#143D2B] dark:text-white">{impact.co2PreventedKg} kg</div>
    <div className="text-xs font-medium text-[#454545] dark:text-slate-300">CO₂e Prevented</div>
  </div>

  <div className="rounded-xl bg-sky-50 dark:bg-sky-950/30 p-4">
    <Droplets className="w-4 h-4 text-sky-600 mb-1.5" />
    <div className="text-2xl font-extrabold text-[#143D2B] dark:text-white">
      {impact.waterSavedLitres.toLocaleString('en-IN')} L
    </div>
    <div className="text-xs font-medium text-[#454545] dark:text-slate-300">Water Footprint Saved</div>
  </div>

  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 p-4">
    <IndianRupee className="w-4 h-4 text-amber-600 mb-1.5" />
    <div className="text-2xl font-extrabold text-[#143D2B] dark:text-white">
      ₹{impact.estimatedValueInr.toLocaleString('en-IN')}
    </div>
    <div className="text-xs font-medium text-[#454545] dark:text-slate-300">Community Meal Value</div>
  </div>
</div>

<p className="text-[11px] text-[#525E55] dark:text-[#AAB5AD] dark:text-[#96A299] border-t border-[#E4DACE] dark:border-[#2F3732] pt-3">
  <strong>Transparent Assumptions:</strong> {IMPACT_ASSUMPTIONS.kgPerMeal * 1000}g average Indian meal per serving •{' '}
  {IMPACT_ASSUMPTIONS.co2KgPerKgFood} kg CO₂e prevented per kg food rescued •{' '}
  {IMPACT_ASSUMPTIONS.waterLitresPerKgFood} L embedded agricultural water per kg • ₹{IMPACT_ASSUMPTIONS.inrValuePerMeal} average meal value.
</p>
</div>
  );
};
