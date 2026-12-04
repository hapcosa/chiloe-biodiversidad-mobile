import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {salidasApi} from '../api';
import {ApiError} from '../api/errors';
import {getCachedSalidas, saveCachedSalidas} from '../db/salidasCache';
import {
  getApproximateLocation,
  hasLocationPermission,
  requestLocationPermission,
} from '../native/location';
import {colors, spacing} from '../styles/theme';
import type {
  BloqueClima,
  Clima,
  DiaClima,
  EventoMarea,
  Mareas,
  NivelVeredicto,
} from '../types/salidas';
import {
  CASTRO,
  FRANJAS,
  NIVELES,
  TIPOS_MAREA,
  altura,
  distancia,
  esViejo,
  estadoMarea,
  etiquetaDeEstado,
  fechaLocal,
  haceCuanto,
  hora,
  iconoDeEstado,
  lluvia,
  mareasDelDia,
  nombreDelDia,
  rangoHoras,
  redondearCoordenada,
  temperatura,
  viento,
} from '../utils/clima';
import {esDeNoche, solDelDia} from '../utils/sol';
import {
  AmanecerIcono,
  AtardecerIcono,
  BajaIcono,
  CerrarIcono,
  GotaIcono,
  IconoClima,
  OlaIcono,
  SubeIcono,
  UbicacionIcono,
  VientoIcono,
} from './icons/ClimaIcons';

type Origen = 'gps' | 'castro';

interface Punto {
  lat: number;
  lng: number;
  origen: Origen;
}

const PUNTO_CASTRO: Punto = {...CASTRO, origen: 'castro'};

const MOTIVO_UBICACION =
  'Para mostrarte el clima y las mareas de donde estás. La ubicación va redondeada a ~1 km y solo a nuestro servidor.';

// Antes de esto no vale la pena volver a preguntar al abrir la hoja: el
// servidor no refresca el pronóstico más seguido.
const REFRESCO_MS = 30 * 60_000;

const COLOR_NIVEL: Record<NivelVeredicto, string> = {
  verde: colors.success,
  amarillo: '#C99A2E',
  rojo: colors.danger,
};

const abrir = (url: string): void => {
  if (/^https:\/\//.test(url)) {
    void Linking.openURL(url);
  }
};

const ubicacionActual = async (): Promise<Punto> => {
  const posicion = await getApproximateLocation();
  return {
    lat: redondearCoordenada(posicion.lat),
    lng: redondearCoordenada(posicion.lng),
    origen: 'gps',
  };
};

interface ClimaWidgetProps {
  // El chip va sobre el hero oscuro de la portada.
  sobreOscuro?: boolean;
}

export const ClimaWidget = ({sobreOscuro = false}: ClimaWidgetProps): React.JSX.Element | null => {
  const [clima, setClima] = useState<Clima | null>(null);
  const [mareas, setMareas] = useState<Mareas | null>(null);
  const [origen, setOrigen] = useState<Origen>('castro');
  // Lo que se ve viene de SQLite porque no hubo red en la última consulta.
  const [sinRed, setSinRed] = useState(false);
  const [nota, setNota] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [abierta, setAbierta] = useState(false);
  const [ahora, setAhora] = useState(() => new Date());
  const consultadoEn = useRef(0);
  const puntoActual = useRef<Punto>(PUNTO_CASTRO);
  const insets = useSafeAreaInsets();

  const consultar = useCallback(async (punto: Punto): Promise<void> => {
    setCargando(true);
    try {
      let usado = punto;
      let climaNuevo: Clima;
      try {
        climaNuevo = await salidasApi.clima(punto.lat, punto.lng);
      } catch (error) {
        // El servidor respondió pero no para ese punto (fuera de Chiloé, sin
        // datos de esa celda): se vuelve a Castro. Sin red no hay a qué volver.
        if (!(error instanceof ApiError) || punto.origen !== 'gps') {
          throw error;
        }
        setNota(
          error.status === 422
            ? 'Tu ubicación está fuera de Chiloé. Mostramos el clima de Castro.'
            : 'No pudimos consultar el clima de tu zona. Mostramos el de Castro.',
        );
        usado = PUNTO_CASTRO;
        climaNuevo = await salidasApi.clima(CASTRO.lat, CASTRO.lng);
      }
      // Las mareas son un extra: sin tabla cargada o lejos de un puerto, la
      // hoja se muestra igual, sin ellas.
      const mareasNuevas = await salidasApi.mareas(usado.lat, usado.lng).catch(() => null);

      puntoActual.current = usado;
      consultadoEn.current = Date.now();
      setClima(climaNuevo);
      setMareas(mareasNuevas);
      setOrigen(usado.origen);
      setSinRed(false);
      setAhora(new Date());
      await saveCachedSalidas({
        clima: climaNuevo,
        mareas: mareasNuevas,
        origen: usado.origen,
      });
    } catch {
      setSinRed(true);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    let vigente = true;
    void (async () => {
      // Primero lo guardado, para que en terreno sin señal el chip aparezca
      // igual; después se intenta refrescar.
      const guardadas = await getCachedSalidas().catch(() => null);
      if (vigente && guardadas) {
        setClima(guardadas.clima);
        setMareas(guardadas.mareas);
        setOrigen(guardadas.origen);
      }
      // El GPS solo se usa sin preguntar si la persona ya dio el permiso: el
      // diálogo aparece únicamente al tocar "Usar mi ubicación".
      let punto = PUNTO_CASTRO;
      if (await hasLocationPermission().catch(() => false)) {
        punto = await ubicacionActual().catch(() => PUNTO_CASTRO);
      }
      if (vigente) {
        await consultar(punto);
      }
    })();
    return () => {
      vigente = false;
    };
  }, [consultar]);

  const abrirHoja = useCallback(() => {
    setAbierta(true);
    setAhora(new Date());
    if (Date.now() - consultadoEn.current > REFRESCO_MS) {
      void consultar(puntoActual.current);
    }
  }, [consultar]);

  useEffect(() => {
    if (!abierta) {
      return;
    }
    const reloj = setInterval(() => setAhora(new Date()), 60_000);
    return () => clearInterval(reloj);
  }, [abierta]);

  const usarGps = useCallback(async () => {
    const concedido = await requestLocationPermission(MOTIVO_UBICACION).catch(() => false);
    if (!concedido) {
      setNota('Sin permiso de ubicación. Mostramos el clima de Castro.');
      return;
    }
    try {
      setCargando(true);
      const punto = await ubicacionActual();
      setNota(null);
      await consultar(punto);
    } catch {
      setCargando(false);
      setNota('No pudimos obtener tu ubicación. Mostramos el clima de Castro.');
    }
  }, [consultar]);

  const deNoche = useMemo(() => {
    if (!clima) {
      return false;
    }
    const instante = clima.ahora.instante ? new Date(clima.ahora.instante) : ahora;
    return esDeNoche(
      instante,
      solDelDia(fechaLocal(instante), clima.ubicacion.lat, clima.ubicacion.lng),
    );
  }, [clima, ahora]);

  // Nunca hubo datos (primera vez y sin red): un chip vacío no ayuda a nadie.
  if (!clima) {
    return null;
  }

  const enGps = origen === 'gps';
  const estado = etiquetaDeEstado(clima.ahora.estado);
  const viejo = esViejo(clima.actualizado, ahora);
  const colorChip = sobreOscuro ? colors.surface : colors.primaryDark;

  return (
    <>
      <Pressable
        accessibilityHint="Abre el pronóstico para salir al terreno"
        accessibilityLabel={`Clima en ${enGps ? 'tu zona' : 'Castro'}: ${temperatura(clima.ahora.temp_c)}, ${estado}`}
        accessibilityRole="button"
        onPress={abrirHoja}
        style={[
          styles.chip,
          sobreOscuro ? styles.chipOscuro : styles.chipClaro,
          viejo && styles.chipViejo,
        ]}>
        <IconoClima
          color={sobreOscuro ? colors.secondary : colors.primary}
          size={18}
          tipo={iconoDeEstado(clima.ahora.estado, deNoche)}
        />
        <Text style={[styles.chipTexto, {color: colorChip}]}>
          {temperatura(clima.ahora.temp_c)}
        </Text>
      </Pressable>

      <Modal
        animationType="slide"
        onRequestClose={() => setAbierta(false)}
        transparent
        visible={abierta}>
        <View style={styles.fondo}>
          <Pressable
            accessibilityLabel="Cerrar el pronóstico"
            onPress={() => setAbierta(false)}
            style={StyleSheet.absoluteFill}
          />
          <View style={[styles.hoja, {paddingBottom: insets.bottom + spacing.lg}]}>
            <View style={styles.cabecera}>
              <View style={styles.cabeceraTexto}>
                <Text style={styles.lugar}>{enGps ? 'CERCA DE TI' : 'CASTRO'}</Text>
                <Text accessibilityRole="header" style={styles.titulo}>
                  ¿Salimos al terreno?
                </Text>
              </View>
              {cargando ? <ActivityIndicator color={colors.primary} /> : null}
              <Pressable
                accessibilityLabel="Cerrar el pronóstico"
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setAbierta(false)}
                style={styles.cerrar}>
                <CerrarIcono color={colors.text} size={20} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.contenido}
              showsVerticalScrollIndicator={false}>
              {sinRed || clima.desactualizado ? (
                <View accessibilityLiveRegion="polite" style={styles.aviso}>
                  <Text style={styles.avisoTexto}>
                    {sinRed ? 'Sin conexión. ' : 'No pudimos actualizar el pronóstico. '}
                    Estos datos son de {haceCuanto(clima.actualizado, ahora)}
                    {viejo ? ' y pueden haber cambiado.' : '.'}
                  </Text>
                </View>
              ) : null}

              <View style={styles.ahora}>
                <IconoClima
                  color={colors.secondary}
                  size={48}
                  tipo={iconoDeEstado(clima.ahora.estado, deNoche)}
                />
                <View>
                  <Text style={styles.ahoraTemp}>{temperatura(clima.ahora.temp_c)}</Text>
                  <View style={styles.fila}>
                    <Text style={styles.ahoraDetalle}>{estado} · </Text>
                    <VientoIcono color="#DCE8E1" size={14} />
                    <Text style={styles.ahoraDetalle}> {viento(clima.ahora.viento_kmh)}</Text>
                  </View>
                </View>
              </View>

              {!enGps ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={cargando}
                  onPress={() => void usarGps()}
                  style={styles.botonGps}>
                  <UbicacionIcono color={colors.primary} size={16} />
                  <Text style={styles.botonGpsTexto}>Usar mi ubicación</Text>
                </Pressable>
              ) : null}
              {nota ? <Text style={styles.nota}>{nota}</Text> : null}

              {mareas ? <MareaAhora ahora={ahora} mareas={mareas} /> : null}

              {clima.dias.map(dia => (
                <DiaDeClima
                  ahora={ahora}
                  clima={clima}
                  dia={dia}
                  key={dia.fecha}
                  mareas={mareas ? mareasDelDia(mareas.eventos, dia.fecha) : []}
                />
              ))}

              <Reglas clima={clima} />

              <View style={styles.pie}>
                <Text style={styles.pieTexto}>
                  Actualizado {haceCuanto(clima.actualizado, ahora)}
                </Text>
                <Text style={styles.pieTexto}>
                  Pronóstico de{' '}
                  <Text onPress={() => abrir(clima.fuente.url)} style={styles.enlace}>
                    {clima.fuente.nombre}
                  </Text>{' '}
                  ({clima.fuente.licencia})
                </Text>
                {mareas ? (
                  <Text style={styles.pieTexto}>
                    Mareas del{' '}
                    <Text onPress={() => abrir(mareas.fuente.url)} style={styles.enlace}>
                      {mareas.fuente.nombre}
                    </Text>
                    . {mareas.aviso}
                  </Text>
                ) : null}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};

const MareaAhora = ({mareas, ahora}: {mareas: Mareas; ahora: Date}): React.JSX.Element | null => {
  const {tendencia, proxima} = estadoMarea(mareas.eventos, ahora);
  if (!tendencia && !proxima) {
    return null;
  }
  const lejos = distancia(mareas.distancia_km);
  return (
    <View accessible style={styles.marea}>
      <OlaIcono color={colors.primary} size={32} />
      <View style={styles.mareaTexto}>
        <Text style={styles.mareaTitulo}>{tendencia ? `Marea ${tendencia}` : 'Marea'}</Text>
        {proxima ? (
          <Text style={styles.mareaDetalle}>
            {TIPOS_MAREA[proxima.tipo] ?? proxima.tipo} a las {hora(proxima.instante)} (
            {altura(proxima.altura_m)})
          </Text>
        ) : null}
        <Text style={styles.mareaPuerto}>
          Puerto de {mareas.puerto.nombre}
          {lejos ? `, ${lejos}` : ''}
        </Text>
      </View>
    </View>
  );
};

const DiaDeClima = ({
  dia,
  clima,
  ahora,
  mareas,
}: {
  dia: DiaClima;
  clima: Clima;
  ahora: Date;
  mareas: EventoMarea[];
}): React.JSX.Element => {
  const sol = solDelDia(dia.fecha, clima.ubicacion.lat, clima.ubicacion.lng);
  const {nivel, texto, motivos} = dia.veredicto;
  const color = COLOR_NIVEL[nivel] ?? colors.muted;

  return (
    <View style={styles.dia}>
      <View style={styles.diaCabecera}>
        <Text style={styles.diaNombre}>{nombreDelDia(dia.fecha, ahora)}</Text>
        {sol.amanecer && sol.atardecer ? (
          <View style={styles.fila}>
            <AmanecerIcono color={colors.secondary} size={16} />
            <Text accessibilityLabel={`Amanecer ${hora(sol.amanecer)}`} style={styles.solHora}>
              {' '}
              {hora(sol.amanecer)}
            </Text>
            <AtardecerIcono color={colors.secondary} size={16} />
            <Text accessibilityLabel={`Atardecer ${hora(sol.atardecer)}`} style={styles.solHora}>
              {' '}
              {hora(sol.atardecer)}
            </Text>
          </View>
        ) : null}
      </View>

      <View
        accessibilityLabel={`${NIVELES[nivel] ?? nivel}: ${texto}${motivos.length ? `. ${motivos.join(', ')}` : ''}`}
        accessible
        style={[styles.veredicto, {backgroundColor: `${color}1F`}]}>
        <View style={[styles.punto, {backgroundColor: color}]} />
        <View style={styles.veredictoTexto}>
          <Text style={styles.veredictoTitulo}>{texto}</Text>
          {motivos.length > 0 ? (
            <Text style={styles.veredictoMotivos}>{motivos.join(' · ')}</Text>
          ) : null}
        </View>
      </View>

      <View style={styles.bloques}>
        {dia.bloques.map(bloque => (
          <Bloque bloque={bloque} key={bloque.franja} />
        ))}
      </View>

      {mareas.length > 0 ? (
        <View style={styles.mareasDia}>
          <Text style={styles.mareasDiaTitulo}>MAREAS</Text>
          <View style={styles.mareasDiaLista}>
            {mareas.map(evento => (
              <View
                accessibilityLabel={`${TIPOS_MAREA[evento.tipo] ?? evento.tipo} ${hora(evento.instante)}, ${altura(evento.altura_m)}`}
                accessible
                key={evento.instante}
                style={styles.fila}>
                {evento.tipo === 'pleamar' ? (
                  <SubeIcono color={colors.primary} size={14} />
                ) : (
                  <BajaIcono color={colors.primary} size={14} />
                )}
                <Text style={styles.mareaEvento}>
                  {' '}
                  {TIPOS_MAREA[evento.tipo] ?? evento.tipo}{' '}
                  <Text style={styles.mareaHora}>{hora(evento.instante)}</Text>{' '}
                  <Text style={styles.mareaAltura}>{altura(evento.altura_m)}</Text>
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
};

const Bloque = ({bloque}: {bloque: BloqueClima}): React.JSX.Element => {
  const temp =
    Math.round(bloque.temp_min_c) === Math.round(bloque.temp_max_c)
      ? temperatura(bloque.temp_max_c)
      : `${temperatura(bloque.temp_min_c)} / ${temperatura(bloque.temp_max_c)}`;
  return (
    <View
      accessibilityLabel={`${FRANJAS[bloque.franja] ?? bloque.franja}: ${etiquetaDeEstado(bloque.estado)}, ${temp}, ${lluvia(bloque.lluvia_mm)}, viento ${viento(bloque.viento_kmh)}`}
      accessible
      style={styles.bloque}>
      <Text style={styles.bloqueFranja}>{FRANJAS[bloque.franja] ?? bloque.franja}</Text>
      <Text style={styles.bloqueHoras}>{rangoHoras(bloque.desde, bloque.hasta)}</Text>
      <IconoClima
        color={colors.primaryDark}
        size={28}
        tipo={iconoDeEstado(bloque.estado, bloque.franja === 'noche')}
      />
      <Text style={styles.bloqueTemp}>{temp}</Text>
      <View style={styles.fila}>
        <GotaIcono color={colors.muted} size={12} />
        <Text style={styles.bloqueDato}>
          {' '}
          {lluvia(bloque.lluvia_mm)}
          {bloque.prob_lluvia !== null ? ` (${bloque.prob_lluvia} %)` : ''}
        </Text>
      </View>
      <View style={styles.fila}>
        <VientoIcono color={colors.muted} size={12} />
        <Text style={styles.bloqueDato}>
          {' '}
          {viento(bloque.viento_kmh)}
          {bloque.rafagas_kmh !== null ? `, ráf. ${viento(bloque.rafagas_kmh)}` : ''}
        </Text>
      </View>
    </View>
  );
};

const Reglas = ({clima}: {clima: Clima}): React.JSX.Element => {
  const [abiertas, setAbiertas] = useState(false);
  const bloques = clima.dias.flatMap(dia => dia.bloques);
  const sinRafagas =
    bloques.length > 0 && bloques.every(b => b.rafagas_kmh === null && b.prob_lluvia === null);
  const ordenadas = [...clima.reglas].sort(
    (a, b) => Number(b.nivel === 'rojo') - Number(a.nivel === 'rojo'),
  );

  return (
    <View style={styles.reglas}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{expanded: abiertas}}
        onPress={() => setAbiertas(valor => !valor)}>
        <Text style={styles.reglasTitulo}>
          {abiertas ? '▾' : '▸'} ¿Cómo decidimos el veredicto?
        </Text>
      </Pressable>
      {abiertas ? (
        <>
          <Text style={styles.reglasTexto}>
            Miramos la mañana y la tarde (la noche solo cuando es lo único que queda del día). Basta
            una condición para cambiar de color.
          </Text>
          {[...ordenadas, {nivel: 'verde' as const, condicion: 'Ninguna de las anteriores'}].map(
            regla => (
              <View
                accessibilityLabel={`${NIVELES[regla.nivel] ?? regla.nivel}: ${regla.condicion}`}
                accessible
                key={`${regla.nivel}-${regla.condicion}`}
                style={styles.regla}>
                <View
                  style={[
                    styles.punto,
                    {backgroundColor: COLOR_NIVEL[regla.nivel] ?? colors.muted},
                  ]}
                />
                <Text style={styles.reglasTexto}>{regla.condicion}</Text>
              </View>
            ),
          )}
          {sinRafagas ? (
            <Text style={styles.nota}>
              Para Chiloé el proveedor no publica ráfagas ni probabilidad de lluvia; esas reglas se
              aplican solo cuando hay dato.
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  chip: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: spacing.md,
  },
  chipOscuro: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderColor: 'rgba(255,255,255,0.25)',
  },
  chipClaro: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  chipViejo: {
    opacity: 0.7,
  },
  chipTexto: {
    fontSize: 15,
    fontWeight: '800',
  },
  fondo: {
    backgroundColor: 'rgba(8,25,19,0.45)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  hoja: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  cabeceraTexto: {
    flex: 1,
  },
  lugar: {
    color: colors.secondary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  titulo: {
    color: colors.primaryDark,
    fontSize: 22,
    fontWeight: '800',
  },
  cerrar: {
    alignItems: 'center',
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  contenido: {
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  aviso: {
    backgroundColor: '#F6E7C8',
    borderRadius: 12,
    padding: spacing.md,
  },
  avisoTexto: {
    color: '#6B4A12',
    fontSize: 13,
    lineHeight: 18,
  },
  ahora: {
    alignItems: 'center',
    backgroundColor: colors.primaryDark,
    borderRadius: 20,
    flexDirection: 'row',
    gap: spacing.lg,
    padding: spacing.lg,
  },
  ahoraTemp: {
    color: colors.surface,
    fontSize: 36,
    fontWeight: '800',
  },
  ahoraDetalle: {
    color: '#DCE8E1',
    fontSize: 14,
  },
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  botonGps: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: 40,
    paddingHorizontal: spacing.lg,
  },
  botonGpsTexto: {
    color: colors.primary,
    fontWeight: '700',
  },
  nota: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
  },
  marea: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
  },
  mareaTexto: {
    flex: 1,
  },
  mareaTitulo: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  mareaDetalle: {
    color: colors.text,
    fontSize: 14,
  },
  mareaPuerto: {
    color: colors.muted,
    fontSize: 12,
  },
  dia: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
  diaCabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  diaNombre: {
    color: colors.primaryDark,
    fontSize: 18,
    fontWeight: '800',
  },
  solHora: {
    color: colors.muted,
    fontSize: 13,
    marginRight: spacing.sm,
  },
  veredicto: {
    alignItems: 'flex-start',
    borderRadius: 12,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
  },
  veredictoTexto: {
    flex: 1,
  },
  veredictoTitulo: {
    color: colors.text,
    fontWeight: '800',
  },
  veredictoMotivos: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 2,
  },
  punto: {
    borderRadius: 999,
    height: 10,
    marginTop: 5,
    width: 10,
  },
  bloques: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  bloque: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    gap: 2,
    paddingVertical: spacing.sm,
  },
  bloqueFranja: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
  },
  bloqueHoras: {
    color: colors.muted,
    fontSize: 11,
    marginBottom: 2,
  },
  bloqueTemp: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginVertical: 2,
  },
  bloqueDato: {
    color: colors.muted,
    fontSize: 11,
  },
  mareasDia: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 4,
    paddingTop: spacing.sm,
  },
  mareasDiaTitulo: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  mareasDiaLista: {
    columnGap: spacing.lg,
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 4,
  },
  mareaEvento: {
    color: colors.text,
    fontSize: 13,
  },
  mareaHora: {
    fontWeight: '800',
  },
  mareaAltura: {
    color: colors.muted,
  },
  reglas: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
  reglasTitulo: {
    color: colors.primary,
    fontWeight: '800',
    paddingVertical: spacing.xs,
  },
  reglasTexto: {
    color: colors.text,
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  regla: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  pie: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 4,
    paddingTop: spacing.md,
  },
  pieTexto: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  enlace: {
    color: colors.primary,
    textDecorationLine: 'underline',
  },
});
