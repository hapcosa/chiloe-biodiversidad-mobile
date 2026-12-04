// Lógica pura del widget de clima y mareas, separada de la pantalla para
// poder testearla. Es la misma que usa el portal
// (services/web-publica/src/datos/clima.ts y mareas.ts), con una diferencia:
// acá las horas y los días se calculan con la hora del teléfono, como en el
// resto de la app, en vez de forzar America/Santiago con Intl (el soporte de
// zonas horarias de Hermes depende del dispositivo).
import type {EventoMarea, FranjaClima, NivelVeredicto, TipoMarea} from '../types/salidas';

// Sin ubicación compartida, el clima es el de Castro: está al centro de la
// isla y es donde parte la mayoría de las salidas.
export const CASTRO = {lat: -42.48, lng: -73.76} as const;

// El backend lleva la coordenada a celdas de 0,05° antes de consultar a MET
// Norway, pero el gateway guarda la URL en su registro de accesos: lo que sale
// del teléfono ya va redondeado a 0,01° (~1 km).
export const redondearCoordenada = (valor: number): number => Math.round(valor * 100) / 100 || 0;

export type TipoIconoClima =
  | 'sol'
  | 'luna'
  | 'nubes-sol'
  | 'nubes-luna'
  | 'nubes'
  | 'niebla'
  | 'chubascos'
  | 'lluvia'
  | 'aguanieve'
  | 'nieve'
  | 'tormenta';

const ESTADOS: Record<string, {etiqueta: string; dia: TipoIconoClima; noche: TipoIconoClima}> = {
  despejado: {etiqueta: 'Despejado', dia: 'sol', noche: 'luna'},
  parcial: {
    etiqueta: 'Nubosidad parcial',
    dia: 'nubes-sol',
    noche: 'nubes-luna',
  },
  nublado: {etiqueta: 'Nublado', dia: 'nubes', noche: 'nubes'},
  niebla: {etiqueta: 'Niebla', dia: 'niebla', noche: 'niebla'},
  chubascos: {etiqueta: 'Chubascos', dia: 'chubascos', noche: 'chubascos'},
  lluvia: {etiqueta: 'Lluvia', dia: 'lluvia', noche: 'lluvia'},
  aguanieve: {etiqueta: 'Aguanieve', dia: 'aguanieve', noche: 'aguanieve'},
  nieve: {etiqueta: 'Nieve', dia: 'nieve', noche: 'nieve'},
  tormenta: {etiqueta: 'Tormenta', dia: 'tormenta', noche: 'tormenta'},
};

// `desconocido` y cualquier estado nuevo del backend: nubes es el icono que
// menos promete.
const SIN_DATO = {
  etiqueta: 'Sin dato',
  dia: 'nubes',
  noche: 'nubes',
} as const;

export const iconoDeEstado = (estado: string, deNoche = false): TipoIconoClima => {
  const info = ESTADOS[estado] ?? SIN_DATO;
  return deNoche ? info.noche : info.dia;
};

export const etiquetaDeEstado = (estado: string): string => (ESTADOS[estado] ?? SIN_DATO).etiqueta;

export const FRANJAS: Record<FranjaClima, string> = {
  manana: 'Mañana',
  tarde: 'Tarde',
  noche: 'Noche',
};
export const NIVELES: Record<NivelVeredicto, string> = {
  verde: 'Verde',
  amarillo: 'Amarillo',
  rojo: 'Rojo',
};
export const TIPOS_MAREA: Record<TipoMarea, string> = {
  pleamar: 'Pleamar',
  bajamar: 'Bajamar',
};

const finito = (valor: number | null | undefined): valor is number =>
  valor !== null && valor !== undefined && Number.isFinite(valor);

// toLocaleString con locale no está garantizado en todos los Hermes: la coma
// decimal se pone a mano.
const decimal = (valor: number, decimales: number): string =>
  valor.toFixed(decimales).replace('.', ',');

export const temperatura = (celsius: number | null | undefined): string =>
  finito(celsius) ? `${Math.round(celsius) || 0}°` : '–';

export const lluvia = (mm: number | null | undefined): string => {
  if (!finito(mm)) {
    return '–';
  }
  if (mm === 0) {
    return 'Sin lluvia';
  }
  if (mm < 0.1) {
    return 'Llovizna';
  }
  return `${decimal(Math.round(mm * 10) / 10, mm % 1 === 0 ? 0 : 1)} mm`;
};

export const viento = (kmh: number | null | undefined): string =>
  finito(kmh) ? `${Math.round(kmh)} km/h` : '–';

export const altura = (metros: number | null | undefined): string =>
  finito(metros) ? `${decimal(metros, 1)} m` : '–';

const dos = (n: number): string => String(n).padStart(2, '0');

const aFecha = (instante: Date | string | null | undefined): Date | null => {
  if (!instante) {
    return null;
  }
  const fecha = typeof instante === 'string' ? new Date(instante) : instante;
  return Number.isNaN(fecha.getTime()) ? null : fecha;
};

/** "07:05", hora del teléfono. */
export const hora = (instante: Date | string | null | undefined): string => {
  const fecha = aFecha(instante);
  return fecha ? `${dos(fecha.getHours())}:${dos(fecha.getMinutes())}` : '–';
};

/** "6–12 h"; la franja de la noche termina a medianoche y se lee "18–24 h". */
export const rangoHoras = (desde: string, hasta: string): string => {
  const inicio = aFecha(desde);
  const fin = aFecha(hasta);
  if (!inicio || !fin) {
    return '';
  }
  return `${inicio.getHours()}–${fin.getHours() || 24} h`;
};

/** Fecha civil `YYYY-MM-DD` del instante, en la hora del teléfono. */
export const fechaLocal = (instante: Date): string =>
  `${instante.getFullYear()}-${dos(instante.getMonth() + 1)}-${dos(instante.getDate())}`;

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** "Hoy, martes 1" para hoy; "Miércoles 2" para el resto. */
export const nombreDelDia = (fecha: string, ahora: Date): string => {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  if (!anio || !mes || !dia) {
    return fecha;
  }
  const semana = DIAS_SEMANA[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()] ?? '';
  if (fecha === fechaLocal(ahora)) {
    return `Hoy, ${semana} ${dia}`;
  }
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)} ${dia}`;
};

export const haceCuanto = (iso: string, ahora: Date): string => {
  const instante = new Date(iso).getTime();
  if (Number.isNaN(instante)) {
    return '';
  }
  const minutos = Math.floor((ahora.getTime() - instante) / 60_000);
  if (minutos < 1) {
    return 'recién';
  }
  if (minutos < 60) {
    return `hace ${minutos} min`;
  }
  const horas = Math.floor(minutos / 60);
  if (horas < 24) {
    return `hace ${horas} h`;
  }
  const dias = Math.floor(horas / 24);
  return `hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
};

// Pasadas unas horas el pronóstico de "hoy" ya puede ser otro: sin red, la
// hoja lo marca como viejo en vez de presentarlo como vigente.
export const HORAS_PARA_VIEJO = 3;

export const esViejo = (iso: string, ahora: Date): boolean => {
  const instante = new Date(iso).getTime();
  return Number.isNaN(instante) || ahora.getTime() - instante > HORAS_PARA_VIEJO * 3_600_000;
};

export interface EstadoMarea {
  /** null si todavía no hay una marea anterior a "ahora" con qué comparar. */
  tendencia: 'subiendo' | 'bajando' | null;
  proxima: EventoMarea | null;
}

/** Después de una bajamar la marea sube hasta la pleamar siguiente, y al revés. */
export const estadoMarea = (eventos: EventoMarea[], ahora: Date): EstadoMarea => {
  const momento = ahora.getTime();
  let anterior: EventoMarea | null = null;
  let proxima: EventoMarea | null = null;
  for (const evento of eventos) {
    if (new Date(evento.instante).getTime() <= momento) {
      anterior = evento;
    } else {
      proxima = evento;
      break;
    }
  }
  const tendencia = anterior ? (anterior.tipo === 'bajamar' ? 'subiendo' : 'bajando') : null;
  return {tendencia, proxima};
};

/** Mareas del día civil `YYYY-MM-DD`. */
export const mareasDelDia = (eventos: EventoMarea[], fecha: string): EventoMarea[] =>
  eventos.filter(evento => fechaLocal(new Date(evento.instante)) === fecha);

/** "a 13 km" del puerto; menos de un kilómetro no vale la pena decirlo. */
export const distancia = (km: number): string =>
  !Number.isFinite(km) || km < 1 ? '' : `a ${Math.round(km)} km`;
