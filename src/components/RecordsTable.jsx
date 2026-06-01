import React from 'react';

/* ─── Spinner inline ─────────────────────────────────────────────── */
const Spinner = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
    style={{ animation: 'spin 0.75s linear infinite', display: 'inline-block', verticalAlign: 'middle' }}>
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
    <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/* ─── Badge de estado del registro ──────────────────────────────── */
function StatusBadge({ data }) {
  if (!data) {
    return (
      <span style={badge('#F1F5F9', '#64748B')}>🔒 Cifrado</span>
    );
  }
  if (typeof data === 'string') {
    return (
      <span style={badge('#EFF6FF', '#1A56DB')}>
        <Spinner size={12} /> <span style={{ marginLeft: 4 }}>Procesando…</span>
      </span>
    );
  }
  if (data.type === 'error') return <span style={badge('#FEF2F2', '#C81E1E')}>❌ Error</span>;
  if (data.type === 'text')  return <span style={badge('#F0FDF4', '#057A55')}>✅ Texto</span>;
  if (data.type === 'file')  return <span style={badge('#F0FDF4', '#057A55')}>✅ Archivo</span>;
  return null;
}

function badge(bg, color) {
  return {
    background: bg, color, borderRadius: 12,
    padding: '3px 10px', fontSize: 11, fontWeight: 600,
    display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap',
  };
}

/* ─── Contenido expandido debajo de la fila ─────────────────────── */
function ExpandedRow({ data }) {
  if (!data || typeof data === 'string') return null;
  if (data.type === 'error') {
    return (
      <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 6, padding: '10px 14px', fontSize: 13, color: '#C81E1E' }}>
        {data.content}
      </div>
    );
  }
  if (data.type === 'text') {
    return (
      <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 6, padding: '12px 16px' }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: '#64748B', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Contenido descifrado
        </div>
        <pre style={{ margin: 0, fontFamily: 'inherit', fontSize: 13, color: '#1E293B', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
          {data.content}
        </pre>
      </div>
    );
  }
  if (data.type === 'file') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 6, padding: '10px 14px' }}>
        <span style={{ fontSize: 20 }}>📄</span>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#065F46' }}>Archivo descifrado listo</div>
          <div style={{ fontSize: 12, color: '#64748B' }}>{data.mime}</div>
        </div>
        <a
          href={data.url} download={data.name}
          style={{ marginLeft: 'auto', background: '#057A55', color: 'white', borderRadius: 6, padding: '6px 14px', fontSize: 12, fontWeight: 600, textDecoration: 'none' }}
        >
          ⬇ Descargar {data.name}
        </a>
      </div>
    );
  }
  return null;
}

/* ─── Tabla de registros médicos ────────────────────────────────── */
function RecordsTable({ records, onDecrypt, decryptedViewer, decryptLabel = 'Descifrar' }) {
  if (records.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '40px 20px', color: '#94A3B8' }}>
        <div style={{ fontSize: 40, marginBottom: 12 }}>📭</div>
        <div style={{ fontSize: 14 }}>No hay registros aún.</div>
      </div>
    );
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr style={{ background: '#F8FAFC', borderBottom: '2px solid #E2E8F0' }}>
            {['#', 'Fecha y Hora', 'CID IPFS', 'Estado', 'Acción'].map(h => (
              <th key={h} style={{
                padding: '10px 14px', textAlign: 'left',
                fontSize: 11, fontWeight: 700, color: '#64748B',
                textTransform: 'uppercase', letterSpacing: '0.05em',
                whiteSpace: 'nowrap',
              }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {records.map((rec, i) => {
            const data = decryptedViewer[rec.cid];
            const isLoading = typeof data === 'string';
            const isDecrypted = data && typeof data !== 'string';
            const hasExpanded = isDecrypted;

            return (
              <React.Fragment key={rec.cid}>
                <tr style={{
                  borderBottom: hasExpanded ? 'none' : '1px solid #F1F5F9',
                  background: i % 2 === 0 ? '#FFFFFF' : '#FAFAFA',
                  transition: 'background 0.15s',
                }}>
                  {/* # */}
                  <td style={{ padding: '12px 14px', color: '#94A3B8', fontWeight: 600, width: 40 }}>
                    {i + 1}
                  </td>

                  {/* Fecha */}
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', color: '#475569' }}>
                    {new Date(rec.timestamp * 1000).toLocaleString('es-MX', {
                      day: '2-digit', month: 'short', year: 'numeric',
                      hour: '2-digit', minute: '2-digit',
                    })}
                  </td>

                  {/* CID IPFS */}
                  <td style={{ padding: '12px 14px', maxWidth: 260 }}>
                    <code style={{
                      fontSize: 11, background: '#F1F5F9', padding: '2px 6px',
                      borderRadius: 4, color: '#475569',
                      display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }} title={rec.cid}>
                      {rec.cid}
                    </code>
                  </td>

                  {/* Estado */}
                  <td style={{ padding: '12px 14px' }}>
                    <StatusBadge data={data} />
                  </td>

                  {/* Acción */}
                  <td style={{ padding: '12px 14px' }}>
                    {!isDecrypted ? (
                      <button
                        onClick={() => onDecrypt(rec.cid)}
                        disabled={isLoading}
                        style={{
                          background: isLoading ? '#E2E8F0' : '#1A56DB',
                          color: isLoading ? '#94A3B8' : 'white',
                          border: 'none', borderRadius: 6,
                          padding: '6px 14px', fontSize: 12, fontWeight: 600,
                          cursor: isLoading ? 'not-allowed' : 'pointer',
                          display: 'inline-flex', alignItems: 'center', gap: 6,
                        }}
                      >
                        {isLoading ? <Spinner size={12} /> : '🔓'} {isLoading ? 'Cargando…' : decryptLabel}
                      </button>
                    ) : (
                      <span style={{ fontSize: 12, color: '#057A55', fontWeight: 600 }}>✓ Listo</span>
                    )}
                  </td>
                </tr>

                {/* Fila expandida con contenido descifrado */}
                {hasExpanded && (
                  <tr style={{ borderBottom: '1px solid #F1F5F9', background: i % 2 === 0 ? '#FFFFFF' : '#FAFAFA' }}>
                    <td colSpan={5} style={{ padding: '0 14px 14px 14px' }}>
                      <ExpandedRow data={data} />
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default RecordsTable;
