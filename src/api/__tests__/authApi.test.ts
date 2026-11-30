// El borrado de cuenta (ADR #31 del backend) tiene una regla que el cliente
// debe respetar: si el servidor no pudo borrar, la llamada falla y la app no
// toca nada local.
import {ApiClient} from '../apiClient';
import {AuthApi} from '../authApi';

const jsonResponse = (status: number, body: unknown): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  }) as Response;

const mockFetch = jest.fn();
globalThis.fetch = mockFetch as unknown as typeof fetch;

const api = new AuthApi(
  new ApiClient({
    baseUrl: 'https://api.example.com',
    timeoutMs: 1000,
    getAccessToken: () => 'token',
  }),
);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('AuthApi.deleteAccount', () => {
  it('manda DELETE a /api/v1/auth/me', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, {status: 'success'}));

    await api.deleteAccount();

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/api/v1/auth/me');
    expect(init.method).toBe('DELETE');
  });

  it('falla si el backend no logró borrar los datos', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(503, {code: 503}));

    await expect(api.deleteAccount()).rejects.toThrow();
  });
});
