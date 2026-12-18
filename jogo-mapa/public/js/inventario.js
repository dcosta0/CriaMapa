/**
 * inventario.js — Inventário do jogador.
 *
 * Os itens ficam em um array de slots: [{ item: "madeira", qtd: 7 }, ...].
 * Cada slot guarda de 1 a MAX_POR_SLOT itens iguais; o inventário tem
 * SLOTS_INVENTARIO espaços no total.
 */

import { ITENS, SLOTS_INVENTARIO, MAX_POR_SLOT } from "./config.js";

const elInventario = document.getElementById("inventario");

/** O array de slots ocupados (os espaços vazios não são guardados). */
let slots = [];

/* ============================ ALTERAR O INVENTÁRIO ============================ */

/** Esvazia o inventário (ao entrar em uma nova partida). */
export function limparInventario() {
  slots = [];
  renderizarInventario();
}

/**
 * Adiciona itens: primeiro completa os slots já existentes do mesmo item
 * (até MAX_POR_SLOT) e depois abre slots novos enquanto houver espaço.
 * @returns {number} quantos itens NÃO couberam (0 = tudo guardado)
 */
export function adicionarItem(item, quantidade) {
  let restante = quantidade;

  for (const slot of slots) {
    if (restante <= 0) break;
    if (slot.item === item && slot.qtd < MAX_POR_SLOT) {
      const cabe = Math.min(MAX_POR_SLOT - slot.qtd, restante);
      slot.qtd += cabe;
      restante -= cabe;
    }
  }

  while (restante > 0 && slots.length < SLOTS_INVENTARIO) {
    const qtd = Math.min(MAX_POR_SLOT, restante);
    slots.push({ item, qtd });
    restante -= qtd;
  }

  renderizarInventario();
  return restante;
}

/* ================================== CONSULTA ================================== */

/** Total de um item somando todos os slots. */
export function contarItem(item) {
  return slots.filter((s) => s.item === item).reduce((total, s) => total + s.qtd, 0);
}

/* ================================ RENDERIZAÇÃO ================================ */

/** Desenha todos os espaços do inventário (ocupados e vazios). */
export function renderizarInventario() {
  const elementos = [];

  for (let i = 0; i < SLOTS_INVENTARIO; i++) {
    const slot = slots[i];
    const elSlot = document.createElement("div");
    elSlot.classList.add("slot");

    if (slot) {
      const info = ITENS[slot.item];
      elSlot.classList.add("cheio");
      elSlot.title = `${info.nome} × ${slot.qtd}`;
      elSlot.textContent = info.icone;

      const elQtd = document.createElement("span");
      elQtd.classList.add("qtd");
      elQtd.textContent = slot.qtd;
      elSlot.appendChild(elQtd);
    }

    elementos.push(elSlot);
  }

  elInventario.replaceChildren(...elementos);
}
