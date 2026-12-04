import {LICENCIA_POR_DEFECTO, OPCIONES_LICENCIA, sirveParaCatalogo} from '../licencias';

describe('licencias de foto', () => {
  it('ofrece las cinco opciones del servidor, con CC BY por defecto', () => {
    expect(OPCIONES_LICENCIA.map(opcion => opcion.codigo)).toEqual([
      'cc-by',
      'cc-by-sa',
      'cc-by-nc',
      'cc0',
      'todos-los-derechos-reservados',
    ]);
    expect(LICENCIA_POR_DEFECTO).toBe('cc-by');
  });

  it('solo las abiertas sin NC pueden ir al catálogo (ADR #28)', () => {
    expect(sirveParaCatalogo('cc-by')).toBe(true);
    expect(sirveParaCatalogo('cc-by-sa')).toBe(true);
    expect(sirveParaCatalogo('cc0')).toBe(true);
    expect(sirveParaCatalogo('cc-by-nc')).toBe(false);
    expect(sirveParaCatalogo('todos-los-derechos-reservados')).toBe(false);
  });
});
