import React, { useState } from 'react';
import { decryptData, base64ToDownloadUrl } from '../utils/crypto';
import { downloadFromIPFS } from '../utils/ipfs';
import { ethers } from 'ethers';

/**
 * Dashboard del Doctor.
 *
 * El doctor puede:
 *   1. Ingresar la dirección del paciente + clave AES compartida por el paciente
 *   2. Consultar contract.getPatientRecords(address) → lista de CIDs
 *   3. Descargar cada CID desde IPFS → descifrar con la clave del paciente
 *
 * Nota de diseño (para la tesis):
 *   En este prototipo la clave AES viaja "out-of-band" (el paciente se la comunica
 *   al doctor por un canal seguro). En un sistema de producción, se usaría cifrado
 *   asimétrico ECIES: el paciente cifra la clave AES con la clave pública del doctor
 *   y almacena el resultado en el contrato; el doctor la descifra con su clave privada.
 */
function DoctorDashboard({ contract, signer, account }) {
  const [patientAddr, setPatientAddr] = useState('');
  const [patientKey, setPatientKey]   = useState('');
  const [records, setRecords]         = useState([]);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');
  const [decryptedViewer, setDecryptedViewer] = useState({});

  /**
   * CONSULTA DE REGISTROS DEL PACIENTE
   * Llama a getPatientRecords(address) — el contrato solo permite el acceso
   * si el paciente autorizó la dirección del doctor previamente.
   */
  const handleFetchRecords = async (e) => {
    e.preventDefault();
    setError('');
    setRecords([]);
    setDecryptedViewer({});

    if (!ethers.isAddress(patientAddr)) {
      return setError('❌ Dirección de paciente inválida.');
    }

    try {
      setLoading(true);
      const recs = await contract.getPatientRecords(patientAddr);

      if (recs.length === 0) {
        setError('ℹ️ El paciente no tiene registros o no estás autorizado.');
      } else {
        // La struct del contrato real solo tiene cid + timestamp
        setRecords(recs.map(r => ({
          cid:       r.cid,
          timestamp: Number(r.timestamp),
        })));
      }
    } catch (err) {
      // El contrato revierte con "No tienes acceso a los registros de este paciente"
      const msg = err.reason || err.message;
      setError('❌ ' + (msg.includes('No tienes acceso') ? 'No tienes autorización para ver estos registros.' : msg));
    } finally {
      setLoading(false);
    }
  };

  /**
   * DESCIFRADO DE UN REGISTRO
   * Descarga el ciphertext de IPFS y lo descifra con la clave AES del paciente.
   * Requiere que el doctor tenga la clave que el paciente compartió.
   */
  const handleDecrypt = async (cid) => {
    if (!patientKey.trim()) return alert('Ingresa la clave AES del paciente.');

    try {
      setDecryptedViewer(prev => ({ ...prev, [cid]: '⏳ Descargando de IPFS...' }));
      const ciphertext = await downloadFromIPFS(cid);

      const plaintext = decryptData(ciphertext, patientKey.trim());
      const parsed = JSON.parse(plaintext);

      if (parsed.mime === 'text/plain') {
        setDecryptedViewer(prev => ({
          ...prev,
          [cid]: { type: 'text', content: atob(parsed.data) },
        }));
      } else {
        const url = base64ToDownloadUrl(parsed.data, parsed.mime);
        setDecryptedViewer(prev => ({
          ...prev,
          [cid]: { type: 'file', url, name: parsed.name, mime: parsed.mime },
        }));
      }
    } catch (err) {
      setDecryptedViewer(prev => ({
        ...prev,
        [cid]: { type: 'error', content: err.message },
      }));
    }
  };

  return (
    <div style={styles.container}>
      <h2 style={styles.sectionTitle}>👨‍⚕️ Panel del Doctor</h2>

      {/* ── FORMULARIO DE CONSULTA ───────────────────────────────── */}
      <section style={styles.card}>
        <h3 style={styles.cardTitle}>🔍 Consultar Registros de un Paciente</h3>
        <p style={styles.hint}>
          El paciente debe haberte autorizado en el smart contract y proporcionarte
          su clave AES por un canal seguro para poder descifrar los archivos.
        </p>

        <form onSubmit={handleFetchRecords}>
          <div style={styles.formGroup}>
            <label style={styles.label}>Dirección del Paciente (Ethereum)</label>
            <input
              style={styles.input}
              placeholder="0xAbCd1234..."
              value={patientAddr}
              onChange={e => setPatientAddr(e.target.value)}
            />
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Clave AES del Paciente (compartida out-of-band)</label>
            <input
              style={styles.input}
              placeholder="Clave hex de 64 caracteres..."
              value={patientKey}
              onChange={e => setPatientKey(e.target.value)}
              type="password"
            />
            <span style={styles.hint}>
              * Esta clave fue derivada de la firma MetaMask del paciente. En producción
              se distribuiría cifrada con tu clave pública (ECIES).
            </span>
          </div>
          <button type="submit" style={styles.primaryBtn} disabled={loading}>
            {loading ? '⏳ Consultando contrato...' : '🔎 Ver Registros Autorizados'}
          </button>
        </form>

        {error && (
          <div style={{
            ...styles.statusBox,
            background: error.startsWith('ℹ️') ? '#d1ecf1' : '#f8d7da',
            marginTop: '12px',
          }}>
            {error}
          </div>
        )}
      </section>

      {/* ── LISTA DE REGISTROS ───────────────────────────────────── */}
      {records.length > 0 && (
        <section style={styles.card}>
          <h3 style={styles.cardTitle}>
            📋 Registros del Paciente{' '}
            <span style={styles.patientBadge}>
              {patientAddr.slice(0, 6)}...{patientAddr.slice(-4)}
            </span>
          </h3>
          <p style={styles.hint}>{records.length} registro(s) encontrado(s) en blockchain.</p>

          {records.map((rec, i) => (
            <div key={i} style={styles.recordCard}>
              <div style={styles.recordHeader}>
                <span style={styles.recordNum}>#{i + 1}</span>
                <span style={styles.recordDesc}>Registro cifrado</span>
                <span style={styles.recordDate}>
                  {new Date(rec.timestamp * 1000).toLocaleString('es-MX')}
                </span>
              </div>
              <div style={styles.cidRow}>
                <span style={styles.cidLabel}>CID IPFS:</span>
                <code style={styles.cid}>{rec.cid}</code>
              </div>

              {!decryptedViewer[rec.cid] ? (
                <button
                  style={{ ...styles.primaryBtn, fontSize: '13px', padding: '6px 14px' }}
                  onClick={() => handleDecrypt(rec.cid)}
                >
                  🔓 Descargar de IPFS y Descifrar
                </button>
              ) : (
                <DecryptedView data={decryptedViewer[rec.cid]} />
              )}
            </div>
          ))}
        </section>
      )}

      {/* ── INFORMACIÓN PARA LA TESIS ────────────────────────────── */}
      <section style={{ ...styles.card, background: '#f0f7ff', border: '1px solid #b8d4f0' }}>
        <h3 style={{ ...styles.cardTitle, color: '#1a5276' }}>
          📚 Nota Técnica — Gestión de Claves (Tesis)
        </h3>
        <p style={styles.hint}>
          <strong>Prototipo actual:</strong> la clave AES se comparte manualmente (out-of-band).
        </p>
        <p style={styles.hint}>
          <strong>Solución de producción:</strong> usar ECIES (Elliptic Curve Integrated
          Encryption Scheme): el paciente cifra la clave AES con la clave pública EC del
          doctor y almacena el resultado en el contrato. El doctor la descifra con su clave
          privada, sin que terceros puedan acceder. Esto elimina el intercambio manual de claves.
        </p>
        <p style={styles.hint}>
          <strong>Control de acceso en blockchain:</strong> incluso sin descifrar, el smart
          contract garantiza que solo doctores autorizados pueden obtener la lista de CIDs.
          Doble capa: acceso controlado por contrato + datos cifrados en IPFS.
        </p>
      </section>
    </div>
  );
}

function DecryptedView({ data }) {
  if (typeof data === 'string') {
    return <p style={{ color: '#6c757d', fontSize: '13px', margin: '8px 0 0' }}>{data}</p>;
  }
  if (data.type === 'error') {
    return (
      <div style={{ background: '#f8d7da', padding: '8px 12px', borderRadius: '4px', marginTop: '8px', fontSize: '13px', color: '#721c24' }}>
        ❌ {data.content}
      </div>
    );
  }
  if (data.type === 'text') {
    return (
      <div style={{ background: '#f8f9fa', padding: '12px', borderRadius: '4px', marginTop: '8px' }}>
        <strong style={{ fontSize: '13px' }}>✅ Contenido descifrado:</strong>
        <pre style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap', fontSize: '13px', color: '#2c3e50' }}>
          {data.content}
        </pre>
      </div>
    );
  }
  if (data.type === 'file') {
    return (
      <div style={{ marginTop: '8px', background: '#d4edda', padding: '10px', borderRadius: '4px' }}>
        <span style={{ fontSize: '13px', color: '#155724' }}>✅ Archivo descifrado listo: </span>
        <a href={data.url} download={data.name} style={{ color: '#007bff', fontWeight: 'bold', fontSize: '13px' }}>
          ⬇️ {data.name}
        </a>
        <span style={{ fontSize: '12px', color: '#6c757d', marginLeft: '8px' }}>({data.mime})</span>
      </div>
    );
  }
  return null;
}

const styles = {
  container: { display: 'flex', flexDirection: 'column', gap: '20px' },
  sectionTitle: { color: '#2c3e50', borderBottom: '2px solid #27ae60', paddingBottom: '8px' },
  card: { background: 'white', borderRadius: '10px', padding: '24px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' },
  cardTitle: { margin: '0 0 16px 0', color: '#34495e', fontSize: '16px' },
  hint: { color: '#6c757d', fontSize: '13px', margin: '0 0 12px 0', lineHeight: '1.5' },
  formGroup: { marginBottom: '16px' },
  label: { display: 'block', fontWeight: 'bold', fontSize: '14px', marginBottom: '6px', color: '#495057' },
  input: { width: '100%', padding: '10px', border: '1px solid #dee2e6', borderRadius: '6px', fontSize: '14px', boxSizing: 'border-box' },
  primaryBtn: { background: '#27ae60', color: 'white', border: 'none', borderRadius: '6px', padding: '10px 20px', cursor: 'pointer', fontSize: '14px', fontWeight: 'bold' },
  statusBox: { padding: '12px', borderRadius: '6px', fontSize: '13px', whiteSpace: 'pre-wrap' },
  patientBadge: { background: '#d4edda', color: '#155724', padding: '2px 8px', borderRadius: '12px', fontSize: '13px', fontFamily: 'monospace' },
  recordCard: { border: '1px solid #dee2e6', borderRadius: '8px', padding: '16px', marginBottom: '12px' },
  recordHeader: { display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' },
  recordNum: { background: '#27ae60', color: 'white', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', flexShrink: 0 },
  recordDesc: { fontWeight: 'bold', flex: 1, color: '#2c3e50' },
  recordDate: { fontSize: '12px', color: '#6c757d' },
  cidRow: { display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap' },
  cidLabel: { fontSize: '12px', color: '#6c757d', whiteSpace: 'nowrap' },
  cid: { fontSize: '11px', background: '#f8f9fa', padding: '2px 6px', borderRadius: '4px', wordBreak: 'break-all' },
};

export default DoctorDashboard;
