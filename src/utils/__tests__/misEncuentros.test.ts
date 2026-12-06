import type {RemoteAvistamiento} from '../../types/avistamiento';
import {licenciasDeCompartidos} from '../misEncuentros';

const remoto = (cambios: Partial<RemoteAvistamiento>): RemoteAvistamiento => ({
  id: 1,
  reino: 'plantae',
  foto_key: 'avistamientos/1.jpg',
  geo_lat: -42.5,
  geo_lng: -73.8,
  estado: 'pendiente',
  visibilidad: 'privado',
  grado_identificacion: 'sin_identificar',
  identificaciones_count: 0,
  ...cambios,
});

describe('licenciasDeCompartidos', () => {
  it('deja fuera los privados: no tienen licencia que cambiar', () => {
    expect(licenciasDeCompartidos([remoto({id: 1})]).has(1)).toBe(false);
  });

  it('devuelve la licencia y el permiso de los compartidos', () => {
    const licencias = licenciasDeCompartidos([
      remoto({
        id: 2,
        visibilidad: 'publico',
        foto_licencia: 'cc-by-sa',
        permite_entrenamiento: true,
      }),
    ]);
    expect(licencias.get(2)).toEqual({
      foto_licencia: 'cc-by-sa',
      permite_entrenamiento: true,
    });
  });

  // Compartido sin elegir licencia: está publicado, así que lo que toca es
  // ofrecer elegirla, no volver a compartir.
  it('marca con null los compartidos sin licencia', () => {
    const licencias = licenciasDeCompartidos([remoto({id: 3, visibilidad: 'publico'})]);
    expect(licencias.has(3)).toBe(true);
    expect(licencias.get(3)).toBeNull();
  });
});
