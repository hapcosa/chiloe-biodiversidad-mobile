import type {LicenciaFoto} from '../types/avistamiento';
import type {CreditoFoto} from '../types/domain';

// Las del catálogo (ADR #28) y las que puede elegir quien comparte un encuentro
// (ADR #35 del backend). iNaturalist usa la 4.0.
const LICENCIAS: {[codigo: string]: {nombre: string; url: string | null}} = {
  cc0: {nombre: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/'},
  'cc-by': {nombre: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/'},
  'cc-by-sa': {nombre: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/'},
  'cc-by-nc': {nombre: 'CC BY-NC 4.0', url: 'https://creativecommons.org/licenses/by-nc/4.0/'},
  'todos-los-derechos-reservados': {nombre: 'Todos los derechos reservados', url: null},
};

// Una licencia desconocida se muestra tal cual y sin enlace: mejor que
// atribuirle una que nadie verificó.
export const licenciaDe = (codigo: string): {nombre: string; url: string | null} =>
  LICENCIAS[codigo] ?? {nombre: codigo, url: null};

export const enlaceSeguro = (url: string | null | undefined): string | null =>
  url && url.startsWith('https://') ? url : null;

// La app recibe URLs resueltas y los créditos vienen indexados por key; la URL
// pública siempre termina en `/<key>`.
export const creditoDeUrl = (
  url: string,
  creditos: {[key: string]: CreditoFoto} | undefined,
): CreditoFoto | undefined =>
  Object.entries(creditos ?? {}).find(([key]) => url.endsWith(`/${key}`))?.[1];

// Crédito de la foto de un encuentro. Sin perfil público no hay nombre que
// citar (ADR #36 del backend). Sin licencia elegida (fotos compartidas antes
// del ADR #35) se trata como reservada: solo se aceptó que la app la mostrara.
export const creditoDeEncuentro = (encuentro: {
  autor_nombre?: string | null;
  foto_licencia?: LicenciaFoto | null;
}): CreditoFoto => ({
  autor: encuentro.autor_nombre?.trim() || 'Persona de la comunidad',
  licencia: encuentro.foto_licencia ?? 'todos-los-derechos-reservados',
});
