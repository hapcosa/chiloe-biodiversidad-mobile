// En terreno lo normal es no tener señal: el widget tiene que mostrar el
// último clima guardado con su antigüedad, y no desaparecer.
import React from 'react';
import {act, create, type ReactTestRenderer} from 'react-test-renderer';
import {Text} from 'react-native';
import {salidasApi} from '../../api';
import {ApiError} from '../../api/errors';
import {getCachedSalidas, saveCachedSalidas} from '../../db/salidasCache';
import {getApproximateLocation, hasLocationPermission} from '../../native/location';
import type {Clima, Mareas} from '../../types/salidas';
import {ClimaWidget} from '../ClimaWidget';

jest.mock('react-native-svg', () => {
  const {View} = jest.requireActual('react-native');
  return {Svg: View, Path: View, Circle: View};
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, bottom: 0, left: 0, right: 0}),
}));
jest.mock('../../api', () => ({
  salidasApi: {clima: jest.fn(), mareas: jest.fn()},
}));
jest.mock('../../db/salidasCache', () => ({
  getCachedSalidas: jest.fn(),
  saveCachedSalidas: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../native/location', () => ({
  hasLocationPermission: jest.fn(),
  getApproximateLocation: jest.fn(),
  requestLocationPermission: jest.fn(),
}));

const clima = (actualizado: string): Clima => ({
  ubicacion: {lat: -42.5, lng: -73.75},
  actualizado,
  desactualizado: false,
  ahora: {temp_c: 14.4, viento_kmh: 12, estado: 'parcial', simbolo: 'partlycloudy'},
  dias: [
    {
      fecha: '2026-12-04',
      veredicto: {nivel: 'amarillo', texto: 'Lleva capa', motivos: ['2,4 mm de lluvia']},
      bloques: [
        {
          franja: 'tarde',
          desde: '2026-12-04T15:00:00Z',
          hasta: '2026-12-04T21:00:00Z',
          temp_min_c: 11,
          temp_max_c: 15,
          lluvia_mm: 2.4,
          prob_lluvia: null,
          viento_kmh: 20,
          rafagas_kmh: null,
          estado: 'chubascos',
          simbolo: 'rainshowers',
        },
      ],
    },
  ],
  reglas: [{nivel: 'rojo', condicion: 'Tormenta eléctrica'}],
  fuente: {nombre: 'MET Norway', licencia: 'CC BY 4.0', url: 'https://api.met.no/'},
});

const mareas: Mareas = {
  puerto: {id: 'castro', nombre: 'Castro', lat: -42.48, lng: -73.77},
  distancia_km: 1.5,
  eventos: [
    {instante: '2026-12-04T12:00:00Z', tipo: 'bajamar', altura_m: 0.6},
    {instante: '2026-12-04T18:10:00Z', tipo: 'pleamar', altura_m: 6.1},
  ],
  vigente_hasta: '2027-12-31T00:00:00Z',
  fuente: {nombre: 'SHOA', descripcion: 'Pub. SHOA 3009', url: 'https://www.shoa.cl/'},
  aviso: 'Predicción astronómica.',
};

const mockClima = salidasApi.clima as jest.Mock;
const mockMareas = salidasApi.mareas as jest.Mock;
const mockCache = getCachedSalidas as jest.Mock;
const mockPermiso = hasLocationPermission as jest.Mock;

const textos = (arbol: ReactTestRenderer): string =>
  arbol.root
    .findAllByType(Text)
    .map(nodo => {
      const hijos = nodo.props.children;
      return Array.isArray(hijos) ? hijos.join('') : String(hijos ?? '');
    })
    .join(' | ');

let montados: ReactTestRenderer[] = [];

const montar = async (): Promise<ReactTestRenderer> => {
  let arbol!: ReactTestRenderer;
  await act(async () => {
    arbol = create(<ClimaWidget sobreOscuro />);
  });
  montados.push(arbol);
  return arbol;
};

const abrir = async (arbol: ReactTestRenderer): Promise<void> => {
  const chip = arbol.root.findAll(
    n => n.props.accessibilityHint === 'Abre el pronóstico para salir al terreno',
  )[0];
  await act(async () => {
    chip?.props.onPress();
  });
};

afterEach(() => {
  // La hoja abierta deja un reloj por minuto corriendo.
  montados.forEach(arbol => act(() => arbol.unmount()));
  montados = [];
});

beforeEach(() => {
  jest.clearAllMocks();
  mockPermiso.mockResolvedValue(false);
});

describe('ClimaWidget', () => {
  it('sin red muestra lo guardado y avisa que no hay conexión', async () => {
    mockCache.mockResolvedValue({clima: clima('2026-12-04T10:00:00Z'), mareas, origen: 'castro'});
    mockClima.mockRejectedValue(new TypeError('Network request failed'));

    const arbol = await montar();
    expect(textos(arbol)).toContain('14°');

    await abrir(arbol);
    const todo = textos(arbol);
    expect(todo).toContain('Sin conexión.');
    expect(todo).toContain('Lleva capa');
    expect(todo).toContain('Puerto de Castro');
    expect(saveCachedSalidas).not.toHaveBeenCalled();
  });

  it('con red consulta Castro sin pedir permiso y guarda el resultado', async () => {
    mockCache.mockResolvedValue(null);
    mockClima.mockResolvedValue(clima(new Date().toISOString()));
    mockMareas.mockResolvedValue(mareas);

    const arbol = await montar();

    expect(getApproximateLocation).not.toHaveBeenCalled();
    expect(mockClima).toHaveBeenCalledWith(-42.48, -73.76);
    expect(saveCachedSalidas).toHaveBeenCalledWith(
      expect.objectContaining({origen: 'castro', mareas}),
    );
    await abrir(arbol);
    const todo = textos(arbol);
    expect(todo).not.toContain('Sin conexión');
    expect(todo).toContain('Usar mi ubicación');
    expect(todo).toContain('MET Norway');
  });

  it('con GPS fuera de Chiloé vuelve a Castro y lo explica', async () => {
    mockCache.mockResolvedValue(null);
    mockPermiso.mockResolvedValue(true);
    (getApproximateLocation as jest.Mock).mockResolvedValue({
      lat: -33.4489,
      lng: -70.6693,
      accuracyMeters: 30,
    });
    mockClima
      .mockRejectedValueOnce(new ApiError('coordinates outside the covered area', 422, null))
      .mockResolvedValue(clima(new Date().toISOString()));
    mockMareas.mockRejectedValue(new ApiError('no tide port', 404, null));

    const arbol = await montar();

    expect(mockClima).toHaveBeenNthCalledWith(1, -33.45, -70.67);
    expect(mockClima).toHaveBeenNthCalledWith(2, -42.48, -73.76);
    await abrir(arbol);
    expect(textos(arbol)).toContain('fuera de Chiloé');
    expect(textos(arbol)).not.toContain('Puerto de');
  });

  it('sin red ni nada guardado no muestra nada', async () => {
    mockCache.mockResolvedValue(null);
    mockClima.mockRejectedValue(new TypeError('Network request failed'));

    const arbol = await montar();
    expect(arbol.toJSON()).toBeNull();
  });
});
