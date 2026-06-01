import React, { useState, useEffect, useCallback } from 'react';
import { deriveEncryptionKey, encryptData, decryptData, readFileAsBase64, base64ToDownloadUrl } from '../utils/crypto';
import { uploadToIPFS, downloadFromIPFS } from '../utils/ipfs';

/**
 * Dashboard del Paciente.
 * Flujo completo:
 *   Subida:   archivo/texto → Base64 → AES-encrypt → IPFS (cifrado) → blockchain (CID)
 *   Lectura:  blockchain (CID) → IPFS → AES-decrypt → datos originales
 */
function PatientDashboard({ contract, signer, account }) {
  // Estado de cifrado: la clave se deriva una vez y se guarda en memoria de sesión
  const [encKey, setEncKey]         = useState('');
  const [keyLoading, setKeyLoading] = useState(false);

  // Formulario de subida
  const [file, setFile]             = useState(null);
  const [description, setDesc]      = useState('');
  const [uploadStatus, setUpload]   = useState('');
  const [uploading, setUploading]   = useState(false);

  // Registros del paciente
  const [records, setRecords]       = useState([]);
  const [loadingRecs, setLoadingRecs] = useState(false);

  // Autorización de doctores
  const [doctorAddr, setDoctorAddr] = useState('');
  const [authStatus, setAuthStatus] = useState('');

  // Estado de descifrado por CID
  const [decryptedViewer, setDecryptedViewer] = useState({}); // { cid: contenido }

  /**
   * DERIVACIÓN DE CLAVE
   * El usuario firma un mensaje fijo con MetaMask → hash SHA-256 = clave AES-256.
   * La firma es determinista: misma wallet + mismo mensaje → misma clave siempre.
   */
  const handleDeriveKey = async () => {
    try {
      setKeyLoading(true);
      setUpload('');
      const key = await deriveEncryptionKey(signer);
      setEncKey(key);
    } catch (err) {
      setUpload('❌ ' + (err.message.includes('rejected') ? 'Firma rechazada por el usuario.' : err.message));
    } finally {
      setKeyLoading(false);
    }
  };

  /**
   * CARGA DE REGISTROS DESDE BLOCKCHAIN
   * Llama a contract.getMyRecords() — función view que no gasta gas.
   */
  const loadRecords = useCallback(async () => {
    if (!contract) return;
    try {
      setLoadingRecs(true);
      const recs = await contract.getMyRecords();
      // Los records vienen como arrays inmutables de ethers; los convertimos a objetos
      // La struct del contrato real solo tiene cid + timestamp
      setRecords(recs.map(r => ({
        cid:       r.cid,
        timestamp: Number(r.timestamp),
      })));
    } catch (err) {
      console.error('Error cargando registros:', err);
    } finally {
      setLoadingRecs(false);
    }
  }, [contract]);

  useEffect(() => { loadRecords(); }, [loadRecords]);

  /**
   * SUBIDA DE REGISTRO MÉDICO CIFRADO
   *
   * Paso 1: Leer el archivo y convertirlo a Base64 (soporte para PDF, imágenes, etc.)
   * Paso 2: Cifrar el Base64 con AES-256 usando la clave derivada de MetaMask
   * Paso 3: Subir el CIPHERTEXT (nunca el plaintext) a IPFS → obtenemos CID
   * Paso 4: Registrar el CID en el smart contract (transacción en blockchain)
   *
   * Garantía de privacidad: IPFS almacena datos opacos; sin la clave (ligada a la
   * wallet) nadie puede reconstruir el contenido original.
   */
  const handleUpload = async (e) => {
    e.preventDefault();
    if (!encKey) return setUpload('⚠️ Primero debes derivar tu clave de cifrado.');
    if (!file && !description.trim()) return setUpload('⚠️ Adjunta un archivo o escribe una descripción.');

    try {
      setUploading(true);
      setUpload('🔐 Cifrando datos...');

      let plaintext;

      if (file) {
        // Convertir archivo binario a Base64 para poder cifrarlo como string
        const b64 = await readFileAsBase64(file);
        // Empaquetamos tipo MIME + datos para poder reconstruir el archivo al descifrar
        plaintext = JSON.stringify({ mime: file.type, name: file.name, data: b64 });
      } else {
        // Texto plano: empaquetamos como JSON para un formato uniforme
        plaintext = JSON.stringify({ mime: 'text/plain', name: 'nota.txt', data: btoa(description) });
      }

      // CIFRADO AES-256: el contenido de IPFS nunca será texto plano
      const ciphertext = encryptData(plaintext, encKey);

      setUpload('📤 Subiendo a IPFS (cifrado)...');
      const cid = await uploadToIPFS(ciphertext);

      setUpload(`⛓️ Registrando CID en blockchain...`);
      // addRecord(string _cid): el contrato solo acepta UN parámetro (el CID).
      // La descripción viaja cifrada dentro del payload de IPFS, no en la blockchain.
      const tx = await contract.addRecord(cid);
      await tx.wait(); // Esperar confirmación del bloque

      setUpload(`✅ Registro guardado.\nCID: ${cid}\nTx: ${tx.hash}`);
      setFile(null);
      setDesc('');
      loadRecords();
    } catch (err) {
      setUpload('❌ Error: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  /**
   * DESCIFRADO Y VISUALIZACIÓN DE UN REGISTRO
   * Descarga el ciphertext de IPFS por CID y lo descifra con la clave de sesión.
   */
  const handleDecrypt = async (cid) => {
    if (!encKey) return alert('Deriva tu clave de cifrado primero.');
    try {
      setDecryptedViewer(prev => ({ ...prev, [cid]: '⏳ Descargando de IPFS...' }));
      const ciphertext = await downloadFromIPFS(cid);

      const plaintext = decryptData(ciphertext, encKey);
      const parsed = JSON.parse(plaintext);

      if (parsed.mime === 'text/plain') {
        setDecryptedViewer(prev => ({ ...prev, [cid]: { type: 'text', content: atob(parsed.data) } }));
      } else {
        // Archivo binario: crear URL de descarga
        const url = base64ToDownloadUrl(parsed.data, parsed.mime);
        setDecryptedViewer(prev => ({
          ...prev,
          [cid]: { type: 'file', url, name: parsed.name, mime: parsed.mime },
        }));
      }
    } catch (err) {
      setDecryptedViewer(prev => ({ ...prev, [cid]: { type: 'error', content: err.message } }));
    }
  };

  /**
   * AUTORIZACIÓN DE DOCTOR
   * El paciente llama a grantAccess(address) — nombre real en el contrato.
   * Registra en blockchain que el doctor puede leer la lista de CIDs.
   * Esto NO comparte la clave AES; el doctor la recibe por canal seguro.
   */
  const handleAuthorize = async (e) => {
    e.preventDefault();
    try {
      setAuthStatus('⏳ Enviando transacción...');
      const tx = await contract.grantAccess(doctorAddr);
      await tx.wait();
      setAuthStatus(`✅ Doctor ${doctorAddr.slice(0,6)}...${doctorAddr.slice(-4)} autorizado en blockchain.`);
      setDoctorAddr('');
    } catch (err) {
      setAuthStatus('❌ ' + err.message);
    }
  };

  const handleRevoke = async () => {
    if (!doctorAddr) return;
    try {
      setAuthStatus('⏳ Revocando acceso...');
      const tx = await contract.revokeAccess(doctorAddr);
      await tx.wait();
      setAuthStatus(`✅ Acceso revocado para ${doctorAddr.slice(0,6)}...`);
    } catch (err) {
      setAuthStatus('❌ ' + err.message);
    }
  };

  return (
    <div style={styles.container}>
      <h2 style={styles.sectionTitle}>🧑‍⚕️ Panel del Paciente</h2>

      {/* ── PASO 0: DERIVAR CLAVE ────────────────────────────────── */}
      <section style={styles.card}>
        <h3 style={styles.cardTitle}>🔑 Paso 1: Derivar Clave de Cifrado</h3>
        <p style={styles.hint}>
          MetaMask firmará un mensaje fijo para generar tu clave AES-256 de forma determinista.
          La clave existe solo en memoria y se puede re-derivar en cualquier momento.
        </p>
        {encKey ? (
          <div style={styles.success}>
            ✅ Clave activa: <code style={styles.code}>{encKey.slice(0, 16)}…</code>
            {' '}<button style={styles.smallBtn} onClick={() => setEncKey('')}>Limpiar</button>
          </div>
        ) : (
          <button style={styles.primaryBtn} onClick={handleDeriveKey} disabled={keyLoading}>
            {keyLoading ? '⏳ Esperando firma...' : '🖊️ Firmar y Derivar Clave'}
          </button>
        )}
      </section>

      {/* ── SUBIR REGISTRO ──────────────────────────────────────── */}
      <section style={styles.card}>
        <h3 style={styles.cardTitle}>📤 Subir Registro Médico Cifrado</h3>
        <form onSubmit={handleUpload}>
          <div style={styles.formGroup}>
            <label style={styles.label}>Descripción / Nota médica</label>
            <textarea
              style={styles.textarea}
              rows={3}
              placeholder="Ej: Análisis de sangre — Glucosa 95 mg/dL, Hemoglobina 14.2 g/dL..."
              value={description}
              onChange={e => setDesc(e.target.value)}
            />
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>O adjuntar archivo (PDF, imagen, etc.)</label>
            <input
              type="file"
              style={styles.fileInput}
              accept=".pdf,.jpg,.jpeg,.png,.txt,.docx"
              onChange={e => setFile(e.target.files[0])}
            />
            {file && <span style={styles.fileName}>📎 {file.name} ({(file.size/1024).toFixed(1)} KB)</span>}
          </div>
          <button type="submit" style={styles.primaryBtn} disabled={uploading || !encKey}>
            {uploading ? '⏳ Procesando...' : '🔐 Cifrar y Subir a IPFS + Blockchain'}
          </button>
        </form>
        {uploadStatus && (
          <pre style={{
            ...styles.statusBox,
            background: uploadStatus.startsWith('✅') ? '#d4edda' : uploadStatus.startsWith('❌') ? '#f8d7da' : '#d1ecf1',
          }}>
            {uploadStatus}
          </pre>
        )}
      </section>

      {/* ── MIS REGISTROS ───────────────────────────────────────── */}
      <section style={styles.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={styles.cardTitle}>📋 Mis Registros en Blockchain</h3>
          <button style={styles.smallBtn} onClick={loadRecords}>↺ Actualizar</button>
        </div>
        {loadingRecs && <p style={styles.hint}>Consultando smart contract...</p>}
        {records.length === 0 && !loadingRecs && (
          <p style={styles.hint}>No hay registros aún.</p>
        )}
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
              <button style={styles.smallBtn} onClick={() => handleDecrypt(rec.cid)}>
                🔓 Descifrar y Ver
              </button>
            ) : (
              <DecryptedView data={decryptedViewer[rec.cid]} />
            )}
          </div>
        ))}
      </section>

      {/* ── AUTORIZAR DOCTOR ────────────────────────────────────── */}
      <section style={styles.card}>
        <h3 style={styles.cardTitle}>👨‍⚕️ Gestionar Acceso de Doctores</h3>
        <p style={styles.hint}>
          Autorizar un doctor le permite ver la lista de CIDs en el smart contract.
          Para que pueda descifrar los archivos, deberás compartirle tu clave AES
          por un canal seguro (en producción: cifrado asimétrico ECIES).
        </p>
        <form onSubmit={handleAuthorize} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <input
            style={{ ...styles.input, flex: 1 }}
            placeholder="Dirección del doctor (0x...)"
            value={doctorAddr}
            onChange={e => setDoctorAddr(e.target.value)}
          />
          <button type="submit" style={styles.primaryBtn}>✅ Autorizar</button>
          <button type="button" style={{ ...styles.primaryBtn, background: '#e74c3c' }} onClick={handleRevoke}>
            🚫 Revocar
          </button>
        </form>
        {authStatus && (
          <div style={{
            ...styles.statusBox,
            background: authStatus.startsWith('✅') ? '#d4edda' : '#f8d7da',
            marginTop: '10px',
          }}>
            {authStatus}
          </div>
        )}

        {/* Mostrar la clave para compartir con el doctor */}
        {encKey && (
          <div style={{ marginTop: '16px', background: '#fff3cd', padding: '12px', borderRadius: '6px' }}>
            <strong>🔑 Tu clave AES (comparte con el doctor por canal seguro):</strong>
            <br />
            <code style={{ fontSize: '11px', wordBreak: 'break-all' }}>{encKey}</code>
          </div>
        )}
      </section>
    </div>
  );
}

/** Sub-componente: muestra el resultado descifrado de un registro */
function DecryptedView({ data }) {
  if (typeof data === 'string') {
    return <p style={{ color: '#6c757d', fontSize: '13px' }}>{data}</p>;
  }
  if (data.type === 'error') {
    return <p style={{ color: '#dc3545', fontSize: '13px' }}>❌ {data.content}</p>;
  }
  if (data.type === 'text') {
    return (
      <div style={{ background: '#f8f9fa', padding: '10px', borderRadius: '4px', marginTop: '8px' }}>
        <strong>Contenido descifrado:</strong>
        <pre style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap', fontSize: '13px' }}>{data.content}</pre>
      </div>
    );
  }
  if (data.type === 'file') {
    return (
      <div style={{ marginTop: '8px' }}>
        <a href={data.url} download={data.name} style={{ color: '#007bff' }}>
          ⬇️ Descargar archivo descifrado: {data.name}
        </a>
      </div>
    );
  }
  return null;
}

const styles = {
  container: { display: 'flex', flexDirection: 'column', gap: '20px' },
  sectionTitle: { color: '#2c3e50', borderBottom: '2px solid #3498db', paddingBottom: '8px' },
  card: { background: 'white', borderRadius: '10px', padding: '24px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' },
  cardTitle: { margin: '0 0 16px 0', color: '#34495e', fontSize: '16px' },
  hint: { color: '#6c757d', fontSize: '13px', margin: '0 0 12px 0', lineHeight: '1.5' },
  formGroup: { marginBottom: '16px' },
  label: { display: 'block', fontWeight: 'bold', fontSize: '14px', marginBottom: '6px', color: '#495057' },
  textarea: { width: '100%', padding: '10px', border: '1px solid #dee2e6', borderRadius: '6px', fontSize: '14px', boxSizing: 'border-box', resize: 'vertical' },
  fileInput: { display: 'block', marginBottom: '6px' },
  fileName: { fontSize: '13px', color: '#6c757d' },
  input: { padding: '10px', border: '1px solid #dee2e6', borderRadius: '6px', fontSize: '14px' },
  primaryBtn: { background: '#3498db', color: 'white', border: 'none', borderRadius: '6px', padding: '10px 20px', cursor: 'pointer', fontSize: '14px', fontWeight: 'bold' },
  smallBtn: { background: '#6c757d', color: 'white', border: 'none', borderRadius: '4px', padding: '4px 10px', cursor: 'pointer', fontSize: '12px' },
  success: { background: '#d4edda', border: '1px solid #c3e6cb', borderRadius: '6px', padding: '10px', fontSize: '14px', color: '#155724' },
  statusBox: { padding: '12px', borderRadius: '6px', fontSize: '13px', margin: '12px 0 0', whiteSpace: 'pre-wrap', wordBreak: 'break-all' },
  recordCard: { border: '1px solid #dee2e6', borderRadius: '8px', padding: '16px', marginBottom: '12px' },
  recordHeader: { display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' },
  recordNum: { background: '#3498db', color: 'white', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', flexShrink: 0 },
  recordDesc: { fontWeight: 'bold', flex: 1, color: '#2c3e50' },
  recordDate: { fontSize: '12px', color: '#6c757d' },
  cidRow: { display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' },
  cidLabel: { fontSize: '12px', color: '#6c757d', whiteSpace: 'nowrap' },
  cid: { fontSize: '11px', background: '#f8f9fa', padding: '2px 6px', borderRadius: '4px', wordBreak: 'break-all' },
  code: { background: '#f8f9fa', padding: '2px 6px', borderRadius: '4px', fontFamily: 'monospace' },
};

export default PatientDashboard;
