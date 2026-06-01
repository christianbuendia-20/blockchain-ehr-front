import React, { useState, useEffect, useCallback } from 'react';
import { deriveEncryptionKey, encryptData, decryptData, readFileAsBase64 } from '../utils/crypto';
import { uploadToIPFS, downloadFromIPFS } from '../utils/ipfs';
import RecordsTable from '../components/RecordsTable';
import { ethers } from 'ethers';

/* ─── Spinner ────────────────────────────────────────────────────── */
const Spinner = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
    style={{ animation: 'spin 0.75s linear infinite', display: 'inline-block', verticalAlign: 'middle' }}>
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
    <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/* ─── Tarjeta de sección ─────────────────────────────────────────── */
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

/* ─── Título de sección ──────────────────────────────────────────── */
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

/* ─── Botón primario con estado de carga ─────────────────────────── */
function PrimaryBtn({ onClick, loading, disabled, children, color = '#1A56DB', style }) {
  return (
    <button
      onClick={onClick}
      disabled={loading || disabled}
      style={{
        background: loading || disabled ? '#CBD5E1' : color,
        color: 'white', border: 'none', borderRadius: 8,
        padding: '10px 20px', fontSize: 13, fontWeight: 700,
        cursor: loading || disabled ? 'not-allowed' : 'pointer',
        display: 'inline-flex', alignItems: 'center', gap: 7,
        transition: 'background 0.15s',
        ...style,
      }}
    >
      {loading && <Spinner size={14} />}
      {children}
    </button>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   PANEL DEL PACIENTE
   Lógica de contrato / IPFS / cifrado idéntica al PatientDashboard
   original. Solo el UI wrapper ha cambiado.
══════════════════════════════════════════════════════════════════════ */
function PatientPanel({ contract, signer, account, addToast }) {

  /* ── Estado de clave de cifrado ── */
  const [encKey, setEncKey]         = useState('');
  const [keyLoading, setKeyLoading] = useState(false);
  const [copied, setCopied]         = useState(false);

  /* ── Formulario de subida ── */
  const [file, setFile]         = useState(null);
  const [description, setDesc]  = useState('');
  const [uploading, setUploading] = useState(false);

  /* ── Registros ── */
  const [records, setRecords]         = useState([]);
  const [loadingRecs, setLoadingRecs] = useState(false);

  /* ── Autorización ── */
  const [doctorAddr, setDoctorAddr]   = useState('');
  const [authorizing, setAuthorizing] = useState(false);
  const [revoking, setRevoking]       = useState(false);

  /* ── Visor de registros descifrados: { cid → {type,content} | string } ── */
  const [decryptedViewer, setDecryptedViewer] = useState({});

  /* ──────────────────────────────────────────────────────────────────
     DERIVACIÓN DE CLAVE AES-256
     El usuario firma SIGNING_MESSAGE con MetaMask → SHA-256(firma) = clave.
     La firma ECDSA es determinista (RFC 6979): misma wallet = misma clave.
  ─────────────────────────────────────────────────────────────────── */
  /* Copia la clave completa al portapapeles y muestra feedback 2 s */
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(encKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast('No se pudo acceder al portapapeles.', 'error');
    }
  };

  const handleDeriveKey = async () => {
    try {
      setKeyLoading(true);
      const key = await deriveEncryptionKey(signer);
      setEncKey(key);
      addToast('Clave de cifrado derivada correctamente.', 'success');
    } catch (err) {
      addToast(err.message.includes('rejected') ? 'Firma rechazada por el usuario.' : err.message, 'error');
    } finally {
      setKeyLoading(false);
    }
  };

  /* ──────────────────────────────────────────────────────────────────
     LECTURA DE REGISTROS DESDE BLOCKCHAIN
     contract.getMyRecords() — función view, sin costo de gas.
  ─────────────────────────────────────────────────────────────────── */
  const loadRecords = useCallback(async () => {
    if (!contract) return;
    try {
      setLoadingRecs(true);
      const recs = await contract.getMyRecords();
      setRecords(recs.map(r => ({
        cid:       r.cid,
        timestamp: Number(r.timestamp),
      })));
    } catch (err) {
      addToast('Error al cargar registros: ' + err.message, 'error');
    } finally {
      setLoadingRecs(false);
    }
  }, [contract]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadRecords(); }, [loadRecords]);

  /* ──────────────────────────────────────────────────────────────────
     SUBIDA DE REGISTRO MÉDICO CIFRADO
     1. Archivo/texto → Base64 → JSON empaquetado
     2. AES-256 encrypt(JSON, derivedKey) → ciphertext
     3. uploadToIPFS(ciphertext) → CID   (IPFS almacena datos opacos)
     4. contract.addRecord(CID)  → tx confirmada en blockchain
  ─────────────────────────────────────────────────────────────────── */
  const handleUpload = async (e) => {
    e.preventDefault();
    if (!encKey) return addToast('Primero debes derivar tu clave de cifrado (Paso 1).', 'warning');
    if (!file && !description.trim()) return addToast('Adjunta un archivo o escribe una nota médica.', 'warning');

    try {
      setUploading(true);
      addToast('Cifrando datos con AES-256…', 'info');

      let plaintext;
      if (file) {
        const b64 = await readFileAsBase64(file);
        plaintext = JSON.stringify({ mime: file.type, name: file.name, data: b64 });
      } else {
        plaintext = JSON.stringify({ mime: 'text/plain', name: 'nota.txt', data: btoa(description) });
      }

      // CIFRADO: IPFS nunca recibe datos en texto plano
      const ciphertext = encryptData(plaintext, encKey);

      addToast('Subiendo a IPFS (nodo local)…', 'info');
      const cid = await uploadToIPFS(ciphertext);

      addToast('Confirmando transacción en blockchain…', 'info');
      // addRecord(string _cid) — único parámetro según MedicalRecord.sol
      const tx = await contract.addRecord(cid);
      await tx.wait();

      addToast(`Registro guardado. CID: ${cid.slice(0, 16)}…`, 'success');
      setFile(null);
      setDesc('');
      loadRecords();
    } catch (err) {
      addToast('Error al subir: ' + err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  /* ──────────────────────────────────────────────────────────────────
     DESCIFRADO DE UN REGISTRO
     IPFS(CID) → ciphertext → AES-decrypt(ciphertext, encKey) → JSON
  ─────────────────────────────────────────────────────────────────── */
  const handleDecrypt = async (cid) => {
    if (!encKey) return addToast('Debes derivar tu clave (Paso 1) antes de descifrar.', 'warning');
    try {
      setDecryptedViewer(prev => ({ ...prev, [cid]: '⏳ Descargando de IPFS…' }));
      const ciphertext = await downloadFromIPFS(cid);
      const plaintext  = decryptData(ciphertext, encKey);
      const parsed     = JSON.parse(plaintext);

      if (parsed.mime === 'text/plain') {
        setDecryptedViewer(prev => ({ ...prev, [cid]: { type: 'text', content: atob(parsed.data) } }));
      } else {
        // Archivo binario: construimos URL de objeto para descarga directa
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

  /* ──────────────────────────────────────────────────────────────────
     GESTIÓN DE ACCESO — grantAccess / revokeAccess
     Solo registra permisos en blockchain. La clave AES viaja out-of-band.
  ─────────────────────────────────────────────────────────────────── */
  const handleGrant = async (e) => {
    e.preventDefault();
    if (!ethers.isAddress(doctorAddr)) return addToast('Dirección de doctor inválida.', 'warning');
    try {
      setAuthorizing(true);
      const tx = await contract.grantAccess(doctorAddr);
      await tx.wait();
      addToast(`Doctor ${doctorAddr.slice(0,6)}…${doctorAddr.slice(-4)} autorizado.`, 'success');
      setDoctorAddr('');
    } catch (err) {
      addToast('Error al autorizar: ' + err.message, 'error');
    } finally {
      setAuthorizing(false);
    }
  };

  const handleRevoke = async () => {
    if (!ethers.isAddress(doctorAddr)) return addToast('Dirección de doctor inválida.', 'warning');
    try {
      setRevoking(true);
      const tx = await contract.revokeAccess(doctorAddr);
      await tx.wait();
      addToast(`Acceso revocado para ${doctorAddr.slice(0,6)}…${doctorAddr.slice(-4)}.`, 'success');
      setDoctorAddr('');
    } catch (err) {
      addToast('Error al revocar: ' + err.message, 'error');
    } finally {
      setRevoking(false);
    }
  };

  /* ────────────────────── RENDER ──────────────────────────────────── */
  return (
    <div style={{ maxWidth: 860, margin: '0 auto', padding: '28px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Paso 1: Clave de cifrado ── */}
      <Card style={encKey ? { borderLeft: '4px solid #057A55' } : {}}>
        <SectionTitle
          icon="🔑"
          title="Paso 1 — Derivar Clave de Cifrado"
          subtitle="MetaMask firmará un mensaje fijo para generar tu clave AES-256 de forma determinista. Sin clave no puedes cifrar ni descifrar registros."
        />
        {encKey ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {/* Recuadro verde con la clave truncada */}
            <span style={{
              background: '#F0FDF4', border: '1px solid #BBF7D0',
              borderRadius: 8, padding: '8px 14px',
              fontSize: 12, color: '#065F46', fontWeight: 600,
            }}>
              ✅ Clave activa:{' '}
              <code style={{ fontFamily: 'monospace', marginLeft: 4 }}>
                {encKey.slice(0, 20)}…
              </code>
            </span>

            {/* Botón Copiar — copia la clave COMPLETA, no la versión truncada */}
            <button
              onClick={handleCopy}
              title="Copiar clave completa"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                background: copied ? '#057A55' : '#F0FDF4',
                border: `1px solid ${copied ? '#057A55' : '#BBF7D0'}`,
                borderRadius: 6, padding: '6px 12px',
                fontSize: 12, fontWeight: 600,
                color: copied ? '#FFFFFF' : '#057A55',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              {copied ? (
                /* Estado: copiado — dura 2 segundos */
                <>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  Copiado
                </>
              ) : (
                /* Estado: normal */
                <>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  Copiar
                </>
              )}
            </button>

            {/* Botón Limpiar */}
            <button
              onClick={() => { setEncKey(''); setCopied(false); }}
              style={{
                background: 'none', border: '1px solid #E2E8F0',
                borderRadius: 6, padding: '6px 12px',
                fontSize: 12, color: '#94A3B8', cursor: 'pointer',
              }}
            >
              Limpiar
            </button>
          </div>
        ) : (
          <PrimaryBtn onClick={handleDeriveKey} loading={keyLoading}>
            {!keyLoading && '🖊️ '} {keyLoading ? 'Esperando firma de MetaMask…' : 'Firmar y Derivar Clave'}
          </PrimaryBtn>
        )}
      </Card>

      {/* ── Paso 2: Subir registro ── */}
      <Card>
        <SectionTitle
          icon="📤"
          title="Paso 2 — Subir Registro Médico"
          subtitle="El contenido se cifra con AES-256 antes de subirse a IPFS. Solo el CID (hash) queda registrado en la blockchain."
        />
        <form onSubmit={handleUpload}>
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>Descripción / Nota clínica</label>
            <textarea
              style={{ ...inputStyle, minHeight: 90, resize: 'vertical' }}
              placeholder="Ej: Análisis de sangre — Glucosa 95 mg/dL, Hemoglobina 14.2 g/dL…"
              value={description}
              onChange={e => setDesc(e.target.value)}
            />
            <span style={hintStyle}>Este texto se incluirá cifrado dentro del payload de IPFS.</span>
          </div>

          <div style={{ marginBottom: 20 }}>
            <label style={labelStyle}>O adjuntar archivo (PDF, imagen, DOCX…)</label>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.txt,.docx"
              onChange={e => setFile(e.target.files[0] || null)}
              style={{ display: 'block', fontSize: 13 }}
            />
            {file && (
              <span style={{ fontSize: 12, color: '#064E3B', background: '#D1FAE5', padding: '3px 10px', borderRadius: 12, display: 'inline-block', marginTop: 6 }}>
                📎 {file.name} ({(file.size / 1024).toFixed(1)} KB)
              </span>
            )}
          </div>

          <PrimaryBtn loading={uploading} disabled={!encKey} style={{ minWidth: 220 }}>
            {!uploading && '🔐 '}{uploading ? 'Procesando…' : 'Cifrar y Subir a IPFS + Blockchain'}
          </PrimaryBtn>
          {!encKey && <span style={{ marginLeft: 12, fontSize: 12, color: '#C27803' }}>⚠ Completa el Paso 1 primero</span>}
        </form>
      </Card>

      {/* ── Mis registros ── */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
          <SectionTitle
            icon="📋"
            title="Mis Registros en Blockchain"
            subtitle={`${records.length} registro(s) encontrado(s) en el smart contract.`}
          />
          <button
            onClick={loadRecords}
            disabled={loadingRecs}
            style={{ background: '#F1F5F9', border: '1px solid #E2E8F0', borderRadius: 6, padding: '6px 14px', fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
          >
            {loadingRecs ? <Spinner size={12} /> : '↺'} Actualizar
          </button>
        </div>

        {loadingRecs
          ? <div style={{ textAlign: 'center', padding: 30, color: '#94A3B8', fontSize: 13 }}><Spinner size={18} /> Consultando smart contract…</div>
          : <RecordsTable
              records={records}
              onDecrypt={handleDecrypt}
              decryptedViewer={decryptedViewer}
              decryptLabel="Descifrar"
            />
        }
      </Card>

      {/* ── Gestionar acceso ── */}
      <Card>
        <SectionTitle
          icon="👨‍⚕️"
          title="Gestionar Acceso de Doctores"
          subtitle="Autoriza o revoca el acceso de un doctor en el smart contract. Registra permisos on-chain; la clave AES debe compartirse por canal seguro."
        />

        <form onSubmit={handleGrant}>
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>Dirección Ethereum del Doctor</label>
            <input
              style={inputStyle}
              placeholder="0xAbCd1234…"
              value={doctorAddr}
              onChange={e => setDoctorAddr(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <PrimaryBtn loading={authorizing} style={{ background: '#057A55' }}>
              {!authorizing && '✅ '}{authorizing ? 'Autorizando…' : 'Autorizar doctor'}
            </PrimaryBtn>
            <PrimaryBtn loading={revoking} onClick={(e) => { e.preventDefault(); handleRevoke(); }} style={{ background: '#C81E1E' }}>
              {!revoking && '🚫 '}{revoking ? 'Revocando…' : 'Revocar acceso'}
            </PrimaryBtn>
          </div>
        </form>

        {/* Mostrar clave para compartir — solo si está activa */}
        {encKey && (
          <div style={{ marginTop: 20, background: '#FFFBEB', border: '1px solid #FCD34D', borderRadius: 8, padding: '14px 16px' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#92400E', marginBottom: 6 }}>
              🔑 Tu clave AES para compartir con el doctor (canal seguro)
            </div>
            <code style={{ fontSize: 11, wordBreak: 'break-all', color: '#78350F', fontFamily: 'monospace' }}>
              {encKey}
            </code>
            <div style={{ fontSize: 11, color: '#B45309', marginTop: 6 }}>
              ⚠ En producción esto se cifraría asimétricamente con la clave pública del doctor (ECIES).
            </div>
          </div>
        )}
      </Card>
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

export default PatientPanel;
