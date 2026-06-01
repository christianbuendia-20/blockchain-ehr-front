/**
 * CLIENTE IPFS — Interfaz directa con el nodo Kubo local vía HTTP RPC API.
 *
 * Por qué fetch en lugar de ipfs-http-client:
 *   ipfs-http-client v57+ es ESM-only y rompe el pipeline de Webpack 5 de
 *   Create React App (requiere polyfills de módulos Node.js que CRA no incluye
 *   sin ejectar). Este módulo implementa exactamente los mismos endpoints HTTP
 *   que usa ipfs-http-client internamente, con cero dependencias adicionales.
 *
 * Documentación oficial del API: https://docs.ipfs.tech/reference/kubo/rpc/
 */

const IPFS_API_BASE = 'http://localhost:5001/api/v0';

/**
 * Sube contenido cifrado al nodo IPFS local.
 *
 * Usa el endpoint POST /api/v0/add con multipart/form-data.
 * El nodo retorna un objeto JSON con el campo "Hash" = CID del archivo.
 *
 * @param {string} encryptedContent - Ciphertext en Base64 (ya cifrado con AES)
 * @returns {Promise<string>} CID del contenido almacenado (ej. "QmXyz...")
 */
export async function uploadToIPFS(encryptedContent) {
  const formData = new FormData();
  // Se sube como blob de texto plano; el contenido ya está cifrado → IPFS
  // almacena datos opacos y no puede inferir información médica.
  const blob = new Blob([encryptedContent], { type: 'text/plain' });
  formData.append('file', blob, 'encrypted_record.txt');

  const response = await fetch(`${IPFS_API_BASE}/add`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`IPFS add falló (${response.status}): ${errText}`);
  }

  const data = await response.json();
  // data.Hash es el CID (Content Identifier) calculado por el nodo
  return data.Hash;
}

/**
 * Descarga contenido desde IPFS por su CID.
 *
 * Usa el endpoint POST /api/v0/cat?arg=<CID>.
 * Retorna el ciphertext crudo; el llamador debe descifrarlo.
 *
 * @param {string} cid - Content Identifier IPFS
 * @returns {Promise<string>} Ciphertext tal como fue almacenado
 */
export async function downloadFromIPFS(cid) {
  const response = await fetch(`${IPFS_API_BASE}/cat?arg=${encodeURIComponent(cid)}`, {
    method: 'POST',
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`IPFS cat falló (${response.status}): ${errText}`);
  }

  return await response.text();
}

/**
 * Verifica si el nodo IPFS local está disponible.
 * Útil para mostrar un indicador de estado en la UI.
 */
export async function checkIPFSConnection() {
  try {
    const response = await fetch(`${IPFS_API_BASE}/version`, { method: 'POST' });
    if (response.ok) {
      const data = await response.json();
      return { connected: true, version: data.Version };
    }
    return { connected: false };
  } catch {
    return { connected: false };
  }
}
