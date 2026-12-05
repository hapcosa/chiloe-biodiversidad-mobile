import type {LicenciaFoto} from '../types/avistamiento';

// Opciones de licencia para la foto de un encuentro, las mismas que usa
// iNaturalist para que la comunidad las reconozca (Fase 10 del backend,
// "Licencias de fotografías"; ADR #35). CC BY por defecto: es abierta y
// obliga a citar a quien tomó la foto.
export const LICENCIA_POR_DEFECTO: LicenciaFoto = 'cc-by';

export interface OpcionLicencia {
  codigo: LicenciaFoto;
  nombre: string;
  descripcion: string;
}

export const OPCIONES_LICENCIA: OpcionLicencia[] = [
  {
    codigo: 'cc-by',
    nombre: 'CC BY 4.0',
    descripcion: 'Cualquiera puede usarla, citándote.',
  },
  {
    codigo: 'cc-by-sa',
    nombre: 'CC BY-SA 4.0',
    descripcion: 'Igual, pero lo que hagan con ella debe compartirse con la misma licencia.',
  },
  {
    codigo: 'cc-by-nc',
    nombre: 'CC BY-NC 4.0',
    descripcion: 'Citándote y sin fines comerciales.',
  },
  {
    codigo: 'cc0',
    nombre: 'Dominio público (CC0)',
    descripcion: 'Renuncias a tus derechos: se puede usar sin citarte.',
  },
  {
    codigo: 'todos-los-derechos-reservados',
    nombre: 'Todos los derechos reservados',
    descripcion: 'Solo se muestra en la app y en el portal. Nadie más puede usarla sin tu permiso.',
  },
];

// Solo estas pueden pasar a una ficha del catálogo (ADR #28): se avisa en el
// selector para que la elección sea informada.
const PARA_CATALOGO: ReadonlySet<LicenciaFoto> = new Set(['cc-by', 'cc-by-sa', 'cc0']);

export const sirveParaCatalogo = (licencia: LicenciaFoto): boolean => PARA_CATALOGO.has(licencia);
