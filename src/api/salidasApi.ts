import type {Clima, Mareas} from '../types/salidas';
import type {ApiClient} from './apiClient';
import {buildQueryString} from './apiClient';

// Clima y mareas son públicos: van sin token para que un token vencido no
// convierta una consulta del tiempo en un cierre de sesión.
export class SalidasApi {
  constructor(private readonly client: ApiClient) {}

  async clima(lat: number, lng: number): Promise<Clima> {
    const clima = await this.client.get<Clima>(`/api/v1/clima${buildQueryString({lat, lng})}`, {
      authenticated: false,
    });
    return {
      ...clima,
      dias: (clima.dias ?? []).map(dia => ({
        ...dia,
        veredicto: {...dia.veredicto, motivos: dia.veredicto?.motivos ?? []},
        bloques: dia.bloques ?? [],
      })),
      reglas: clima.reglas ?? [],
    };
  }

  async mareas(lat: number, lng: number): Promise<Mareas> {
    const mareas = await this.client.get<Mareas>(`/api/v1/mareas${buildQueryString({lat, lng})}`, {
      authenticated: false,
    });
    return {...mareas, eventos: mareas.eventos ?? []};
  }
}
