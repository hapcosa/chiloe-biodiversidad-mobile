// El feed de comunidad es un GET con filtros opcionales: lo que no se elige no
// debe viajar en la query, porque el backend rechaza valores vacíos de enum.
import {ApiClient} from '../apiClient';
import {AvistamientosApi} from '../avistamientosApi';

const jsonResponse = (status: number, body: unknown): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  }) as Response;

const mockFetch = jest.fn();
globalThis.fetch = mockFetch as unknown as typeof fetch;

const client = new ApiClient({
  baseUrl: 'https://api.example.com',
  timeoutMs: 1000,
  getAccessToken: () => 'token',
});
const api = new AvistamientosApi(client);

const listado = {
  success: true,
  data: [],
  pagination: {limit: 20, offset: 0, total: 0},
};

const urlDeLaLlamada = (): string => String(mockFetch.mock.calls[0]?.[0] ?? '');

beforeEach(() => {
  jest.clearAllMocks();
});

describe('AvistamientosApi.list', () => {
  it('pide el listado sin query cuando no hay filtros', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, listado));

    await expect(api.list()).resolves.toEqual(listado);

    expect(urlDeLaLlamada()).toBe('https://api.example.com/api/v1/avistamientos');
    expect(mockFetch.mock.calls[0]?.[1].method).toBe('GET');
  });

  it('manda reino, grado y paginación', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, listado));

    await api.list({
      reino: 'fungi',
      grado_identificacion: 'en_discusion',
      limit: 20,
      offset: 40,
    });

    const url = urlDeLaLlamada();
    expect(url).toContain('reino=fungi');
    expect(url).toContain('grado_identificacion=en_discusion');
    expect(url).toContain('limit=20');
    expect(url).toContain('offset=40');
  });

  it('omite los filtros no elegidos', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, listado));

    await api.list({limit: 20, offset: 0});

    const url = urlDeLaLlamada();
    expect(url).not.toContain('reino=');
    expect(url).not.toContain('grado_identificacion=');
  });

  // El servidor ya acota a público + aprobado; mandarlos sería confiar en el
  // cliente para una decisión de autorización.
  it('no manda estado ni visibilidad', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, listado));

    await api.list({reino: 'plantae'});

    const url = urlDeLaLlamada();
    expect(url).not.toContain('estado=');
    expect(url).not.toContain('visibilidad=');
  });

  it('comparte con PATCH sobre el avistamiento concreto', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, {id: 12, estado: 'pendiente'}));

    await expect(
      api.compartir(12, {foto_licencia: 'cc-by-sa', permite_entrenamiento: false}),
    ).resolves.toMatchObject({id: 12});

    expect(urlDeLaLlamada()).toBe(
      'https://api.example.com/api/v1/avistamientos/12/compartir',
    );
    expect(mockFetch.mock.calls[0]?.[1].method).toBe('PATCH');
    // La licencia viaja en el cuerpo: el servidor no la acepta en el POST.
    expect(JSON.parse(mockFetch.mock.calls[0]?.[1].body)).toEqual({
      foto_licencia: 'cc-by-sa',
      permite_entrenamiento: false,
    });
  });
});

describe('AvistamientosApi licencia y encuentros propios', () => {
  it('cambia la licencia con PATCH .../licencia', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, {id: 12}));

    await api.actualizarLicencia(12, {foto_licencia: 'cc0', permite_entrenamiento: true});

    expect(urlDeLaLlamada()).toBe('https://api.example.com/api/v1/avistamientos/12/licencia');
    expect(mockFetch.mock.calls[0]?.[1].method).toBe('PATCH');
    expect(JSON.parse(mockFetch.mock.calls[0]?.[1].body)).toEqual({
      foto_licencia: 'cc0',
      permite_entrenamiento: true,
    });
  });

  // El servidor solo devuelve los privados si `creado_por` es quien pregunta, y
  // corta en 200 por página: hay que recorrerlas todas.
  it('pide los propios por creado_por y recorre las páginas', async () => {
    const pagina = (desde: number, cuantos: number) => ({
      success: true,
      data: Array.from({length: cuantos}, (_, i) => ({id: desde + i})),
      pagination: {limit: 200, offset: desde, total: 250},
    });
    mockFetch
      .mockResolvedValueOnce(jsonResponse(200, pagina(0, 200)))
      .mockResolvedValueOnce(jsonResponse(200, pagina(200, 50)));

    const mios = await api.mios(7);

    expect(mios).toHaveLength(250);
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(String(mockFetch.mock.calls[0]?.[0])).toContain('creado_por=7&limit=200&offset=0');
    expect(String(mockFetch.mock.calls[1]?.[0])).toContain('offset=200');
  });

  it('para en la primera página si viene incompleta', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, listado));

    await expect(api.mios(7)).resolves.toEqual([]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
