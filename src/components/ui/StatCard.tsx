import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  iconColor?: string;
  trend?: { value: number; label: string };
  onClick?: () => void;
}

export default function StatCard({
  title, value, subtitle, icon: Icon, iconColor = '#A78BFA',
  trend, onClick,
}: StatCardProps) {
  return (
    <div
      className="card transition-all duration-150"
      style={{ cursor: onClick ? 'pointer' : 'default' }}
      onClick={onClick}
      onMouseEnter={onClick ? e => ((e.currentTarget as HTMLElement).style.borderColor = 'var(--border-4)') : undefined}
      onMouseLeave={onClick ? e => ((e.currentTarget as HTMLElement).style.borderColor = 'var(--border-1)') : undefined}
    >
      <div className="flex items-start justify-between mb-3">
        <p className="text-xs uppercase tracking-wider font-medium" style={{ color: 'var(--tx-muted)' }}>{title}</p>
        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'var(--border-0)' }}>
          <Icon size={15} style={{ color: typeof iconColor === 'string' && iconColor.startsWith('text-') ? undefined : iconColor }} />
        </div>
      </div>
      <p className="text-2xl font-bold text-tx-primary">{value}</p>
      {subtitle && <p className="text-xs mt-1" style={{ color: 'var(--tx-muted)' }}>{subtitle}</p>}
      {trend && (
        <div className="mt-3 flex items-center gap-1">
          <span className="text-xs font-medium" style={{ color: trend.value >= 0 ? '#22C55E' : '#EF4444' }}>
            {trend.value >= 0 ? '+' : ''}{trend.value}%
          </span>
          <span className="text-xs" style={{ color: 'var(--tx-muted)' }}>{trend.label}</span>
        </div>
      )}
    </div>
  );
}
