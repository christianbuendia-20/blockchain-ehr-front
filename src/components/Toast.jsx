import React, { useCallback, useState } from 'react';

/* ─── Icono SVG de cierre ─────────────────────────────────────────── */
const CloseIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
    <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
  </svg>
);

/* ─── Configuración visual por tipo ─────────────────────────────── */
const CONFIG = {
  success: { border: '#057A55', bg: '#F0FDF4', icon: '✓', iconColor: '#057A55' },
  error:   { border: '#C81E1E', bg: '#FEF2F2', icon: '✕', iconColor: '#C81E1E' },
  info:    { border: '#1A56DB', bg: '#EFF6FF', icon: 'i', iconColor: '#1A56DB' },
  warning: { border: '#C27803', bg: '#FFFBEB', icon: '!', iconColor: '#C27803' },
};

/* ─── Toast individual ───────────────────────────────────────────── */
function ToastItem({ toast, onClose }) {
  const cfg = CONFIG[toast.type] || CONFIG.info;

  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: 10,
      background: cfg.bg,
      border: `1px solid ${cfg.border}`,
      borderLeft: `4px solid ${cfg.border}`,
      borderRadius: 8,
      padding: '12px 14px',
      boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
      minWidth: 280, maxWidth: 400,
      animation: 'toastIn 0.3s ease',
    }}>
      {/* Ícono tipo */}
      <span style={{
        width: 20, height: 20, borderRadius: '50%',
        background: cfg.border, color: 'white',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 11, fontWeight: 700, flexShrink: 0, marginTop: 1,
      }}>
        {cfg.icon}
      </span>

      {/* Mensaje */}
      <span style={{ flex: 1, fontSize: 13, color: '#1E293B', lineHeight: 1.55 }}>
        {toast.message}
      </span>

      {/* Botón cerrar */}
      <button
        onClick={onClose}
        style={{
          background: 'none', border: 'none', cursor: 'pointer',
          color: '#94A3B8', padding: 2, display: 'flex', flexShrink: 0,
        }}
      >
        <CloseIcon />
      </button>
    </div>
  );
}

/* ─── Contenedor de toasts (se monta en App) ─────────────────────── */
export function Toast({ toasts, removeToast }) {
  return (
    <div style={{
      position: 'fixed', bottom: 24, right: 24,
      zIndex: 9999,
      display: 'flex', flexDirection: 'column-reverse', gap: 8,
    }}>
      {toasts.map(t => (
        <ToastItem key={t.id} toast={t} onClose={() => removeToast(t.id)} />
      ))}
    </div>
  );
}

/* ─── Hook para manejar el estado de los toasts ──────────────────── */
export function useToast() {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    // Auto-dismiss después de 4.5 s
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  return { toasts, addToast, removeToast };
}
