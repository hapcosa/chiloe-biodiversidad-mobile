// Las horas y los días usan la hora del teléfono: los casos se arman con
// fechas locales para que el test pase en cualquier zona horaria (el CI corre
// en UTC; los teléfonos, en Chile).
import type {EventoMarea} from '../../types/salidas';
import {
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
} from '../clima';

const local = (dia: number, h: number, min = 0): Date => new Date(2026, 11, dia, h, min);

describe('estados', () => {
  it('usa la variante nocturna solo donde cambia el cielo', () => {
    expect(iconoDeEstado('despejado')).toBe('sol');
    expect(iconoDeEstado('despejado', true)).toBe('luna');
    expect(iconoDeEstado('parcial', true)).toBe('nubes-luna');
    expect(iconoDeEstado('lluvia', true)).toBe('lluvia');
  });

  it('cae en nubes y "Sin dato" con un estado desconocido', () => {
    expect(iconoDeEstado('granizo')).toBe('nubes');
    expect(etiquetaDeEstado('desconocido')).toBe('Sin dato');
    expect(etiquetaDeEstado('parcial')).toBe('Nubosidad parcial');
  });
});

describe('formato', () => {
  it('redondea la coordenada a 0,01°', () => {
    expect(redondearCoordenada(-42.4823)).toBe(-42.48);
    expect(redondearCoordenada(-0.001)).toBe(0);
  });

  it('temperatura sin "-0"', () => {
    expect(temperatura(12.6)).toBe('13°');
    expect(temperatura(-0.3)).toBe('0°');
    expect(temperatura(null)).toBe('–');
  });

  it('lluvia, viento y altura con coma decimal', () => {
    expect(lluvia(0)).toBe('Sin lluvia');
    expect(lluvia(0.05)).toBe('Llovizna');
    expect(lluvia(2.44)).toBe('2,4 mm');
    expect(lluvia(3)).toBe('3 mm');
    expect(viento(19.6)).toBe('20 km/h');
    expect(altura(6.1)).toBe('6,1 m');
    expect(altura(-0.2)).toBe('-0,2 m');
    expect(altura(undefined)).toBe('–');
  });

  it('hora en 24 h y franjas que terminan a medianoche', () => {
    expect(hora(local(4, 7, 5))).toBe('07:05');
    expect(hora(local(4, 0, 0).toISOString())).toBe('00:00');
    expect(hora('no')).toBe('–');
    expect(rangoHoras(local(4, 6).toISOString(), local(4, 12).toISOString())).toBe('6–12 h');
    expect(rangoHoras(local(4, 18).toISOString(), local(5, 0).toISOString())).toBe('18–24 h');
  });

  it('nombra hoy y los días siguientes', () => {
    const ahora = local(1, 10);
    expect(nombreDelDia(fechaLocal(ahora), ahora)).toBe('Hoy, martes 1');
    expect(nombreDelDia('2026-12-02', ahora)).toBe('Miércoles 2');
    expect(nombreDelDia('roto', ahora)).toBe('roto');
  });

  it('dice hace cuánto y cuándo el dato ya es viejo', () => {
    const ahora = new Date('2026-12-04T15:00:00Z');
    expect(haceCuanto('2026-12-04T14:59:40Z', ahora)).toBe('recién');
    expect(haceCuanto('2026-12-04T14:48:00Z', ahora)).toBe('hace 12 min');
    expect(haceCuanto('2026-12-04T13:00:00Z', ahora)).toBe('hace 2 h');
    expect(haceCuanto('2026-12-02T15:00:00Z', ahora)).toBe('hace 2 días');
    expect(esViejo('2026-12-04T13:00:00Z', ahora)).toBe(false);
    expect(esViejo('2026-12-04T11:00:00Z', ahora)).toBe(true);
    expect(esViejo('roto', ahora)).toBe(true);
  });

  it('solo menciona la distancia al puerto desde un kilómetro', () => {
    expect(distancia(0.4)).toBe('');
    expect(distancia(12.6)).toBe('a 13 km');
  });
});

describe('mareas', () => {
  const eventos: EventoMarea[] = [
    {
      instante: local(3, 23, 30).toISOString(),
      tipo: 'pleamar',
      altura_m: 5.9,
    },
    {instante: local(4, 5, 45).toISOString(), tipo: 'bajamar', altura_m: 0.6},
    {instante: local(4, 12, 0).toISOString(), tipo: 'pleamar', altura_m: 6.1},
    {
      instante: local(4, 18, 10).toISOString(),
      tipo: 'bajamar',
      altura_m: 0.5,
    },
    {instante: local(5, 0, 20).toISOString(), tipo: 'pleamar', altura_m: 6.2},
  ];

  it('sube después de una bajamar y avisa la próxima', () => {
    const estado = estadoMarea(eventos, local(4, 7));
    expect(estado.tendencia).toBe('subiendo');
    expect(estado.proxima?.altura_m).toBe(6.1);
  });

  it('baja después de una pleamar', () => {
    expect(estadoMarea(eventos, local(4, 1)).tendencia).toBe('bajando');
  });

  it('sin marea anterior no inventa la tendencia; después de la última no hay próxima', () => {
    expect(estadoMarea(eventos, local(3, 20)).tendencia).toBeNull();
    expect(estadoMarea(eventos, local(6, 0)).proxima).toBeNull();
  });

  it('agrupa por día', () => {
    expect(mareasDelDia(eventos, '2026-12-03')).toHaveLength(1);
    expect(mareasDelDia(eventos, '2026-12-04')).toHaveLength(3);
    expect(mareasDelDia(eventos, '2026-12-05')).toHaveLength(1);
  });
});
