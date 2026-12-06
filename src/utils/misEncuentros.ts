import type {LicenciaEncuentro, RemoteAvistamiento} from '../types/avistamiento';

// Licencia de cada encuentro propio que ya está compartido, por id remoto.
// Un encuentro privado no aparece; uno compartido antes de que existiera el
// selector (ADR #35 del backend) aparece con `null`: está publicado, pero su
// autor nunca eligió licencia.
export const licenciasDeCompartidos = (
  remotos: RemoteAvistamiento[],
): Map<number, LicenciaEncuentro | null> =>
  new Map(
    remotos
      .filter(remoto => remoto.visibilidad === 'publico')
      .map(remoto => [
        remoto.id,
        remoto.foto_licencia
          ? {
              foto_licencia: remoto.foto_licencia,
              permite_entrenamiento: remoto.permite_entrenamiento ?? false,
            }
          : null,
      ]),
  );
