import assert from "node:assert/strict";
import test from "node:test";
import { appointmentStatusLabel, campaignStatusLabel, paymentStatusLabel } from "./status-labels.ts";

test("estados de pago en español legible", () => {
  assert.equal(paymentStatusLabel("PENDIENTE"), "Pendiente");
  assert.equal(paymentStatusLabel("RECIBIDO"), "Recibido");
  assert.equal(paymentStatusLabel("CANCELADO"), "Cancelado");
  assert.equal(paymentStatusLabel("VENCIDO"), "Vencido");
});

test("un estado de pago desconocido se muestra tal cual, sin inventar", () => {
  assert.equal(paymentStatusLabel("OTRO"), "OTRO");
});

test("estados de campaña en español legible", () => {
  assert.equal(campaignStatusLabel("DRAFT"), "Borrador");
  assert.equal(campaignStatusLabel("SENDING"), "Enviando");
  // Mismo nombre que la pantalla de campañas.
  assert.equal(campaignStatusLabel("COMPLETED"), "Completada");
  assert.equal(campaignStatusLabel("X"), "X");
});

test("estados de cita con los nombres que ya usa la pantalla de citas", () => {
  assert.equal(appointmentStatusLabel("CONFIRMED"), "Confirmada");
  assert.equal(appointmentStatusLabel("COMPLETED"), "Completada");
  assert.equal(appointmentStatusLabel("CANCELLED"), "Cancelada");
  assert.equal(appointmentStatusLabel("PENDING"), "PENDING");
});
