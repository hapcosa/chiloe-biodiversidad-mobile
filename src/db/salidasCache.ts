import {getSyncState, setSyncState} from './syncState';
import type {Clima, Mareas} from '../types/salidas';

// Último clima y últimas mareas consultados, para abrir la app sin red en
// terreno (offline-first). Como la portada, van enteros en `sync_state`: se
// reemplazan completos y nadie los consulta por partes. Sin red se muestran
// con su antigüedad bien visible (`actualizado` del propio clima).

export interface SalidasGuardadas {
  clima: Clima;
  mareas: Mareas | null;
  // Si el punto era el GPS de la persona o Castro, para rotular la hoja.
  origen: 'gps' | 'castro';
}

const CLAVE = 'salidas';

export const saveCachedSalidas = async (datos: SalidasGuardadas): Promise<void> => {
  await setSyncState(CLAVE, JSON.stringify(datos));
};

export const getCachedSalidas = async (): Promise<SalidasGuardadas | null> => {
  const raw = await getSyncState(CLAVE);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<SalidasGuardadas>;
    const clima = parsed.clima;
    // Una versión futura pudo guardar otra forma: mejor nada que reventar.
    if (!clima || !Array.isArray(clima.dias) || !Array.isArray(clima.reglas) || !clima.ahora) {
      return null;
    }
    const mareas = parsed.mareas && Array.isArray(parsed.mareas.eventos) ? parsed.mareas : null;
    return {
      clima,
      mareas,
      origen: parsed.origen === 'gps' ? 'gps' : 'castro',
    };
  } catch {
    return null;
  }
};
