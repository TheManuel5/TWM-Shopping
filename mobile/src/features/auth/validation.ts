export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const phonePattern = /^\+?[0-9 ()-]{8,18}$/;

export function cleanRut(value: string): string {
  const cleaned = value.replace(/[^0-9kK]/g, '').toUpperCase();
  const digits = cleaned.replace(/K/g, '');
  const validK = cleaned.endsWith('K') && digits.length >= 7 && digits.length <= 8;
  return validK ? `${digits}K` : digits.slice(0, 9);
}

export function formatRut(value: string): string {
  const cleaned = cleanRut(value);
  if (cleaned.length <= 1) return cleaned;
  if (cleaned.length <= 7) {
    return cleaned.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  return `${body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${dv}`;
}

export function normalizeRut(value: string): string {
  const cleaned = cleanRut(value);
  if (cleaned.length < 2) return cleaned;
  return `${cleaned.slice(0, -1)}-${cleaned.slice(-1)}`;
}

export function isValidRut(value: string): boolean {
  const cleaned = cleanRut(value);
  if (cleaned.length < 8 || cleaned.length > 9) return false;
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  if (!/^\d+$/.test(body)) return false;

  let sum = 0;
  let multiplier = 2;
  for (let i = body.length - 1; i >= 0; i -= 1) {
    sum += Number(body[i]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  const remainder = 11 - (sum % 11);
  const expected = remainder === 11 ? '0' : remainder === 10 ? 'K' : String(remainder);
  return dv === expected;
}

export function limitChileanPhone(value: string): string {
  const trimmed = value.trimStart();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '').slice(0, 11);
  if (!digits && !hasPlus) return '';
  return hasPlus ? `+${digits}` : digits;
}

export function isValidBirthDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1940 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return false;
  }
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return parsed.getTime() <= todayUtc;
}

export interface LoginValues {
  rut: string;
  password: string;
}

export function validateLogin(values: LoginValues): Partial<Record<keyof LoginValues, string>> {
  const errors: Partial<Record<keyof LoginValues, string>> = {};
  if (!values.rut.trim()) {
    errors.rut = 'Ingresa tu RUT.';
  } else if (!isValidRut(values.rut)) {
    errors.rut = 'Ingresa un RUT válido.';
  }
  if (!values.password) {
    errors.password = 'Ingresa tu contraseña.';
  } else if (values.password.length < 6) {
    errors.password = 'La contraseña debe tener al menos 6 caracteres.';
  }
  return errors;
}

export interface RegisterValues {
  rol: 'cliente' | 'vendedor';
  nombre: string;
  email: string;
  password: string;
  rut: string;
  telefono: string;
  fechaNacimiento: string;
  communeId: number | null;
  street: string;
  streetNumber: string;
}

export function validateRegisterStep1(
  values: Pick<RegisterValues, 'rol' | 'nombre' | 'email' | 'password'>,
): Partial<Record<'rol' | 'nombre' | 'email' | 'password', string>> {
  const errors: Partial<Record<'rol' | 'nombre' | 'email' | 'password', string>> = {};
  if (values.rol !== 'cliente' && values.rol !== 'vendedor') {
    errors.rol = 'Selecciona si quieres comprar o vender.';
  }
  if (values.nombre.trim().length < 3) {
    errors.nombre = 'Ingresa tu nombre completo (mínimo 3 caracteres).';
  }
  if (!emailPattern.test(values.email.trim())) {
    errors.email = 'Ingresa un correo electrónico válido.';
  }
  if (values.password.length < 8 || values.password.length > 72) {
    errors.password = 'La contraseña debe tener entre 8 y 72 caracteres.';
  }
  return errors;
}

export function validateRegisterStep2(
  values: Pick<RegisterValues, 'rut' | 'telefono' | 'fechaNacimiento'>,
): Partial<Record<'rut' | 'telefono' | 'fechaNacimiento', string>> {
  const errors: Partial<Record<'rut' | 'telefono' | 'fechaNacimiento', string>> = {};
  if (!values.rut.trim()) {
    errors.rut = 'Ingresa tu RUT.';
  } else if (!isValidRut(values.rut)) {
    errors.rut = 'El RUT ingresado no es válido.';
  }
  if (!phonePattern.test(values.telefono.trim())) {
    errors.telefono = 'Ingresa un teléfono válido (8 a 18 caracteres).';
  }
  if (!isValidBirthDate(values.fechaNacimiento)) {
    errors.fechaNacimiento = 'Usa el formato AAAA-MM-DD (desde 1940 hasta hoy).';
  }
  return errors;
}

export function validateRegisterStep3(
  values: Pick<RegisterValues, 'communeId' | 'street' | 'streetNumber'>,
): Partial<Record<'communeId' | 'street' | 'streetNumber', string>> {
  const errors: Partial<Record<'communeId' | 'street' | 'streetNumber', string>> = {};
  if (!values.communeId || values.communeId <= 0) {
    errors.communeId = 'Selecciona una comuna de despacho.';
  }
  if (values.street.trim().length < 3) {
    errors.street = 'Ingresa la calle (mínimo 3 caracteres).';
  }
  const num = Number(values.streetNumber.trim());
  if (!Number.isInteger(num) || num <= 0 || num > 999999) {
    errors.streetNumber = 'Ingresa un número de dirección válido.';
  }
  return errors;
}
