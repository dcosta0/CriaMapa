/**
 * util.js — Funções pequenas e genéricas.
 */

/** Sorteia um número inteiro entre `min` e `max` (ambos inclusos). */
export function sortearInteiro(min, max) {
  min = Math.ceil(min);
  max = Math.floor(max);
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
