import { formatearDecimal, parseDecimal } from './decimal';

describe('parseDecimal', () => {
  it('acepta coma o punto como separador', () => {
    expect(parseDecimal('0,01')).toBe(0.01);
    expect(parseDecimal('0.01')).toBe(0.01);
  });

  it('acepta enteros', () => {
    expect(parseDecimal('1')).toBe(1);
  });

  it('acepta separador al inicio o al final', () => {
    expect(parseDecimal(',5')).toBe(0.5);
    expect(parseDecimal('.5')).toBe(0.5);
    expect(parseDecimal('5,')).toBe(5);
    expect(parseDecimal('5.')).toBe(5);
  });

  it('vacío → null', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('   ')).toBeNull();
  });

  it('ignora espacios al inicio y al final', () => {
    expect(parseDecimal(' 2,5 ')).toBe(2.5);
  });

  it('rechaza formatos inválidos → undefined', () => {
    for (const t of ['1.234,5', '1,2,3', '-1', 'abc', '1 000', '+1', '1e3', ',', '.']) {
      expect(parseDecimal(t)).withContext(t).toBeUndefined();
    }
  });

  it('respeta el máximo de decimales', () => {
    expect(parseDecimal('0,00001', 4)).toBeUndefined();
    expect(parseDecimal('0,0002')).toBe(0.0002);
    expect(parseDecimal('1,25', 2)).toBe(1.25);
    expect(parseDecimal('1,255', 2)).toBeUndefined();
  });
});

describe('formatearDecimal', () => {
  it('sin ceros sobrantes y con punto', () => {
    expect(formatearDecimal(0.1)).toBe('0.1');
    expect(formatearDecimal(0.0002)).toBe('0.0002');
    expect(formatearDecimal(1)).toBe('1');
    expect(formatearDecimal(10)).toBe('10');
    expect(formatearDecimal(100, 0)).toBe('100');
    expect(formatearDecimal(3.5, 2)).toBe('3.5');
  });

  it('null / NaN → ""', () => {
    expect(formatearDecimal(null)).toBe('');
    expect(formatearDecimal(NaN)).toBe('');
  });
});
