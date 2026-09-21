/**
 * AEGIS ScoreCell Component
 * Score cells: mono, tabular-nums, 3px radius, colored by threshold:
 * >=90 uses --ok text on --ok-bg
 * 80-89 uses --warning text on --warning-bg
 * <80 uses --critical text on --critical-bg
 */

import React from 'react';

interface ScoreCellProps {
  score: number | null | undefined;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const ScoreCell: React.FC<ScoreCellProps> = ({ score, className = '', size = 'md' }) => {
  if (score === null || score === undefined) {
    return (
      <span className={`inline-flex items-center px-1.5 py-0.5 rounded-[3px] font-mono text-muted bg-raised border border-line ${className}`}>
        N/A
      </span>
    );
  }

  let colorClass = 'text-critical bg-critical-bg';
  if (score >= 90) {
    colorClass = 'text-ok bg-ok-bg';
  } else if (score >= 80) {
    colorClass = 'text-warning bg-warning-bg';
  }

  const sizeClasses = {
    sm: 'text-[11px] px-1.5 py-0.5',
    md: 'text-xs px-2 py-0.5',
    lg: 'text-sm px-2.5 py-1',
  };

  return (
    <span
      className={`inline-flex items-center justify-center font-mono tabular-nums font-medium rounded-[3px] ${colorClass} ${sizeClasses[size]} ${className}`}
    >
      {score.toFixed(1)}%
    </span>
  );
};
