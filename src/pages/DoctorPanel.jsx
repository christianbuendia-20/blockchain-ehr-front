import React, { useState } from 'react';
import { decryptData } from '../utils/crypto';
import { downloadFromIPFS } from '../utils/ipfs';
import { ethers } from 'ethers';
import RecordsTable from '../components/RecordsTable';

/* ─── Spinner ────────────────────────────────────────────────────── */
const Spinner = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
    style={{ animation: 'spin 0.75s linear infinite', display: 'inline-block', verticalAlign: 'middle' }}>
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
    <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/* ─── Card ───────────────────────────────────────────────────────── */
function Card({ children, style }) {
  return (
    <div style={{
      background: '#FFFFFF', borderRadius: 12,
      border: '1px solid #E2E8F0',
      boxShadow: '0 1px 6px rgba(0,0,0,0.05)',
      padding: '24px 28px',
      animation: 'fadeInUp 0.3s ease',
      ...style,
    }}>
      {children}
    </div>
  );
}

/* ─── SectionTitle ───────────────────────────────────────────────── */
function SectionTitle({ icon, title, subtitle }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <h3 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 700, color: '#1E293B', display: 'flex', alignItems: 'center', gap: 8 }}>
        {icon} {title}
      </h3>
      {subtitle && <p style={{ margin: 0, fontSize: 12, color: '#94A3B8', lineHeight: 1.5 }}>{subtitle}</p>}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   PANEL DEL DOCTOR
   Lógica idéntica a DoctorDashboard original.
   Solo el UI wrapper ha cambiado.
══════════════════════════════════════════════════════════════════════ */
function DoctorPanel({ contract, signer, account, addToast }) {
  const [patientAddr, setPatientAddr] = useState('');
  const [patientKey, setPatientKey]   = useState('');
  const [records, setRecords]         = useState([]);
  const [loading, setLoading]         = useState(false);
  const [searched, setSearched]       = useState(false);
  const [decryptedViewer, setDecryptedViewer] = useState({});

  /* ──────────────────────────────────────────────────────────────────
     CONSULTAR REGISTROS DEL PACIENTE
     contract.getPatientRecords(address) — el contrato revierte si el
     doctor (msg.sender) no está en authorizedDoctors[patient][doctor].
  ─────────────────────────────────────────────────────────────────── */
  const handleFetchRecords = async (e) => {
    e.preventDefault();
    if (!ethers.isAddress(patientAddr)) return addToast('Dirección de paciente inválida.', 'warning');

    setRecords([]);
    setDecryptedViewer({});
    setSearched(false);

    try {
      setLoading(true);
      const recs = await contract.getPatientRecords(patientAddr);
      setSearched(true);

      if (recs.length === 0) {
        addToast('El paciente no tiene registros aún.', 'info');
      } else {
        setRecords(recs.map(r => ({
          cid:       r.cid,
          timestamp: Number(r.timestamp),
        })));
        addToast(`${recs.length} registro(s) encontrado(s).`, 'success');
      }
    } catch (err) {
      // El require del contrato: "No tienes acceso a los registros de este paciente"
      const msg = err.reason || err.message;
      addToast(
        msg.includes('No tienes acceso')
          ? 'Acceso denegado: el paciente no te ha autorizado en el smart contract.'
          : 'Error al consultar: ' + msg,
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  /* ──────────────────────────────────────────────────────────────────
     DESCIFRAR UN REGISTRO
     Descarga ciphertext de IPFS → AES-decrypt con clave del paciente.
     El doctor necesita la clave AES que el paciente compartió.
  ─────────────────────────────────────────────────────────────────── */
  const handleDecrypt = async (cid) => {
    if (!patientKey.trim()) return addToast('Ingresa la clave AES del paciente antes de descifrar.', 'warning');
    try {
      setDecryptedViewer(prev => ({ ...prev, [cid]: '⏳ Descargando de IPFS…' }));
      const ciphertext = await downloadFromIPFS(cid);
      const plaintext  = decryptData(ciphertext, patientKey.trim());
      const parsed     = JSON.parse(plaintext);

      if (parsed.mime === 'text/plain') {
        setDecryptedViewer(prev => ({ ...prev, [cid]: { type: 'text', content: atob(parsed.data) } }));
      } else {
        const byteChars = atob(parsed.data);
        const byteArray = new Uint8Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) byteArray[i] = byteChars.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([byteArray], { type: parsed.mime }));
        setDecryptedViewer(prev => ({ ...prev, [cid]: { type: 'file', url, name: parsed.name, mime: parsed.mime } }));
      }
    } catch (err) {
      setDecryptedViewer(prev => ({ ...prev, [cid]: { type: 'error', content: err.message } }));
      addToast('Error al descifrar: ' + err.message, 'error');
    }
  };

  /* ────────────────────── RENDER ──────────────────────────────────── */
  return (
    <div style={{ maxWidth: 860, margin: '0 auto', padding: '28px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Formulario de búsqueda ── */}
      <Card>
        <SectionTitle
          icon="🔍"
          title="Consultar Registros de un Paciente"
          subtitle="El paciente debe haberte autorizado previamente en el smart contract. La clave AES es necesaria para descifrar los archivos."
        />

        <form onSubmit={handleFetchRecords}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={labelStyle}>Dirección Ethereum del Paciente</label>
              <input
                style={inputStyle}
                placeholder="0xAbCd1234…"
                value={patientAddr}
                onChange={e => setPatientAddr(e.target.value)}
              />
            </div>

            <div>
              <label style={labelStyle}>Clave AES del Paciente</label>
              <input
                style={inputStyle}
                placeholder="Clave hex de 64 caracteres (compartida por el paciente)…"
                value={patientKey}
                onChange={e => setPatientKey(e.target.value)}
                type="password"
              />
              <span style={hintStyle}>
                Esta clave fue derivada de la firma MetaMask del paciente.
                En producción se distribuiría cifrada con tu clave pública (ECIES).
              </span>
            </div>

            <div>
              <button
                type="submit"
                disabled={loading}
                style={{
                  background: loading ? '#CBD5E1' : '#1A56DB',
                  color: 'white', border: 'none', borderRadius: 8,
                  padding: '11px 24px', fontSize: 13, fontWeight: 700,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                }}
              >
                {loading ? <Spinner size={14} /> : '🔎 '}
                {loading ? 'Consultando smart contract…' : 'Ver Registros Autorizados'}
              </button>
            </div>
          </div>
        </form>
      </Card>

      {/* ── Tabla de resultados ── */}
      {searched && (
        <Card>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
            <SectionTitle
              icon="📋"
              title="Registros del Paciente"
              subtitle={
                records.length > 0
                  ? `${records.length} registro(s) · Paciente: ${patientAddr.slice(0,8)}…${patientAddr.slice(-6)}`
                  : 'El paciente no tiene registros registrados.'
              }
            />
          </div>
          <RecordsTable
            records={records}
            onDecrypt={handleDecrypt}
            decryptedViewer={decryptedViewer}
            decryptLabel="Descifrar"
          />
        </Card>
      )}

      {/* ── Nota técnica para la tesis ── */}
      <Card style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
        <SectionTitle
          icon="📚"
          title="Nota Técnica — Gestión de Claves (Tesis)"
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <InfoRow
            label="Prototipo actual"
            text="La clave AES se comparte manualmente (out-of-band). El smart contract solo controla quién puede ver la lista de CIDs."
          />
          <InfoRow
            label="Solución de producción"
            text="ECIES (Elliptic Curve Integrated Encryption Scheme): el paciente cifra la clave AES con la clave pública EC del doctor. El doctor la descifra con su clave privada, sin que terceros accedan."
          />
          <InfoRow
            label="Doble capa de seguridad"
            text="Capa 1: smart contract controla el acceso on-chain. Capa 2: cifrado AES en IPFS protege los datos incluso si alguien obtiene el CID."
          />
        </div>
      </Card>
    </div>
  );
}

function InfoRow({ label, text }) {
  return (
    <div style={{ display: 'flex', gap: 10, fontSize: 13 }}>
      <span style={{ fontWeight: 700, color: '#1E429F', whiteSpace: 'nowrap', minWidth: 160 }}>{label}:</span>
      <span style={{ color: '#374151', lineHeight: 1.6 }}>{text}</span>
    </div>
  );
}

/* ─── Estilos compartidos ────────────────────────────────────────── */
const labelStyle = {
  display: 'block', fontSize: 13, fontWeight: 600,
  color: '#374151', marginBottom: 6,
};
const inputStyle = {
  width: '100%', padding: '9px 12px',
  border: '1px solid #D1D5DB', borderRadius: 8,
  fontSize: 13, color: '#1E293B', background: '#FFFFFF',
  boxSizing: 'border-box', outline: 'none',
  fontFamily: 'inherit',
};
const hintStyle = {
  display: 'block', fontSize: 11, color: '#94A3B8', marginTop: 4,
};

export default DoctorPanel;
