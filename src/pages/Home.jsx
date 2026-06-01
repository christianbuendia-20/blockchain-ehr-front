import React, { useState } from 'react';
import pacienteImg from '../assets/img/paciente.avif';
import medicoImg   from '../assets/img/medico.avif';

/* ─── Spinner ────────────────────────────────────────────────────── */
const Spinner = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
    style={{ animation: 'spin 0.75s linear infinite', display: 'inline-block', verticalAlign: 'middle', marginRight: 8 }}>
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
    <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/* ─── Tarjeta de rol ─────────────────────────────────────────────── */
function RoleCard({ id, image, title, description, bullets, selected, onSelect }) {
  return (
    <div
      onClick={() => onSelect(id)}
      style={{
        flex: '1 1 240px',
        border: selected ? '2px solid #1A56DB' : '2px solid #E2E8F0',
        borderRadius: 14,
        padding: '28px 24px',
        cursor: 'pointer',
        background: selected ? '#EFF6FF' : '#FFFFFF',
        boxShadow: selected
          ? '0 0 0 4px rgba(26,86,219,0.12)'
          : '0 2px 8px rgba(0,0,0,0.06)',
        transition: 'all 0.2s ease',
        animation: selected ? 'cardPop 0.2s ease' : 'none',
        userSelect: 'none',
      }}
    >
      {/* Avatar circular — equivalente a: h-24 w-24 rounded-full object-cover mx-auto */}
      <img
        src={image}
        alt={title}
        style={{
          width: 96,
          height: 96,
          borderRadius: '50%',       /* rounded-full */
          objectFit: 'cover',        /* object-cover  */
          display: 'block',
          margin: '0 auto 18px',     /* mx-auto + mb  */
          border: selected ? '3px solid #1A56DB' : '3px solid #E2E8F0',
          boxShadow: selected
            ? '0 0 0 4px rgba(26,86,219,0.18), 0 4px 14px rgba(0,0,0,0.12)'
            : '0 2px 8px rgba(0,0,0,0.10)',
          transition: 'all 0.2s ease',
        }}
      />

      {/* Título */}
      <div style={{
        fontSize: 17, fontWeight: 700, color: selected ? '#1A56DB' : '#1E293B',
        textAlign: 'center', marginBottom: 10,
      }}>
        {title}
      </div>

      {/* Descripción */}
      <p style={{ fontSize: 13, color: '#64748B', textAlign: 'center', margin: '0 0 16px', lineHeight: 1.6 }}>
        {description}
      </p>

      {/* Bullets */}
      <ul style={{ margin: 0, padding: '0 0 0 16px', fontSize: 12, color: '#64748B', lineHeight: 2 }}>
        {bullets.map((b, i) => <li key={i}>{b}</li>)}
      </ul>

      {/* Indicador de selección */}
      {selected && (
        <div style={{
          marginTop: 18, textAlign: 'center',
          color: '#1A56DB', fontWeight: 700, fontSize: 13,
        }}>
          ✓ Seleccionado
        </div>
      )}
    </div>
  );
}

/* ─── Indicador IPFS ─────────────────────────────────────────────── */
function IpfsIndicator({ status }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#94A3B8' }}>
      <span style={{
        width: 7, height: 7, borderRadius: '50%',
        background: status.connected ? '#057A55' : '#C81E1E',
        display: 'inline-block',
      }} />
      {status.connected
        ? `Nodo IPFS conectado (Kubo ${status.version})`
        : 'Nodo IPFS no disponible — verifica el contenedor Docker'}
    </div>
  );
}

/* ─── Home principal ─────────────────────────────────────────────── */
function Home({ ipfsStatus, onConnect, loading, error, account, onSelectRole }) {
  const [selectedRole, setSelectedRole] = useState(null);

  const handleSelect = (role) => setSelectedRole(role);

  const handleConnect = () => {
    if (!selectedRole) return;
    onSelectRole(selectedRole);
    onConnect();
  };

  return (
    <div style={{
      minHeight: '100vh', background: '#F8FAFC',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '40px 20px',
    }}>

      {/* ── Encabezado de marca ── */}
      <div style={{ textAlign: 'center', marginBottom: 40 }}>
        <div style={{ fontSize: 56, marginBottom: 12 }}>🏥</div>
        <h1 style={{
          margin: '0 0 8px',
          fontSize: 30, fontWeight: 800, color: '#1E293B', letterSpacing: '-0.5px',
        }}>
          Sistema EHR Descentralizado
        </h1>
        <p style={{ margin: '0 0 16px', fontSize: 15, color: '#64748B', lineHeight: 1.6 }}>
          Historial Médico Electrónico · Privacidad por Diseño
        </p>

        {/* Chips de tecnología */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          {['⛓ Ethereum / Hardhat', '📦 IPFS (Kubo)', '🔐 AES-256'].map(t => (
            <span key={t} style={{
              background: '#EFF6FF', color: '#1A56DB',
              border: '1px solid #BFDBFE', borderRadius: 20,
              padding: '4px 12px', fontSize: 11, fontWeight: 600,
            }}>{t}</span>
          ))}
        </div>
      </div>

      {/* ── Separador ── */}
      <div style={{ fontSize: 13, fontWeight: 600, color: '#94A3B8', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 20 }}>
        Selecciona tu rol para ingresar
      </div>

      {/* ── Cards de rol ── */}
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 36, maxWidth: 680, width: '100%' }}>
        <RoleCard
          id="patient"
          image={pacienteImg}
          title="Paciente"
          description="Gestiona tus propios historiales médicos cifrados."
          bullets={[
            'Cifra y sube registros a IPFS',
            'Consulta tu historial en blockchain',
            'Autoriza o revoca acceso a doctores',
          ]}
          selected={selectedRole === 'patient'}
          onSelect={handleSelect}
        />
        <RoleCard
          id="doctor"
          image={medicoImg}
          title="Doctor"
          description="Consulta historiales de pacientes autorizados."
          bullets={[
            'Busca por dirección del paciente',
            'Descarga y descifra registros',
            'Acceso controlado por smart contract',
          ]}
          selected={selectedRole === 'doctor'}
          onSelect={handleSelect}
        />
      </div>

      {/* ── Sección de conexión ── */}
      <div style={{ textAlign: 'center', maxWidth: 420, width: '100%' }}>

        {/* Error */}
        {error && (
          <div style={{
            background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8,
            padding: '10px 16px', marginBottom: 14, fontSize: 13, color: '#C81E1E',
          }}>
            ❌ {error}
          </div>
        )}

        {/* Advertencia si no hay MetaMask */}
        {typeof window.ethereum === 'undefined' && (
          <div style={{
            background: '#FFFBEB', border: '1px solid #FCD34D', borderRadius: 8,
            padding: '10px 16px', marginBottom: 14, fontSize: 13, color: '#C27803',
          }}>
            ⚠️ MetaMask no detectado. Instala la extensión en tu navegador.
          </div>
        )}

        {/* Hint de selección */}
        {!selectedRole && (
          <p style={{ fontSize: 13, color: '#94A3B8', marginBottom: 14 }}>
            ↑ Elige un rol para habilitar la conexión
          </p>
        )}

        {/* Botón principal */}
        <button
          onClick={handleConnect}
          disabled={loading || !selectedRole || typeof window.ethereum === 'undefined'}
          style={{
            width: '100%',
            background: selectedRole && !loading ? '#1A56DB' : '#CBD5E1',
            color: 'white', border: 'none', borderRadius: 10,
            padding: '14px 24px', fontSize: 15, fontWeight: 700,
            cursor: selectedRole && !loading ? 'pointer' : 'not-allowed',
            transition: 'background 0.2s',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          {loading ? <Spinner /> : '🦊 '}
          {loading ? 'Conectando…' : `Conectar con MetaMask${selectedRole ? ` como ${selectedRole === 'patient' ? 'Paciente' : 'Doctor'}` : ''}`}
        </button>

        {/* Info de red */}
        <div style={{ marginTop: 12, fontSize: 12, color: '#94A3B8' }}>
          Red requerida: <strong>Hardhat Local</strong> · Chain ID: 31337 · RPC: http://127.0.0.1:8545
        </div>

        {/* Estado IPFS */}
        <div style={{ marginTop: 16 }}>
          <IpfsIndicator status={ipfsStatus} />
        </div>
      </div>
    </div>
  );
}

export default Home;
