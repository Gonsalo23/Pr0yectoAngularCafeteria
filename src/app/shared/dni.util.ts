const DNI_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';

export function isValidSpanishDni(value: string): boolean {
  const dni = value.trim().toUpperCase();
  const match = /^(\d{8})([A-Z])$/.exec(dni);
  if (!match) return false;

  const number = Number(match[1]);
  return DNI_LETTERS[number % DNI_LETTERS.length] === match[2];
}
