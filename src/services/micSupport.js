/**
 * ¿Este navegador puede grabar con el micrófono? Exige contexto seguro (HTTPS o localhost),
 * getUserMedia y MediaRecorder. Lo usan la grabadora y los lugares que deciden si mostrar el botón.
 */
export function isMicSupported() {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext === true &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined'
  );
}
