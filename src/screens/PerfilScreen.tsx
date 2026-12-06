import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {avistamientosApi, insigniasApi} from '../api';
import {useAuth} from '../auth/AuthContext';
import {initializeDatabase} from '../db/connection';
import {getCachedSpecies, getLibraryStats} from '../db/speciesCache';
import {countEncuentros, listLocalAvistamientos} from '../db/mutationQueue';
import {listSavedSpeciesIds} from '../db/savedSpecies';
import {listViewedSpeciesIds} from '../db/speciesViewed';
import {InsigniasLista} from '../components/Insignias';
import {SelectorLicencia} from '../components/SelectorLicencia';
import {VisorFotos} from '../components/VisorFotos';
import type {CameraCapture} from '../native/ChiloeCamera';
import {uploadLocalPhotoPublicUrl} from '../native/photoUpload';
import {shareEncuentroToStory} from '../native/socialShare';
import {colors, spacing} from '../styles/theme';
import {runInitialSpeciesSync} from '../sync/initialSync';
import {CameraScreen} from './CameraScreen';
import type {LicenciaEncuentro, LocalAvistamiento} from '../types/avistamiento';
import type {Insignia, InsigniaOtorgada} from '../types/insignia';
import {licenciaDe} from '../utils/creditos';
import {insigniasPendientes} from '../utils/insignias';
import {licenciasDeCompartidos} from '../utils/misEncuentros';

interface PerfilScreenProps {
  onOpenCamera: () => void;
  onOpenAvistamiento: (avistamientoId: number) => void;
  onEditProfile: () => void;
  onPostularCurador: () => void;
  onEliminarCuenta: () => void;
}

interface EncuentroConNombre extends LocalAvistamiento {
  speciesName: string;
}

interface ExploradorStats {
  /** Encuentros propios registrados, que es lo que se sale a hacer al campo. */
  encuentros: number;
  /** Especies distintas con encuentro propio: la medida real del recorrido. */
  especiesConEncuentro: number;
  /** Fichas abiertas en la biblioteca. Se conserva con su nombre verdadero. */
  fichasConsultadas: number;
  guardadas: number;
  reinos: number;
  totalEspecies: number;
}

const syncStatusLabel: Record<LocalAvistamiento['sync_status'], string> = {
  pending: 'Pendiente de sincronizar',
  syncing: 'Sincronizando...',
  synced: 'Sincronizado',
  failed: 'Falló la sincronización, se reintentará',
  rejected: 'El servidor lo rechazó',
};

// Compartido sin licencia: se publicó antes de que existiera el selector y
// solo se aceptó que la app mostrara la foto (ADR #35 del backend).
const textoLicencia = (licencia: LicenciaEncuentro | null | undefined): string =>
  licencia ? licenciaDe(licencia.foto_licencia).nombre : 'sin licencia elegida';

const textoBotonCompartir = (
  enviando: boolean,
  compartido: boolean,
  licencia: LicenciaEncuentro | null | undefined,
): string => {
  if (!compartido) {
    return enviando ? 'Compartiendo...' : 'Compartir con la comunidad';
  }
  if (enviando) {
    return 'Guardando...';
  }
  return licencia ? 'Cambiar licencia' : 'Elegir licencia';
};

export const PerfilScreen = ({
  onEditProfile,
  onOpenAvistamiento,
  onOpenCamera,
  onPostularCurador,
  onEliminarCuenta,
}: PerfilScreenProps): React.JSX.Element => {
  const {logout, refreshProfile, updateAvatar, user} = useAuth();
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [showAvatarCamera, setShowAvatarCamera] = useState(false);
  const [encuentros, setEncuentros] = useState<EncuentroConNombre[]>([]);
  const [sharingId, setSharingId] = useState<string | null>(null);
  // Encuentro cuyo selector de licencia está abierto.
  const [porCompartir, setPorCompartir] = useState<EncuentroConNombre | null>(null);
  // Licencia de los encuentros que ya están compartidos, por id remoto. Vacío
  // sin red: entonces todos ofrecen "Compartir", que también fija la licencia.
  const [compartidos, setCompartidos] = useState<Map<number, LicenciaEncuentro | null>>(
    () => new Map(),
  );
  const [socialSharingId, setSocialSharingId] = useState<string | null>(null);
  const [socialShareError, setSocialShareError] = useState<string | null>(null);
  const [insignias, setInsignias] = useState<InsigniaOtorgada[]>([]);
  // Índice dentro de `fotosEncuentros` de la foto abierta a pantalla completa.
  const [fotoAbierta, setFotoAbierta] = useState<number | null>(null);
  const [catalogoInsignias, setCatalogoInsignias] = useState<Insignia[]>([]);

  // Las fotos de los encuentros forman un solo carrusel, en el orden en que se
  // listan: al abrir una se puede recorrer el resto sin volver atrás.
  const fotosEncuentros = useMemo(
    () =>
      encuentros
        .filter(encuentro => encuentro.local_photo_path)
        .map(encuentro => `file://${encuentro.local_photo_path}`),
    [encuentros],
  );

  const abrirFoto = useCallback(
    (uri: string) => {
      const indice = fotosEncuentros.indexOf(uri);
      if (indice >= 0) {
        setFotoAbierta(indice);
      }
    },
    [fotosEncuentros],
  );
  const [stats, setStats] = useState<ExploradorStats>({
    encuentros: 0,
    especiesConEncuentro: 0,
    fichasConsultadas: 0,
    guardadas: 0,
    reinos: 0,
    totalEspecies: 0,
  });

  // Sin bloquear la pantalla: si el backend no responde, el perfil se ve igual
  // y la sección de insignias simplemente queda vacía.
  const loadInsignias = useCallback(async () => {
    try {
      const [mias, catalogo] = await Promise.all([
        insigniasApi.mias(),
        insigniasApi.catalogo(),
      ]);
      setInsignias(mias);
      setCatalogoInsignias(catalogo);
    } catch {
      setInsignias([]);
      setCatalogoInsignias([]);
    }
  }, []);

  const loadEncuentros = useCallback(async () => {
    const local = await listLocalAvistamientos();
    const withNames = await Promise.all(
      local.map(async encuentro => {
        const species = encuentro.especie_id
          ? await getCachedSpecies(encuentro.especie_id)
          : null;
        return {
          ...encuentro,
          speciesName: species?.nombre_comun || species?.nombre_cientifico || 'Especie',
        };
      }),
    );
    setEncuentros(withNames);
  }, []);

  const loadStats = useCallback(async () => {
    await initializeDatabase();
    const [viewedIds, savedIds, libraryStats, conteo] = await Promise.all([
      listViewedSpeciesIds(),
      listSavedSpeciesIds(),
      getLibraryStats(),
      countEncuentros(),
    ]);
    const viewedSpecies = await Promise.all(
      Array.from(viewedIds).map(id => getCachedSpecies(id)),
    );
    const reinosVistos = new Set(
      viewedSpecies.filter((item): item is NonNullable<typeof item> => item !== null).map(item => item.reino),
    );

    setStats({
      encuentros: conteo.total,
      especiesConEncuentro: conteo.especiesDistintas,
      fichasConsultadas: viewedIds.size,
      guardadas: savedIds.size,
      reinos: reinosVistos.size,
      totalEspecies: libraryStats.total,
    });
  }, []);

  const usuarioId = user?.id;
  const loadCompartidos = useCallback(async () => {
    if (usuarioId === undefined) {
      return;
    }
    try {
      setCompartidos(licenciasDeCompartidos(await avistamientosApi.mios(usuarioId)));
    } catch {
      // Sin red el perfil se ve igual; solo no se distingue lo ya compartido.
    }
  }, [usuarioId]);

  useEffect(() => {
    void loadEncuentros();
    void loadStats();
    void loadInsignias();
    void loadCompartidos();
  }, [loadCompartidos, loadEncuentros, loadInsignias, loadStats]);

  const yaCompartido = (encuentro: EncuentroConNombre | null): boolean =>
    !!encuentro?.remote_id && compartidos.has(encuentro.remote_id);

  // Compartir publica la foto: antes se elige su licencia (ADR #35 del backend).
  // Si ya estaba compartido, el mismo selector solo cambia la licencia.
  const compartir = async (licencia: LicenciaEncuentro): Promise<void> => {
    const encuentro = porCompartir;
    const remoteId = encuentro?.remote_id;
    if (!encuentro || !remoteId) {
      setPorCompartir(null);
      return;
    }
    setSharingId(encuentro.local_id);
    try {
      if (yaCompartido(encuentro)) {
        await avistamientosApi.actualizarLicencia(remoteId, licencia);
      } else {
        await avistamientosApi.compartir(remoteId, licencia);
      }
      setCompartidos(previos => new Map(previos).set(remoteId, licencia));
      setPorCompartir(null);
      await loadEncuentros();
    } catch {
      // El estado local no cambia; el selector sigue abierto para reintentar.
    } finally {
      setSharingId(null);
    }
  };

  const shareToSocial = async (encuentro: EncuentroConNombre): Promise<void> => {
    if (!encuentro.local_photo_path) {
      return;
    }
    setSocialShareError(null);
    setSocialSharingId(encuentro.local_id);
    try {
      await shareEncuentroToStory(encuentro.local_photo_path);
    } catch (error) {
      setSocialShareError(
        error instanceof Error ? error.message : 'No se pudo compartir la foto',
      );
    } finally {
      setSocialSharingId(null);
    }
  };

  const syncNow = async (): Promise<void> => {
    setIsSyncing(true);
    setSyncStatus('Sincronizando biblioteca...');

    try {
      const count = await runInitialSpeciesSync({
        onProgress: (synced, total) => setSyncStatus(`Sincronizadas ${synced}/${total}`),
      });
      setSyncStatus(`Sincronización completa: ${count} especies`);
      await loadStats();
    } catch (error) {
      setSyncStatus(error instanceof Error ? error.message : 'No se pudo sincronizar');
    } finally {
      setIsSyncing(false);
    }
  };

  // Antes esto abría la frontal y disparaba a ciegas. Ahora pasa por el visor:
  // el usuario ve qué está retratando y puede elegir una foto de la galería.
  const subirAvatar = async (captured: CameraCapture): Promise<void> => {
    setShowAvatarCamera(false);
    setAvatarError(null);
    setIsUploadingAvatar(true);
    try {
      const publicUrl = await uploadLocalPhotoPublicUrl(captured.filePath, 'perfiles-fotos');
      await updateAvatar(publicUrl);
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : 'No se pudo actualizar el avatar');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  if (showAvatarCamera) {
    return (
      <CameraScreen
        hint="Encuadra tu retrato"
        lens="front"
        onBack={() => setShowAvatarCamera(false)}
        onCapture={captured => {
          void subirAvatar(captured);
        }}
      />
    );
  }

  // El progreso de campo mide especies con encuentro propio, no fichas leídas:
  // abrir una ficha desde el sillón no es haber recorrido nada.
  const progresoPct =
    stats.totalEspecies > 0
      ? Math.round((stats.especiesConEncuentro / stats.totalEspecies) * 100)
      : 0;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>MI BITÁCORA</Text>
      <Text style={styles.title}>Perfil del explorador</Text>
      <Text style={styles.subtitle}>Un registro personal de tu viaje por la biodiversidad chilota.</Text>

      <View style={styles.profileCard}>
        <Pressable
          accessibilityRole="button"
          disabled={isUploadingAvatar}
          onPress={() => setShowAvatarCamera(true)}
          style={styles.avatar}>
          {isUploadingAvatar ? (
            <ActivityIndicator color={colors.surface} />
          ) : user?.avatar ? (
            <Image source={{uri: user.avatar}} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarEmoji}>🧭</Text>
          )}
          <View style={styles.avatarEditBadge}>
            <Text style={styles.avatarEditBadgeText}>✎</Text>
          </View>
        </Pressable>
        <View style={styles.profileInfo}>
          <Text style={styles.profileName}>{user?.name || user?.email}</Text>
          <Text style={styles.profileMeta}>{user?.email}</Text>
          {user?.bio ? <Text style={styles.profileBio}>{user.bio}</Text> : null}
          <Text style={styles.profileVisibilidad}>
            {user?.perfil_publico ? 'Perfil público' : 'Perfil privado'}
          </Text>
        </View>
      </View>
      {avatarError ? <Text style={styles.avatarErrorText}>{avatarError}</Text> : null}

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{stats.encuentros}</Text>
          <Text style={styles.statLabel}>encuentros</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{stats.guardadas}</Text>
          <Text style={styles.statLabel}>guardadas</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{stats.reinos}</Text>
          <Text style={styles.statLabel}>reinos vistos</Text>
        </View>
      </View>

      <View style={styles.progressHeader}>
        <Text style={styles.progressTitle}>Progreso de campo</Text>
        <Text style={styles.progressPct}>{progresoPct}%</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, {width: `${progresoPct}%`}]} />
      </View>
      <Text style={styles.progressCaption}>
        Has encontrado {stats.especiesConEncuentro} de {stats.totalEspecies} especies de esta guía.
      </Text>
      <Text style={styles.progressCaption}>
        Fichas consultadas: {stats.fichasConsultadas}.
      </Text>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Insignias</Text>
        <Text style={styles.sectionSubtitle}>
          Reconocen constancia y variedad. No hay tabla de posiciones.
        </Text>
      </View>
      <View style={styles.insigniasCard}>
        <InsigniasLista
          ganadas={insignias}
          pendientes={insigniasPendientes(catalogoInsignias, insignias)}
        />
      </View>

      <View style={styles.tipCard}>
        <Text style={styles.tipText}>
          ℹ️ La biodiversidad se cuida cuando aprendemos a verla.
        </Text>
      </View>

      <Pressable accessibilityRole="button" onPress={onEditProfile} style={styles.secondaryButton}>
        <Text style={styles.secondaryButtonText}>Editar perfil</Text>
      </Pressable>

      {/* Lo que antes se llamaba "Actualizar perfil": no edita nada, solo
          vuelve a pedir al servidor lo que ya tiene. */}
      <Pressable accessibilityRole="button" onPress={refreshProfile} style={styles.linkButton}>
        <Text style={styles.linkButtonText}>Recargar datos</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        disabled={isSyncing}
        onPress={syncNow}
        style={[styles.primaryButton, isSyncing && styles.disabled]}>
        {isSyncing ? (
          <ActivityIndicator color={colors.surface} />
        ) : (
          <Text style={styles.primaryButtonText}>Sincronizar biblioteca</Text>
        )}
      </Pressable>

      {syncStatus ? <Text style={styles.syncStatus}>{syncStatus}</Text> : null}

      <Pressable accessibilityRole="button" onPress={onOpenCamera} style={styles.secondaryButton}>
        <Text style={styles.secondaryButtonText}>Probar cámara NDK</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={onPostularCurador}
        style={styles.secondaryButton}>
        <Text style={styles.secondaryButtonText}>Postularme a curador</Text>
      </Pressable>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Mis encuentros</Text>
        <Text style={styles.sectionSubtitle}>
          Privados por defecto — solo tú los ves, salvo que decidas compartirlos.
        </Text>
      </View>

      {encuentros.length === 0 ? (
        <Text style={styles.emptyText}>Aún no registras encuentros.</Text>
      ) : (
        encuentros.map(encuentro => (
          <View key={encuentro.local_id} style={styles.encuentroCard}>
            {encuentro.local_photo_path ? (
              <Pressable
                accessibilityHint="Abre la foto a pantalla completa"
                accessibilityLabel={`Foto de ${encuentro.speciesName}`}
                accessibilityRole="imagebutton"
                onPress={() => abrirFoto(`file://${encuentro.local_photo_path}`)}>
                <Image
                  resizeMode="cover"
                  source={{uri: `file://${encuentro.local_photo_path}`}}
                  style={styles.encuentroThumb}
                />
              </Pressable>
            ) : null}
            <View style={styles.encuentroInfo}>
              <Text style={styles.encuentroName}>{encuentro.speciesName}</Text>
              {encuentro.descripcion ? (
                <Text style={styles.encuentroNota} numberOfLines={2}>
                  {encuentro.descripcion}
                </Text>
              ) : null}
              <Text style={styles.encuentroMeta}>
                {new Date(encuentro.observado_en).toLocaleDateString('es-CL')} ·{' '}
                {syncStatusLabel[encuentro.sync_status]}
                {yaCompartido(encuentro) && encuentro.remote_id
                  ? ` · Compartido · ${textoLicencia(compartidos.get(encuentro.remote_id))}`
                  : ''}
              </Text>
              <View style={styles.encuentroActions}>
                {/* Las identificaciones viven en el servidor: hasta que el
                    encuentro no se sincroniza no hay nada que discutir. */}
                {encuentro.remote_id ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      encuentro.remote_id && onOpenAvistamiento(encuentro.remote_id)
                    }
                    style={styles.shareButton}>
                    <Text style={styles.shareButtonText}>Ver identificaciones</Text>
                  </Pressable>
                ) : null}
                {encuentro.remote_id ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={sharingId === encuentro.local_id}
                    onPress={() => setPorCompartir(encuentro)}
                    style={styles.shareButton}>
                    <Text style={styles.shareButtonText}>
                      {textoBotonCompartir(
                        sharingId === encuentro.local_id,
                        yaCompartido(encuentro),
                        encuentro.remote_id ? compartidos.get(encuentro.remote_id) : undefined,
                      )}
                    </Text>
                  </Pressable>
                ) : null}
                {encuentro.local_photo_path ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={socialSharingId === encuentro.local_id}
                    onPress={() => shareToSocial(encuentro)}
                    style={styles.shareButton}>
                    <Text style={styles.shareButtonText}>
                      {socialSharingId === encuentro.local_id
                        ? 'Abriendo...'
                        : '📤 Instagram/Facebook Stories'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>
        ))
      )}
      {socialShareError ? <Text style={styles.avatarErrorText}>{socialShareError}</Text> : null}

      <Pressable accessibilityRole="button" onPress={logout} style={styles.logoutButton}>
        <Text style={styles.logoutButtonText}>Cerrar sesión</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onEliminarCuenta} style={styles.eliminarLink}>
        <Text style={styles.eliminarLinkText}>Eliminar mi cuenta</Text>
      </Pressable>

      <VisorFotos
        indiceInicial={fotoAbierta ?? 0}
        onClose={() => setFotoAbierta(null)}
        urls={fotosEncuentros}
        visible={fotoAbierta !== null}
      />
      <SelectorLicencia
        inicial={porCompartir?.remote_id ? compartidos.get(porCompartir.remote_id) : null}
        modo={yaCompartido(porCompartir) ? 'cambiar' : 'compartir'}
        enviando={porCompartir !== null && sharingId === porCompartir.local_id}
        onCancelar={() => setPorCompartir(null)}
        onConfirmar={licencia => void compartir(licencia)}
        visible={porCompartir !== null}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    color: colors.primaryDark,
    fontSize: 28,
    fontWeight: '800',
    marginTop: spacing.xs,
  },
  subtitle: {
    color: colors.muted,
    marginTop: spacing.xs,
  },
  profileCard: {
    alignItems: 'center',
    backgroundColor: colors.primaryDark,
    borderRadius: 18,
    flexDirection: 'row',
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 999,
    height: 56,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 56,
  },
  avatarImage: {
    height: '100%',
    width: '100%',
  },
  avatarEmoji: {
    fontSize: 26,
  },
  avatarEditBadge: {
    alignItems: 'center',
    backgroundColor: colors.secondary,
    borderRadius: 999,
    bottom: -2,
    height: 20,
    justifyContent: 'center',
    position: 'absolute',
    right: -2,
    width: 20,
  },
  avatarEditBadgeText: {
    color: colors.primaryDark,
    fontSize: 11,
    fontWeight: '800',
  },
  avatarErrorText: {
    color: colors.danger,
    fontSize: 13,
    marginTop: spacing.sm,
  },
  profileInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  profileName: {
    color: colors.surface,
    fontSize: 17,
    fontWeight: '800',
  },
  profileMeta: {
    color: '#9CC2AE',
    marginTop: spacing.xs,
  },
  profileBio: {
    color: colors.surface,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.xs,
  },
  profileVisibilidad: {
    color: '#9CC2AE',
    fontSize: 12,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  linkButton: {
    alignItems: 'center',
    marginTop: spacing.sm,
    minHeight: 32,
  },
  linkButtonText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  statCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    paddingVertical: spacing.md,
  },
  statValue: {
    color: colors.primaryDark,
    fontSize: 22,
    fontWeight: '800',
  },
  statLabel: {
    color: colors.muted,
    fontSize: 12,
    marginTop: spacing.xs,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
  },
  progressTitle: {
    color: colors.text,
    fontWeight: '800',
  },
  progressPct: {
    color: colors.secondary,
    fontWeight: '800',
  },
  progressTrack: {
    backgroundColor: colors.border,
    borderRadius: 999,
    height: 8,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  progressFill: {
    backgroundColor: colors.secondary,
    borderRadius: 999,
    height: '100%',
  },
  progressCaption: {
    color: colors.muted,
    fontSize: 13,
    marginTop: spacing.sm,
  },
  insigniasCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: spacing.md,
    padding: spacing.lg,
  },
  tipCard: {
    backgroundColor: `${colors.secondary}1A`,
    borderRadius: 14,
    marginTop: spacing.lg,
    padding: spacing.md,
  },
  tipText: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 12,
    minHeight: 48,
    justifyContent: 'center',
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  primaryButtonText: {
    color: colors.surface,
    fontWeight: '800',
  },
  secondaryButton: {
    alignItems: 'center',
    borderColor: colors.primary,
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 48,
    justifyContent: 'center',
    marginTop: spacing.md,
  },
  secondaryButtonText: {
    color: colors.primary,
    fontWeight: '800',
  },
  logoutButton: {
    alignItems: 'center',
    borderColor: colors.danger,
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 48,
    justifyContent: 'center',
    marginTop: spacing.lg,
  },
  logoutButtonText: {
    color: colors.danger,
    fontWeight: '800',
  },
  eliminarLink: {
    alignItems: 'center',
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
  },
  eliminarLinkText: {
    color: colors.muted,
    textDecorationLine: 'underline',
  },
  disabled: {
    opacity: 0.55,
  },
  syncStatus: {
    color: colors.muted,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  sectionHeader: {
    marginBottom: spacing.md,
    marginTop: spacing.lg,
  },
  sectionTitle: {
    color: colors.primaryDark,
    fontSize: 20,
    fontWeight: '800',
  },
  sectionSubtitle: {
    color: colors.muted,
    marginTop: spacing.xs,
  },
  emptyText: {
    color: colors.muted,
    marginBottom: spacing.md,
  },
  encuentroCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    marginBottom: spacing.md,
    overflow: 'hidden',
    padding: spacing.sm,
  },
  encuentroThumb: {
    borderRadius: 10,
    height: 72,
    marginRight: spacing.md,
    width: 72,
  },
  encuentroInfo: {
    flex: 1,
  },
  encuentroName: {
    color: colors.text,
    fontWeight: '800',
  },
  encuentroNota: {
    color: colors.muted,
    marginTop: spacing.xs,
  },
  encuentroMeta: {
    color: colors.muted,
    fontSize: 12,
    marginTop: spacing.xs,
  },
  encuentroActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  shareButton: {
    marginTop: spacing.xs,
  },
  shareButtonText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
});
