import { isValidSpanishDni } from './dni.util';

describe('isValidSpanishDni', () => {
  it('accepts a DNI with a matching control letter', () => {
    expect(isValidSpanishDni('12345678Z')).toBe(true);
    expect(isValidSpanishDni(' 12345678z ')).toBe(true);
  });

  it('rejects invalid numbers, lengths, and control letters', () => {
    expect(isValidSpanishDni('12345678A')).toBe(false);
    expect(isValidSpanishDni('1234567Z')).toBe(false);
    expect(isValidSpanishDni('abcdefgh')).toBe(false);
  });
});
