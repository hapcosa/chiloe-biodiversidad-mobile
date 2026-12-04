// Espejo de `GET /api/v1/clima` y `GET /api/v1/mareas` de salidas-service
// (ADR #33 y #34 del backend; contrato en services/salidas-service/README.md).

export type NivelVeredicto = 'verde' | 'amarillo' | 'rojo';
export type FranjaClima = 'manana' | 'tarde' | 'noche';

export interface BloqueClima {
  franja: FranjaClima;
  desde: string;
  hasta: string;
  temp_min_c: number;
  temp_max_c: number;
  lluvia_mm: number;
  // `null` en Chiloé: MET Norway solo los publica para la región nórdica.
  prob_lluvia: number | null;
  viento_kmh: number;
  rafagas_kmh: number | null;
  estado: string;
  simbolo: string;
}

export interface DiaClima {
  fecha: string;
  veredicto: {nivel: NivelVeredicto; texto: string; motivos: string[]};
  bloques: BloqueClima[];
}

export interface Clima {
  ubicacion: {lat: number; lng: number};
  actualizado: string;
  desactualizado: boolean;
  ahora: {
    instante?: string;
    temp_c: number;
    viento_kmh: number;
    estado: string;
    simbolo: string;
  };
  dias: DiaClima[];
  reglas: {nivel: NivelVeredicto; condicion: string}[];
  fuente: {nombre: string; licencia: string; url: string};
}

export type TipoMarea = 'pleamar' | 'bajamar';

export interface EventoMarea {
  instante: string;
  tipo: TipoMarea;
  altura_m: number;
}

export interface Mareas {
  puerto: {id: string; nombre: string; lat: number; lng: number};
  distancia_km: number;
  eventos: EventoMarea[];
  vigente_hasta: string;
  fuente: {nombre: string; descripcion: string; url: string};
  aviso: string;
}
