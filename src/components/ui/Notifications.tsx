import React from 'react';
import { CheckCircle, XCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useAppStore } from '../../store/appStore';

type NType = 'success' | 'error' | 'warning' | 'info';

const cfg: Record<NType, { icon: React.ElementType; color: string; bg: string; border: string }> = {
  success: { icon: CheckCircle,   color: '#22C55E', bg: 'rgba(34,197,94,0.08)',   border: 'rgba(34,197,94,0.2)' },
  error:   { icon: XCircle,       color: '#EF4444', bg: 'rgba(239,68,68,0.08)',   border: 'rgba(239,68,68,0.2)' },
  warning: { icon: AlertTriangle, color: '#F59E0B', bg: 'rgba(245,158,11,0.08)',  border: 'rgba(245,158,11,0.2)' },
  info:    { icon: Info,          color: '#60A5FA', bg: 'rgba(96,165,250,0.08)',  border: 'rgba(96,165,250,0.2)' },
};

export default function Notifications() {
  const { notifications, removeNotification } = useAppStore();
  if (notifications.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 w-80 pointer-events-none">
      {notifications.map((n) => {
        const { icon: Icon, color, bg, border } = cfg[n.type as NType] ?? cfg.info;
        return (
          <div
            key={n.id}
            className="toast-enter flex items-start gap-3 px-4 py-3.5 rounded-xl pointer-events-auto"
            style={{
              background: bg,
              border: `1px solid ${border}`,
              backdropFilter: 'blur(12px)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
            }}
          >
            <Icon size={16} style={{ color, flexShrink: 0, marginTop: 1 }} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-tx-primary">{n.title}</p>
              {n.message && <p className="text-xs mt-0.5 text-tx-secondary">{n.message}</p>}
            </div>
            <button
              onClick={() => removeNotification(n.id)}
              style={{ color: 'var(--tx-muted)', flexShrink: 0 }}
              onMouseEnter={e => (e.currentTarget.style.color = 'var(--tx-secondary)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'var(--tx-muted)')}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
