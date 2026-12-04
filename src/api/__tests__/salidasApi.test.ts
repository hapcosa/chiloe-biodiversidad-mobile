import {ApiClient} from '../apiClient';
import {SalidasApi} from '../salidasApi';

const jsonResponse = (status: number, body: unknown): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  }) as Response;

const mockFetch = jest.fn();
globalThis.fetch = mockFetch as unknown as typeof fetch;

const api = new SalidasApi(
  new ApiClient({
    baseUrl: 'https://api.example.com',
    timeoutMs: 1000,
    getAccessToken: () => 'token',
  }),
);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('SalidasApi', () => {
  it('pide el clima sin token y completa las listas que falten', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse(200, {
        ubicacion: {lat: -42.5, lng: -73.75},
        ahora: {
          temp_c: 12,
          viento_kmh: 10,
          estado: 'nublado',
          simbolo: 'cloudy',
        },
        dias: [
          {
            fecha: '2026-12-04',
            veredicto: {nivel: 'verde', texto: 'Buen día para salir'},
          },
        ],
      }),
    );

    const clima = await api.clima(-42.48, -73.76);

    const [url, opciones] = mockFetch.mock.calls[0];
    expect(url).toBe('https://api.example.com/api/v1/clima?lat=-42.48&lng=-73.76');
    expect(opciones.headers.Authorization).toBeUndefined();
    expect(clima.reglas).toEqual([]);
    expect(clima.dias[0]?.bloques).toEqual([]);
    expect(clima.dias[0]?.veredicto.motivos).toEqual([]);
  });

  it('pide las mareas sin token', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, {puerto: {id: 'castro'}}));

    const mareas = await api.mareas(-42.48, -73.76);

    const [url, opciones] = mockFetch.mock.calls[0];
    expect(url).toBe('https://api.example.com/api/v1/mareas?lat=-42.48&lng=-73.76');
    expect(opciones.headers.Authorization).toBeUndefined();
    expect(mareas.eventos).toEqual([]);
  });
});
