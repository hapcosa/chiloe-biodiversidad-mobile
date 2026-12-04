// El clima guardado es lo que se ve en terreno sin señal. Lo que puede
// romperlo es lo guardado por otra versión de la app, no el caso feliz.
import {querySql} from '../connection';
import {getCachedSalidas, saveCachedSalidas, type SalidasGuardadas} from '../salidasCache';

jest.mock('../connection', () => ({
  initializeDatabase: jest.fn().mockResolvedValue(undefined),
  executeSql: jest.fn().mockResolvedValue(undefined),
  querySql: jest.fn().mockResolvedValue([]),
}));

const mockQuerySql = querySql as jest.MockedFunction<typeof querySql>;

const guardadas: SalidasGuardadas = {
  origen: 'gps',
  clima: {
    ubicacion: {lat: -42.5, lng: -73.75},
    actualizado: '2026-12-04T12:00:00Z',
    desactualizado: false,
    ahora: {temp_c: 12, viento_kmh: 10, estado: 'nublado', simbolo: 'cloudy'},
    dias: [],
    reglas: [],
    fuente: {
      nombre: 'MET Norway',
      licencia: 'CC BY 4.0',
      url: 'https://api.met.no/',
    },
  },
  mareas: null,
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('salidasCache', () => {
  it('devuelve null si nunca se guardó nada', async () => {
    await expect(getCachedSalidas()).resolves.toBeNull();
  });

  it('descarta lo que no es JSON o no tiene la forma esperada', async () => {
    mockQuerySql.mockResolvedValueOnce([{value: 'no soy json'}]);
    await expect(getCachedSalidas()).resolves.toBeNull();
    mockQuerySql.mockResolvedValueOnce([{value: '{"clima":{"dias":[]}}'}]);
    await expect(getCachedSalidas()).resolves.toBeNull();
  });

  it('recupera lo que guardó', async () => {
    await saveCachedSalidas(guardadas);
    mockQuerySql.mockResolvedValueOnce([{value: JSON.stringify(guardadas)}]);
    await expect(getCachedSalidas()).resolves.toEqual(guardadas);
  });

  it('ignora unas mareas mal formadas sin perder el clima', async () => {
    mockQuerySql.mockResolvedValueOnce([
      {
        value: JSON.stringify({
          ...guardadas,
          mareas: {puerto: {}},
          origen: 'otro',
        }),
      },
    ]);
    await expect(getCachedSalidas()).resolves.toEqual({
      ...guardadas,
      mareas: null,
      origen: 'castro',
    });
  });
});
