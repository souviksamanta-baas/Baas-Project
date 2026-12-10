import type { ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, ScreenContent, ScreenTitle } from '../components/ui';
import { colors } from '../theme';

export type HospitalityModuleKind = 'services' | 'lodging' | 'gastronomy' | 'clients';

const COPY: Record<
  HospitalityModuleKind,
  { title: string; lead: string; rows: Array<{ title: string; subtitle: string }> }
> = {
  services: {
    title: 'Servicios',
    lead: 'Catálogo, equipo, espacios, reservas y comisiones.',
    rows: [
      { title: 'Consulta inicial', subtitle: 'Consultas · $25.000 · Ana Torres' },
      { title: 'Masaje descontracturante', subtitle: 'Bienestar · $32.000 · Camila Vega' },
      { title: 'City tour al atardecer', subtitle: 'Experiencias · $18.000 / persona' },
      { title: 'Traslado al aeropuerto', subtitle: 'Traslados · $15.000 / trayecto' },
      { title: 'Instalación y puesta a punto', subtitle: 'Trabajos · A cotizar' },
    ],
  },
  lodging: {
    title: 'Alojamiento',
    lead: 'Complejos, habitaciones, estadías, huéspedes y cuenta.',
    rows: [
      { title: 'Habitación 01', subtitle: 'Habitación · 2 pers. · $64.000 · Confirmada' },
      { title: 'Habitación 02', subtitle: 'En casa · María López · Airbnb' },
      { title: 'Cabaña Los Molles', subtitle: 'Confirmada · Booking · Familia Fernández' },
      { title: 'Depto Sierra', subtitle: 'Confirmada · canal OTA · Grupo Andino' },
      { title: 'Suite Champaqui', subtitle: 'En casa · Carla Méndez · manual' },
      { title: 'Cabaña El Espinillo', subtitle: 'Inactiva' },
    ],
  },
  gastronomy: {
    title: 'Gastronomía',
    lead: 'Salón, terraza, pedidos y cuentas abiertas.',
    rows: [
      { title: 'Mesa 02 · Salón', subtitle: 'Ocupada · 4 comensales · llamado' },
      { title: 'Mesa 05 · Galería', subtitle: 'Comiendo · 6 comensales' },
      { title: 'Reserva Lucía Benítez', subtitle: 'Confirmada · 13:30 · mesa 06' },
      { title: 'Pedido P-201', subtitle: 'Salón · En preparación · $33.200' },
      { title: 'Pedido PedidosYa #9921', subtitle: 'Delivery · Recibido · $18.900' },
      { title: 'Cuenta T-101', subtitle: 'Abierta · Marta Quiroga · $39.600' },
      { title: 'Cuenta habitación AL-101', subtitle: 'Cargo a folio · María López' },
    ],
  },
  clients: {
    title: 'Clientes',
    lead: 'Índice, reputación, recordatorios y no-show.',
    rows: [
      { title: 'María López', subtitle: 'Favorito · índice 92 · alojamiento' },
      { title: 'Lucía Benítez', subtitle: 'Habitual · índice 74 · gastronomía' },
      { title: 'Ana Gómez', subtitle: 'Nuevo · índice 62 · servicios' },
      { title: 'Grupo Andino', subtitle: 'En observación · índice 41 · no-show' },
      { title: 'Carla Méndez', subtitle: 'Recordatorio de check-in mañana' },
    ],
  },
};

export function HospitalityModuleScreen(props: {
  kind: HospitalityModuleKind;
  onBack: () => void;
}): ReactElement {
  const copy = COPY[props.kind];

  return (
    <ScreenContent title={copy.title}>
      <View style={styles.headerRow}>
        <Pressable hitSlop={8} onPress={props.onBack} style={styles.backPressable}>
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <View style={styles.flex}>
          <ScreenTitle onBack={props.onBack} title={copy.title} />
        </View>
      </View>

      <Text style={styles.lead}>{copy.lead}</Text>

      <Card flush>
        {copy.rows.map((row, index) => (
          <View
            key={row.title}
            style={[styles.row, index < copy.rows.length - 1 ? styles.rowDivider : null]}
          >
            <Text style={styles.rowTitle}>{row.title}</Text>
            <Text style={styles.rowSubtitle}>{row.subtitle}</Text>
          </View>
        ))}
      </Card>
    </ScreenContent>
  );
}

const styles = StyleSheet.create({
  backPressable: {
    marginRight: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  backText: {
    color: colors.navy,
    fontSize: 28,
    lineHeight: 32,
  },
  flex: {
    flex: 1,
  },
  headerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    marginBottom: 8,
  },
  lead: {
    color: colors.textSecondary,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 12,
  },
  row: {
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowDivider: {
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  rowTitle: {
    color: colors.navy,
    fontSize: 16,
    fontWeight: '600',
  },
});
