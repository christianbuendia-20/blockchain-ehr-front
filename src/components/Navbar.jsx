import React from 'react';

/* ─── Ícono de pulso del nodo IPFS ───────────────────────────────── */
function IpfsDot({ connected }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#64748B' }}>
      <span style={{
        width: 8, height: 8, borderRadius: '50%',
        background: connected ? '#057A55' : '#C81E1E',
        display: 'inline-block',
        boxShadow: connected ? '0 0 0 2px #DEF7EC' : '0 0 0 2px #FDE8E8',
      }} />
      IPFS
    </span>
  );
}

/* ─── Badge de cuenta ────────────────────────────────────────────── */
function AccountBadge({ account }) {
  const short = `${account.slice(0, 6)}...${account.slice(-4)}`;
  return (
    <span style={{
      background: '#F1F5F9', border: '1px solid #E2E8F0',
      borderRadius: 20, padding: '4px 12px',
      fontSize: 12, fontFamily: 'monospace', color: '#475569',
      cursor: 'default',
    }} title={account}>
      {short}
    </span>
  );
}

/* ─── Badge de rol ───────────────────────────────────────────────── */
function RoleBadge({ role }) {
  const cfg = role === 'patient'
    ? { label: 'Paciente', bg: '#EFF6FF', color: '#1A56DB', border: '#BFDBFE' }
    : { label: 'Doctor',   bg: '#F0FDF4', color: '#057A55', border: '#BBF7D0' };
  return (
    <span style={{
      background: cfg.bg, border: `1px solid ${cfg.border}`,
      color: cfg.color, borderRadius: 20, padding: '4px 12px',
      fontSize: 12, fontWeight: 600,
    }}>
      {role === 'patient' ? '🧑‍⚕️' : '👨‍⚕️'} {cfg.label}
    </span>
  );
}

/* ─── Navbar principal ───────────────────────────────────────────── */
function Navbar({ account, role, ipfsStatus, onChangeRole, onDisconnect }) {
  return (
    <nav style={{
      position: 'sticky', top: 0, zIndex: 100,
      background: '#FFFFFF',
      borderBottom: '1px solid #E2E8F0',
      boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
      padding: '0 24px',
      height: 60,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: 12,
    }}>

      {/* ── Logo + Nombre ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <span style={{ fontSize: 22 }}>🏥</span>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#1E293B', lineHeight: 1.2 }}>
            Sistema EHR
          </div>
          <div style={{ fontSize: 10, color: '#94A3B8', lineHeight: 1 }}>
            Blockchain · IPFS · AES-256
          </div>
        </div>
      </div>

      {/* ── Controles derechos ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <IpfsDot connected={ipfsStatus?.connected} />
        <RoleBadge role={role} />
        <AccountBadge account={account} />

        {/* Botón cambiar rol */}
        <button
          onClick={onChangeRole}
          style={{
            background: 'none', border: '1px solid #E2E8F0',
            borderRadius: 6, padding: '5px 12px',
            fontSize: 12, color: '#64748B', cursor: 'pointer',
          }}
        >
          ← Cambiar rol
        </button>

        {/* Botón desconectar */}
        <button
          onClick={onDisconnect}
          style={{
            background: '#FEF2F2', border: '1px solid #FECACA',
            borderRadius: 6, padding: '5px 12px',
            fontSize: 12, color: '#C81E1E', cursor: 'pointer', fontWeight: 600,
          }}
        >
          Desconectar
        </button>
      </div>
    </nav>
  );
}

export default Navbar;
