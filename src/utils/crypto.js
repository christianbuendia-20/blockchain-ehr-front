import CryptoJS from 'crypto-js';

// Mensaje fijo firmado para derivar la clave. Nunca cambia → clave siempre reproducible.
const SIGNING_MESSAGE = 'EHR_DERIVE_KEY_V1';

/**
 * DERIVACIÓN DE CLAVE CRIPTOGRÁFICA desde la firma de MetaMask.
 *
 * Flujo:
 *   1. El usuario firma SIGNING_MESSAGE con su clave privada (vía MetaMask).
 *   2. La firma ECDSA es determinista (RFC 6979): misma clave + mismo mensaje = misma firma.
 *   3. Se aplica SHA-256 a la firma para obtener 256 bits → clave AES-256.
 *
 * Ventaja de diseño: la clave nunca se almacena en ningún lugar; siempre
 * puede re-derivarse a partir de la wallet. Quien controla la clave privada
 * controla el acceso a los datos cifrados.
 */
export async function deriveEncryptionKey(signer) {
  // personal_sign añade el prefijo "\x19Ethereum Signed Message:\n" para evitar
  // que firmas maliciosas puedan ser usadas como transacciones válidas.
  const signature = await signer.signMessage(SIGNING_MESSAGE);

  // SHA-256 comprime la firma (65 bytes) a exactamente 32 bytes → clave AES-256
  return CryptoJS.SHA256(signature).toString();
}

/**
 * Cifra datos en texto plano con AES-256 (modo CBC con IV aleatorio, PKCS7 padding).
 * CryptoJS serializa IV + ciphertext en un único string Base64 con prefijo "Salted__".
 *
 * @param {string} plaintext  - Contenido a cifrar (texto o Base64 de un archivo)
 * @param {string} key        - Clave derivada de 64 hex chars (256 bits)
 * @returns {string}          - Ciphertext en Base64 (seguro para almacenar en IPFS)
 */
export function encryptData(plaintext, key) {
  return CryptoJS.AES.encrypt(plaintext, key).toString();
}

/**
 * Descifra datos cifrados con AES-256.
 * Requiere exactamente la misma clave usada en encryptData.
 *
 * @param {string} ciphertext - String Base64 producido por encryptData
 * @param {string} key        - Clave derivada de la wallet del paciente
 * @returns {string}          - Texto plano original (o Base64 del archivo)
 */
export function decryptData(ciphertext, key) {
  const bytes = CryptoJS.AES.decrypt(ciphertext, key);
  const decrypted = bytes.toString(CryptoJS.enc.Utf8);
  if (!decrypted) {
    throw new Error('Descifrado fallido: clave incorrecta o datos corruptos.');
  }
  return decrypted;
}

/**
 * Lee un File del navegador y devuelve su contenido como string Base64.
 * Permite cifrar archivos binarios (PDF, imágenes) convirtiéndolos primero a texto.
 */
export function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // reader.result = "data:<mime>;base64,<datos>"  → extraemos solo los datos
      const base64 = reader.result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Error leyendo el archivo.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Convierte un string Base64 (contenido descifrado de un archivo) en una URL
 * de objeto descargable por el navegador.
 */
export function base64ToDownloadUrl(base64Data, mimeType = 'application/octet-stream') {
  const byteChars = atob(base64Data);
  const byteArray = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteArray[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([byteArray], { type: mimeType });
  return URL.createObjectURL(blob);
}
