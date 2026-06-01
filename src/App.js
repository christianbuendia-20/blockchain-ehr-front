import React, { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';

import MedicalRecordABI from './MedicalRecord.json';
import { Toast, useToast } from './components/Toast.jsx';
import Navbar from './components/Navbar.jsx';
import Home from './pages/Home.jsx';
import PatientPanel from './pages/PatientPanel.jsx';
import DoctorPanel from './pages/DoctorPanel.jsx';
import { checkIPFSConnection } from './utils/ipfs';

// ── Contrato en la red Hardhat local (actualiza si vuelves a desplegar) ──
const CONTRACT_ADDRESS = '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512';
const HARDHAT_CHAIN_ID = 31337n; // ethers v6 usa BigInt para chainId

function App() {
  /* ── Estado de sesión Web3 ── */
  const [account,  setAccount]  = useState(null);
  const [signer,   setSigner]   = useState(null);
  const [contract, setContract] = useState(null);

  /* ── Rol activo: null | 'patient' | 'doctor' ── */
  const [role, setRole] = useState(null);

  /* ── Estado de la conexión ── */
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  /* ── Estado del nodo IPFS local ── */
  const [ipfsStatus, setIpfsStatus] = useState({ connected: false, version: '' });

  /* ── Sistema de toasts ── */
  const { toasts, addToast, removeToast } = useToast();

  /* ──────────────────────────────────────────────────────────────────
     INICIALIZACIÓN: verificar sesión MetaMask previa + ping IPFS
  ─────────────────────────────────────────────────────────────────── */
  useEffect(() => {
    if (window.ethereum) {
      window.ethereum.request({ method: 'eth_accounts' }).then(accs => {
        if (accs.length > 0) connectWallet();
      });
    }
    checkIPFSConnection().then(setIpfsStatus);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ──────────────────────────────────────────────────────────────────
     LISTENERS DE METAMASK
     - accountsChanged: re-inicializa o limpia sesión
     - chainChanged: recarga para evitar estado inconsistente
  ─────────────────────────────────────────────────────────────────── */
  useEffect(() => {
    if (!window.ethereum) return;

    const onAccounts = (accs) => {
      if (accs.length === 0) resetSession();
      else connectWallet();
    };
    const onChain = () => window.location.reload();

    window.ethereum.on('accountsChanged', onAccounts);
    window.ethereum.on('chainChanged', onChain);
    return () => {
      window.ethereum.removeListener('accountsChanged', onAccounts);
      window.ethereum.removeListener('chainChanged', onChain);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ──────────────────────────────────────────────────────────────────
     CONEXIÓN A METAMASK E INSTANCIACIÓN DEL CONTRATO
     ethers v6: BrowserProvider → getSigner() async → Contract(addr, abi, signer)
  ─────────────────────────────────────────────────────────────────── */
  const connectWallet = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      if (!window.ethereum) throw new Error('MetaMask no detectado.');

      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send('eth_requestAccounts', []);

      const network = await provider.getNetwork();
      if (network.chainId !== HARDHAT_CHAIN_ID) {
        throw new Error(
          `Red incorrecta (Chain ID: ${network.chainId}). ` +
          `Conecta MetaMask a Hardhat Local (31337, http://127.0.0.1:8545).`
        );
      }

      const walletSigner = await provider.getSigner();
      const address = await walletSigner.getAddress();
      const medContract = new ethers.Contract(CONTRACT_ADDRESS, MedicalRecordABI, walletSigner);

      setAccount(address);
      setSigner(walletSigner);
      setContract(medContract);
    } catch (err) {
      const msg = err.code === 4001 ? 'Conexión rechazada.' : err.message;
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const resetSession = () => {
    setAccount(null);
    setSigner(null);
    setContract(null);
    setRole(null);
  };

  /* ──────────────────────────────────────────────────────────────────
     SELECCIÓN DE ROL
     Si ya está conectado, navega directo al panel.
     Si no, primero conecta y luego Home redirige.
  ─────────────────────────────────────────────────────────────────── */
  const handleSelectRole = (selectedRole) => {
    setRole(selectedRole);
  };

  /* ──────────────────────────────────────────────────────────────────
     ROUTING CONDICIONAL
     - Sin cuenta        → Home (conexión + selección de rol)
     - Sin rol (cuenta)  → Home (solo selección de rol)
     - Rol = patient     → Navbar + PatientPanel
     - Rol = doctor      → Navbar + DoctorPanel
  ─────────────────────────────────────────────────────────────────── */
  const showPanel = account && role;

  return (
    <>
      {/* Toasts: contenedor global, fijo en esquina inferior derecha */}
      <Toast toasts={toasts} removeToast={removeToast} />

      {!showPanel ? (
        <Home
          ipfsStatus={ipfsStatus}
          onConnect={connectWallet}
          loading={loading}
          error={error}
          account={account}
          onSelectRole={handleSelectRole}
        />
      ) : (
        <div style={{ minHeight: '100vh', background: '#F8FAFC' }}>
          <Navbar
            account={account}
            role={role}
            ipfsStatus={ipfsStatus}
            onChangeRole={() => setRole(null)}
            onDisconnect={resetSession}
          />

          {role === 'patient' ? (
            <PatientPanel
              contract={contract}
              signer={signer}
              account={account}
              addToast={addToast}
            />
          ) : (
            <DoctorPanel
              contract={contract}
              signer={signer}
              account={account}
              addToast={addToast}
            />
          )}
        </div>
      )}
    </>
  );
}

export default App;
