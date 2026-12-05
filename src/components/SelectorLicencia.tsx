import React, {useEffect, useState} from 'react';
import {Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors, spacing} from '../styles/theme';
import type {LicenciaEncuentro, LicenciaFoto} from '../types/avistamiento';
import {LICENCIA_POR_DEFECTO, OPCIONES_LICENCIA, sirveParaCatalogo} from '../utils/licencias';

interface SelectorLicenciaProps {
  visible: boolean;
  enviando: boolean;
  onCancelar: () => void;
  onConfirmar: (licencia: LicenciaEncuentro) => void;
}

// Se abre al tocar "Compartir con la comunidad": compartir publica la foto, y
// eso se hace eligiendo bajo qué condiciones (ADR #35 del backend).
export const SelectorLicencia = ({
  visible,
  enviando,
  onCancelar,
  onConfirmar,
}: SelectorLicenciaProps): React.JSX.Element => {
  const [licencia, setLicencia] = useState<LicenciaFoto>(LICENCIA_POR_DEFECTO);
  const [entrenamiento, setEntrenamiento] = useState(false);
  const insets = useSafeAreaInsets();

  // Cada encuentro se decide de cero: no arrastrar lo elegido para otro.
  useEffect(() => {
    if (visible) {
      setLicencia(LICENCIA_POR_DEFECTO);
      setEntrenamiento(false);
    }
  }, [visible]);

  return (
    <Modal animationType="slide" onRequestClose={onCancelar} transparent visible={visible}>
      <View style={styles.fondo}>
        <Pressable
          accessibilityLabel="Cancelar"
          onPress={onCancelar}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.hoja, {paddingBottom: insets.bottom + spacing.lg}]}>
          <ScrollView contentContainerStyle={styles.contenido}>
            <Text accessibilityRole="header" style={styles.titulo}>
              ¿Cómo compartes tu foto?
            </Text>
            <Text style={styles.texto}>
              Al compartir, tu encuentro y su foto se publican en la comunidad. Elige qué pueden
              hacer otras personas con la foto.
            </Text>

            <View accessibilityRole="radiogroup" style={styles.opciones}>
              {OPCIONES_LICENCIA.map(opcion => {
                const elegida = opcion.codigo === licencia;
                return (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{checked: elegida}}
                    key={opcion.codigo}
                    onPress={() => setLicencia(opcion.codigo)}
                    style={[styles.opcion, elegida && styles.opcionElegida]}>
                    <View style={[styles.radio, elegida && styles.radioElegido]}>
                      {elegida ? <View style={styles.radioPunto} /> : null}
                    </View>
                    <View style={styles.opcionTexto}>
                      <Text style={styles.opcionNombre}>
                        {opcion.nombre}
                        {opcion.codigo === LICENCIA_POR_DEFECTO ? ' · recomendada' : ''}
                      </Text>
                      <Text style={styles.opcionDescripcion}>{opcion.descripcion}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {!sirveParaCatalogo(licencia) ? (
              <Text style={styles.nota}>
                Con esta licencia la foto no podrá usarse en las fichas del catálogo.
              </Text>
            ) : null}

            <View style={styles.entrenamiento}>
              <View style={styles.opcionTexto}>
                <Text style={styles.opcionNombre}>Ayudar a reconocer especies</Text>
                <Text style={styles.opcionDescripcion}>
                  Permite usar esta foto para entrenar el reconocimiento automático de especies. Es
                  opcional, aunque la licencia lo permita.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Permitir usar la foto para entrenar el reconocimiento de especies"
                onValueChange={setEntrenamiento}
                thumbColor={entrenamiento ? colors.primary : undefined}
                value={entrenamiento}
              />
            </View>

            <Text style={styles.nota}>
              Con cualquier opción das a la plataforma permiso, no exclusivo, para mostrar la foto.
              El crédito lleva tu nombre si tu perfil es público; si no, dice «Persona de la
              comunidad».
            </Text>
          </ScrollView>

          <View style={styles.botones}>
            <Pressable
              accessibilityRole="button"
              disabled={enviando}
              onPress={onCancelar}
              style={[styles.boton, styles.botonSecundario]}>
              <Text style={styles.botonSecundarioTexto}>Cancelar</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={enviando}
              onPress={() =>
                onConfirmar({foto_licencia: licencia, permite_entrenamiento: entrenamiento})
              }
              style={[styles.boton, styles.botonPrincipal, enviando && styles.botonDeshabilitado]}>
              <Text style={styles.botonPrincipalTexto}>
                {enviando ? 'Compartiendo...' : 'Compartir'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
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
  contenido: {
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  titulo: {
    color: colors.primaryDark,
    fontSize: 22,
    fontWeight: '800',
  },
  texto: {
    color: colors.text,
    lineHeight: 20,
  },
  opciones: {
    gap: spacing.sm,
  },
  opcion: {
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
  },
  opcionElegida: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  radio: {
    alignItems: 'center',
    borderColor: colors.muted,
    borderRadius: 999,
    borderWidth: 2,
    height: 20,
    justifyContent: 'center',
    marginTop: 2,
    width: 20,
  },
  radioElegido: {
    borderColor: colors.primary,
  },
  radioPunto: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    height: 10,
    width: 10,
  },
  opcionTexto: {
    flex: 1,
  },
  opcionNombre: {
    color: colors.text,
    fontWeight: '800',
  },
  opcionDescripcion: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  entrenamiento: {
    alignItems: 'center',
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.md,
    paddingTop: spacing.md,
  },
  nota: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
  },
  botones: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingTop: spacing.md,
  },
  boton: {
    alignItems: 'center',
    borderRadius: 999,
    flex: 1,
    justifyContent: 'center',
    minHeight: 48,
  },
  botonSecundario: {
    borderColor: colors.border,
    borderWidth: 1,
  },
  botonSecundarioTexto: {
    color: colors.text,
    fontWeight: '700',
  },
  botonPrincipal: {
    backgroundColor: colors.primary,
  },
  botonPrincipalTexto: {
    color: colors.surface,
    fontWeight: '800',
  },
  botonDeshabilitado: {
    opacity: 0.6,
  },
});
