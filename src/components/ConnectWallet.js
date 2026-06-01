import React from 'react';

/**
 * Botón de conexión a MetaMask.
 * Muestra instrucciones si MetaMask no está instalado.
 */
function ConnectWallet({ onConnect, loading, error }) {
  const hasMetaMask = typeof window.ethereum !== 'undefined';

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.icon}>🔐</div>
        <h2 style={styles.title}>Sistema EHR Descentralizado</h2>
        <p style={styles.desc}>
          Conecta tu billetera MetaMask para acceder al sistema de
          historiales médicos cifrados en blockchain.
        </p>

        {!hasMetaMask && (
          <div style={styles.warning}>
            ⚠️ MetaMask no detectado. Por favor instala la extensión desde{' '}
            <a href="https://metamask.io" target="_blank" rel="noreferrer">
              metamask.io
            </a>
          </div>
        )}

        {error && <div style={styles.error}>❌ {error}</div>}

        <button
          style={{
            ...styles.connectBtn,
            opacity: loading || !hasMetaMask ? 0.6 : 1,
            cursor: loading || !hasMetaMask ? 'not-allowed' : 'pointer',
          }}
          onClick={onConnect}
          disabled={loading || !hasMetaMask}
        >
          {loading ? '⏳ Conectando...' : '🦊 Conectar con MetaMask'}
        </button>

        <div style={styles.infoBox}>
          <p style={styles.infoTitle}>Red requerida:</p>
          <p style={styles.infoText}>Hardhat Local — Chain ID: 31337</p>
          <p style={styles.infoText}>RPC: http://127.0.0.1:8545</p>
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: '60vh',
  },
  card: {
    background: 'white',
    borderRadius: '12px',
    padding: '40px',
    maxWidth: '420px',
    width: '100%',
    boxShadow: '0 4px 20px rgba(0,0,0,0.1)',
    textAlign: 'center',
  },
  icon: { fontSize: '48px', marginBottom: '16px' },
  title: { color: '#2c3e50', marginBottom: '12px' },
  desc: { color: '#7f8c8d', lineHeight: '1.6', marginBottom: '24px' },
  connectBtn: {
    backgroundColor: '#f6851b',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    padding: '14px 32px',
    fontSize: '16px',
    fontWeight: 'bold',
    width: '100%',
    marginBottom: '20px',
  },
  warning: {
    background: '#fff3cd',
    border: '1px solid #ffc107',
    borderRadius: '6px',
    padding: '10px',
    marginBottom: '16px',
    fontSize: '14px',
    color: '#856404',
  },
  error: {
    background: '#f8d7da',
    border: '1px solid #dc3545',
    borderRadius: '6px',
    padding: '10px',
    marginBottom: '16px',
    fontSize: '14px',
    color: '#721c24',
  },
  infoBox: {
    background: '#f8f9fa',
    borderRadius: '6px',
    padding: '12px',
    textAlign: 'left',
  },
  infoTitle: { fontWeight: 'bold', margin: '0 0 4px 0', fontSize: '13px', color: '#495057' },
  infoText: { margin: '2px 0', fontSize: '12px', color: '#6c757d', fontFamily: 'monospace' },
};

export default ConnectWallet;
