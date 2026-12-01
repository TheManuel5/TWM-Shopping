import test from "node:test";
import assert from "node:assert/strict";
import {
  formatRut,
  isValidBirthDate,
  isValidRut,
  limitChileanPhone,
  normalizeRut,
  validateLogin,
  validateRegisterStep1,
  validateRegisterStep2,
  validateRegisterStep3,
} from "../src/features/auth/validation.ts";

test("valida y formatea RUT chileno con dígito verificador numérico y K", () => {
  assert.equal(formatRut("123456785"), "12.345.678-5");
  assert.equal(normalizeRut("12.345.678-5"), "12345678-5");
  assert.equal(isValidRut("12.345.678-5"), true);
  assert.equal(isValidRut("11.111.111-1"), true);
  assert.equal(isValidRut("20000001-3"), true);
  assert.equal(isValidRut("12.345.678-9"), false);
  assert.equal(isValidRut("123"), false);
});

test("valida fecha de nacimiento y teléfono chileno", () => {
  assert.equal(isValidBirthDate("1995-03-14"), true);
  assert.equal(isValidBirthDate("1939-12-31"), true);
  assert.equal(isValidBirthDate("2099-01-01"), false);
  assert.equal(isValidBirthDate("14-03-1995"), false);
  assert.equal(limitChileanPhone("+56 9 1234-5678"), "+56912345678");
  assert.equal(limitChileanPhone("91234567899"), "912345678");
  assert.equal(
    validateRegisterStep2({
      rut: "20.000.001-3",
      telefono: "12345678",
      fechaNacimiento: "1995-03-14",
    }).telefono,
    "Ingresa un teléfono válido.",
  );
});

test("valida formulario de login", () => {
  assert.deepEqual(validateLogin({ rut: "", password: "" }), {
    rut: "Ingresa tu RUT.",
    password: "Ingresa tu contraseña.",
  });
  assert.deepEqual(validateLogin({ rut: "20.000.001-3", password: "secret12" }), {});
});

test("valida las tres etapas de registro", () => {
  assert.deepEqual(
    validateRegisterStep1({
      rol: "cliente",
      nombre: "Ana Rodríguez",
      email: "ana@shopping.cl",
      password: "Password123",
    }),
    {},
  );
  assert.deepEqual(
    validateRegisterStep2({
      rut: "20.000.001-3",
      telefono: "+56912345678",
      fechaNacimiento: "1995-03-14",
    }),
    {},
  );
  assert.deepEqual(
    validateRegisterStep3({
      communeId: 12,
      street: "Av. Manuel Rodríguez",
      streetNumber: "1234",
    }),
    {},
  );
  assert.equal(
    validateRegisterStep3({
      communeId: 12,
      street: "Calle",
      streetNumber: "1",
    }).street,
    undefined,
  );
  assert.equal(
    validateRegisterStep3({
      communeId: 12,
      street: "Av X",
      streetNumber: "1",
    }).street,
    "Ingresa una dirección más completa.",
  );
  assert.equal(
    validateRegisterStep3({
      communeId: 12,
      street: "Calle Uno",
      streetNumber: "1000000",
    }).streetNumber,
    "Ingresa un número de dirección válido.",
  );
});
