import React, {useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View} from 'react-native';
import {useAuth} from '../auth/AuthContext';
import {colors, spacing} from '../styles/theme';

interface EliminarCuentaScreenProps {
  onBack: () => void;
}

// Requisito de Play Store para toda app que permita crear una cuenta. Qué se
// borra y qué queda lo fija el ADR #31 del backend; este texto debe decir lo
// mismo que la política de privacidad.
export const EliminarCuentaScreen = ({onBack}: EliminarCuentaScreenProps): React.JSX.Element => {
  const {deleteAccount} = useAuth();
  const [entendido, setEntendido] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const eliminar = async (): Promise<void> => {
    setIsDeleting(true);
    setError(null);
    try {
      // Al terminar, la sesión se cierra y la navegación vuelve sola al login.
      await deleteAccount();
    } catch {
      setError(
        'No se pudo eliminar la cuenta. Tu cuenta y tus datos siguen intactos: revisa la conexión e inténtalo de nuevo.',
      );
      setIsDeleting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.backButton}>
        <Text style={styles.backButtonText}>← Mi perfil</Text>
      </Pressable>

      <Text style={styles.title}>Eliminar mi cuenta</Text>

      <View style={styles.card}>
        <Text style={styles.label}>Se borra para siempre</Text>
        <Text style={styles.item}>• Tu cuenta: correo, nombre, foto de perfil, bio y profesión.</Text>
        <Text style={styles.item}>• Tus encuentros privados y los rechazados, con sus fotos.</Text>
        <Text style={styles.item}>• Tus postulaciones a curador, tus insignias y tus permisos de curaduría.</Text>
        <Text style={styles.item}>
          • Lo guardado en este teléfono, incluidos los encuentros que aún no se sincronizan.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Queda, sin tu nombre</Text>
        <Text style={styles.item}>
          • Los encuentros que compartiste con la comunidad, con su foto y ubicación, para que sigan
          sirviendo al registro de la biodiversidad de Chiloé. Dejan de estar asociados a ti.
        </Text>
        <Text style={styles.item}>• Las identificaciones que hiciste en encuentros de otras personas.</Text>
        <Text style={styles.ayuda}>
          Si quieres que algún encuentro compartido desaparezca, vuelve a hacerlo privado antes de
          eliminar la cuenta.
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.switchRow}>
          <Text style={[styles.item, styles.switchText]}>Entiendo que esto no se puede deshacer</Text>
          <Switch disabled={isDeleting} onValueChange={setEntendido} value={entendido} />
        </View>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Pressable
        accessibilityRole="button"
        disabled={!entendido || isDeleting}
        onPress={eliminar}
        style={[styles.dangerButton, (!entendido || isDeleting) && styles.disabled]}>
        {isDeleting ? (
          <ActivityIndicator color={colors.surface} />
        ) : (
          <Text style={styles.dangerButtonText}>Eliminar mi cuenta</Text>
        )}
      </Pressable>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  backButton: {
    marginBottom: spacing.md,
  },
  backButtonText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '700',
  },
  title: {
    color: colors.primaryDark,
    fontSize: 26,
    fontWeight: '800',
    marginBottom: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: spacing.md,
    padding: spacing.lg,
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
  },
  item: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 21,
    marginBottom: spacing.xs,
  },
  ayuda: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.sm,
  },
  switchRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  switchText: {
    flex: 1,
    marginBottom: 0,
    marginRight: spacing.md,
  },
  errorText: {
    color: colors.danger,
    marginBottom: spacing.sm,
  },
  dangerButton: {
    alignItems: 'center',
    backgroundColor: colors.danger,
    borderRadius: 12,
    justifyContent: 'center',
    marginTop: spacing.sm,
    minHeight: 48,
  },
  dangerButtonText: {
    color: colors.surface,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.55,
  },
});
