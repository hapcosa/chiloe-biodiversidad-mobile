import React from 'react';
import {Circle, Path, Svg} from 'react-native-svg';
import type {TipoIconoClima} from '../../utils/clima';

// Mismos trazos que el portal (services/web-publica/src/componentes/Iconos.tsx):
// piezas que se combinan (sol, luna, nube y lo que cae) para que los once
// estados compartan proporciones.

interface IconProps {
  color: string;
  size: number;
}

const Base = ({
  color,
  size,
  children,
}: IconProps & {children: React.ReactNode}): React.JSX.Element => (
  <Svg
    fill="none"
    height={size}
    stroke={color}
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth={1.7}
    viewBox="0 0 24 24"
    width={size}>
    {children}
  </Svg>
);

const NUBE = 'M7 18h10a4 4 0 0 0 .6-7.96A5.5 5.5 0 0 0 7.1 9.1 4.5 4.5 0 0 0 7 18Z';
const NUBE_ALTA = 'M7 14h10a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 7.6 6.2 4 4 0 0 0 7 14Z';

const RAYOS = [0, 45, 90, 135, 180, 225, 270, 315]
  .map(grados => {
    const a = (grados * Math.PI) / 180;
    const p = (r: number) =>
      `${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`;
    return `M${p(6.2)}L${p(8)}`;
  })
  .join('');

export const IconoClima = ({
  tipo,
  ...props
}: IconProps & {tipo: TipoIconoClima}): React.JSX.Element => {
  switch (tipo) {
    case 'sol':
      return (
        <Base {...props}>
          <Circle cx="12" cy="12" r="4" />
          <Path d={RAYOS} />
        </Base>
      );
    case 'luna':
      return (
        <Base {...props}>
          <Path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" />
        </Base>
      );
    case 'nubes-sol':
      return (
        <Base {...props}>
          <Path d="M8.5 3.2v1.3M3.2 8.5h1.3M4.8 4.8l.9.9M12.2 4.8l-.9.9" />
          <Path d="M5.6 11a3 3 0 1 1 5.4-2.6" />
          <Path d={NUBE} />
        </Base>
      );
    case 'nubes-luna':
      return (
        <Base {...props}>
          <Path d="M11 6.2A4.5 4.5 0 0 1 5.3 11.6 4.5 4.5 0 1 1 11 6.2Z" />
          <Path d={NUBE} />
        </Base>
      );
    case 'nubes':
      return (
        <Base {...props}>
          <Path d={NUBE} />
        </Base>
      );
    case 'niebla':
      return (
        <Base {...props}>
          <Path d={NUBE_ALTA} />
          <Path d="M4 17.5h16M6 21h12" />
        </Base>
      );
    case 'chubascos':
      return (
        <Base {...props}>
          <Path d="M6.2 3.6v1M2.6 7.2h1M3.7 4.7l.7.7" />
          <Path d="M4.4 9.6a2.6 2.6 0 0 1 4-2.8" />
          <Path d={NUBE_ALTA} />
          <Path d="M9 17l-1 2.5M14 17l-1 2.5" />
        </Base>
      );
    case 'lluvia':
      return (
        <Base {...props}>
          <Path d={NUBE_ALTA} />
          <Path d="M8 17l-1.2 3M12 17l-1.2 3M16 17l-1.2 3" />
        </Base>
      );
    case 'aguanieve':
      return (
        <Base {...props}>
          <Path d={NUBE_ALTA} />
          <Path d="M8.5 17l-1.2 3M15.5 17l-1.2 3" />
          <Circle cx="12" cy="19" fill={props.color} r="0.9" stroke="none" />
        </Base>
      );
    case 'nieve':
      return (
        <Base {...props}>
          <Path d={NUBE_ALTA} />
          <Path d="M8 17v4M6.3 18l3.4 2M6.3 20l3.4-2M16 17v4M14.3 18l3.4 2M14.3 20l3.4-2" />
        </Base>
      );
    case 'tormenta':
      return (
        <Base {...props}>
          <Path d={NUBE_ALTA} />
          <Path d="m12.5 14-2.5 4h3.5l-2 4" />
        </Base>
      );
  }
};

export const AmanecerIcono = (props: IconProps): React.JSX.Element => (
  <Base {...props}>
    <Path d="M7.5 17a4.5 4.5 0 0 1 9 0M3 17h2M19 17h2M12 7v3M5.6 10.6l1.4 1.4M18.4 10.6 17 12M3 21h18" />
    <Path d="m9.5 5 2.5-2.5L14.5 5" />
  </Base>
);

export const AtardecerIcono = (props: IconProps): React.JSX.Element => (
  <Base {...props}>
    <Path d="M7.5 17a4.5 4.5 0 0 1 9 0M3 17h2M19 17h2M12 7v3M5.6 10.6l1.4 1.4M18.4 10.6 17 12M3 21h18" />
    <Path d="m9.5 4.5 2.5 2.5 2.5-2.5" />
  </Base>
);

export const VientoIcono = (props: IconProps): React.JSX.Element => (
  <Base {...props}>
    <Path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h7" />
  </Base>
);

export const GotaIcono = (props: IconProps): React.JSX.Element => (
  <Base {...props}>
    <Path d="M12 3c3 4 6 7 6 10.5a6 6 0 0 1-12 0C6 10 9 7 12 3Z" />
  </Base>
);

export const OlaIcono = (props: IconProps): React.JSX.Element => (
  <Base {...props}>
    <Path d="M3 9c2.5-2 5-2 7.5 0s5 2 7.5 0 3-1.5 3-1.5" />
    <Path d="M3 14c2.5-2 5-2 7.5 0s5 2 7.5 0 3-1.5 3-1.5" />
    <Path d="M3 19c2.5-2 5-2 7.5 0s5 2 7.5 0 3-1.5 3-1.5" />
  </Base>
);

export const SubeIcono = (props: IconProps): React.JSX.Element => (
  <Base {...props}>
    <Path d="M12 19V5M6 11l6-6 6 6" />
  </Base>
);

export const BajaIcono = (props: IconProps): React.JSX.Element => (
  <Base {...props}>
    <Path d="M12 5v14M6 13l6 6 6-6" />
  </Base>
);

export const UbicacionIcono = (props: IconProps): React.JSX.Element => (
  <Base {...props}>
    <Circle cx="12" cy="12" r="3.5" />
    <Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
    <Circle cx="12" cy="12" r="7.5" />
  </Base>
);

export const CerrarIcono = (props: IconProps): React.JSX.Element => (
  <Base {...props}>
    <Path d="M6 6l12 12M18 6 6 18" />
  </Base>
);
