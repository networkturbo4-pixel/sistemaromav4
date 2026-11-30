// Carga diferida (on-demand) de bibliotecas pesadas externas para no bloquear el arranque inicial

const scriptPromises = new Map<string, Promise<void>>();

function loadScriptOnce(src: string, checkReady: () => boolean): Promise<void> {
  if (checkReady()) return Promise.resolve();

  const existing = scriptPromises.get(src);
  if (existing) return existing;

  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromises.delete(src);
      reject(new Error(`No se pudo cargar el script externo: ${src}`));
    };
    document.head.appendChild(script);
  });

  scriptPromises.set(src, promise);
  return promise;
}

const FABRIC_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js';
const JSPDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';

export async function ensureFabricLoaded(): Promise<any> {
  await loadScriptOnce(FABRIC_CDN, () => Boolean((window as any).fabric));
  return (window as any).fabric;
}

export async function ensureJsPdfLoaded(): Promise<any> {
  await loadScriptOnce(JSPDF_CDN, () => Boolean((window as any).jspdf?.jsPDF || (window as any).jsPDF));
  return (window as any).jspdf?.jsPDF || (window as any).jsPDF;
}
