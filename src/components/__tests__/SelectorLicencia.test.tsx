// Compartir publica la foto: el selector tiene que proponer CC BY, dejar
// elegir otra y no marcar el permiso de entrenamiento por su cuenta.
import React from 'react';
import {act, create, type ReactTestRenderer} from 'react-test-renderer';
import {Switch, Text} from 'react-native';
import {SelectorLicencia} from '../SelectorLicencia';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, bottom: 0, left: 0, right: 0}),
}));

const montar = (onConfirmar: jest.Mock): ReactTestRenderer => {
  let arbol!: ReactTestRenderer;
  act(() => {
    arbol = create(
      <SelectorLicencia
        enviando={false}
        onCancelar={jest.fn()}
        onConfirmar={onConfirmar}
        visible
      />,
    );
  });
  return arbol;
};

const boton = (arbol: ReactTestRenderer, texto: string) =>
  arbol.root.find(
    nodo =>
      typeof nodo.props.onPress === 'function' &&
      nodo.findAllByType(Text).some(t => String(t.props.children).includes(texto)),
  );

describe('SelectorLicencia', () => {
  it('propone CC BY y sin permiso de entrenamiento', () => {
    const onConfirmar = jest.fn();
    const arbol = montar(onConfirmar);

    act(() => boton(arbol, 'Compartir').props.onPress());

    expect(onConfirmar).toHaveBeenCalledWith({
      foto_licencia: 'cc-by',
      permite_entrenamiento: false,
    });
    act(() => arbol.unmount());
  });

  it('envía la licencia y el permiso elegidos, y avisa si no sirve para el catálogo', () => {
    const onConfirmar = jest.fn();
    const arbol = montar(onConfirmar);

    act(() => boton(arbol, 'Todos los derechos reservados').props.onPress());
    act(() => arbol.root.findByType(Switch).props.onValueChange(true));

    const textos = arbol.root.findAllByType(Text).map(t => String(t.props.children));
    expect(textos.some(t => t.includes('no podrá usarse en las fichas'))).toBe(true);

    act(() => boton(arbol, 'Compartir').props.onPress());
    expect(onConfirmar).toHaveBeenCalledWith({
      foto_licencia: 'todos-los-derechos-reservados',
      permite_entrenamiento: true,
    });
    act(() => arbol.unmount());
  });

  // Un encuentro ya compartido abre con su licencia actual: lo que la persona
  // eligió no se cambia sin que lo toque.
  it('en modo cambiar parte de la licencia actual y avisa que vale desde ahora', () => {
    const onConfirmar = jest.fn();
    let arbol!: ReactTestRenderer;
    act(() => {
      arbol = create(
        <SelectorLicencia
          enviando={false}
          inicial={{foto_licencia: 'cc-by-nc', permite_entrenamiento: true}}
          modo="cambiar"
          onCancelar={jest.fn()}
          onConfirmar={onConfirmar}
          visible
        />,
      );
    });

    const textos = arbol.root.findAllByType(Text).map(t => String(t.props.children));
    expect(textos.some(t => t.includes('El cambio vale desde ahora'))).toBe(true);

    act(() => boton(arbol, 'Guardar').props.onPress());
    expect(onConfirmar).toHaveBeenCalledWith({
      foto_licencia: 'cc-by-nc',
      permite_entrenamiento: true,
    });
    act(() => arbol.unmount());
  });
});
