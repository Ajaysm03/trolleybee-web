import React, { useState } from 'react';
import { useNutritionScore } from '../../hooks/useNutritionScore';

interface NutritionBadgeProps {
  canonicalName: string;
}

export function NutritionBadge({ canonicalName }: NutritionBadgeProps) {
  const { score, label, color } = useNutritionScore(canonicalName);
  const [showTooltip, setShowTooltip] = useState(false);

  if (!score) return null;

  return (
    <span
      className="relative inline-flex items-center flex-shrink-0"
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
      onFocus={() => setShowTooltip(true)}
      onBlur={() => setShowTooltip(false)}
      tabIndex={0}
      aria-label={`Nutrition score: ${label}`}
    >
      {/* Colored dot */}
      <span
        className="inline-block rounded-full"
        style={{
          width: 8,
          height: 8,
          backgroundColor: color,
          boxShadow: `0 0 4px ${color}80`,
        }}
      />

      {/* Tooltip */}
      {showTooltip && (
        <span
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-[10px] font-medium text-white rounded-lg whitespace-nowrap z-50 pointer-events-none"
          style={{ backgroundColor: color }}
        >
          {label}
          {/* Tooltip arrow */}
          <span
            className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent"
            style={{ borderTopColor: color }}
          />
        </span>
      )}
    </span>
  );
}
