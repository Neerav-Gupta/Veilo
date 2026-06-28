import React from 'react';

interface ProgressBarProps {
  value: number;
  label?: string;
  sublabel?: string;
  color?: 'violet' | 'green' | 'blue' | 'red';
  size?: 'sm' | 'md';
  showPercent?: boolean;
}

const gradients = {
  violet: 'linear-gradient(90deg, #A78BFA, #6366F1)',
  green:  'linear-gradient(90deg, #16A34A, #22C55E)',
  blue:   'linear-gradient(90deg, #2563EB, #60A5FA)',
  red:    'linear-gradient(90deg, #DC2626, #EF4444)',
};

export default function ProgressBar({
  value, label, sublabel, color = 'violet', size = 'md', showPercent = true,
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const height = size === 'sm' ? 4 : 6;

  return (
    <div>
      {(label || showPercent) && (
        <div className="flex items-center justify-between mb-1.5">
          {label && <span className="text-sm text-tx-secondary">{label}</span>}
          {showPercent && <span className="text-xs text-tx-muted">{clamped.toFixed(1)}%</span>}
        </div>
      )}
      <div
        className="rounded-full overflow-hidden"
        style={{ height, background: 'var(--border-2)' }}
      >
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${clamped}%`, background: gradients[color] }}
        />
      </div>
      {sublabel && <p className="text-xs text-tx-muted mt-1">{sublabel}</p>}
    </div>
  );
}
