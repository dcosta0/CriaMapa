/**
 * armazenamento.js — Painel de armazenamento da casa/baú onde o jogador está.
 *
 * Só aparece quando o jogador está em cima de uma construção PRÓPRIA que guarda itens.
 * Clicar num item do armazenamento o leva para o inventário; clicar num item do
 * inventário o leva para o armazenamento (o slot inteiro é movido).
 */

import { CONSTRUCOES } from "./config.js";
import { inventarioJogador, obterArmazenamento, desenharSlots, definirAoClicarSlot } from "./inventario.js";
import { obterBlocoAtual, obterMeuId } from "./jogo.js";
import { estaAguardando } from "./construcoes.js";
import { mostrarToast } from "./ui.js";

const elAba = document.getElementById("abaArmazenamento");
const elTitulo = document.getElementById("armazenamentoTitulo");
const elSlots = document.getElementById("armazenamento");

/** Move o slot `indice` de `origem` para `destino`, avisando se não coube. */
function transferir(origem, destino, indice) {
  if (estaAguardando()) return;
  if (origem.transferirSlot(indice, destino) === 0) {
    mostrarToast("📭 Sem espaço no destino.");
  }
}

/** Mostra ou esconde o painel conforme o bloco atual e redesenha os espaços. */
export function atualizarArmazenamento() {
  const bloco = obterBlocoAtual();
  const construcao = bloco?.construcao;
  const inventario =
    construcao && construcao.donoId === obterMeuId() ? obterArmazenamento(construcao.id) : null;

  if (!inventario) {
    elAba.hidden = true;
    definirAoClicarSlot(null);
    return;
  }

  const def = CONSTRUCOES[construcao.tipo];
  elAba.hidden = false;
  elTitulo.textContent =
    `${def.icone} Armazenamento — ${def.nome} (nível ${construcao.nivel}) · ` +
    `${inventario.slots.length}/${inventario.capacidade} espaços`;

  desenharSlots(elSlots, inventario, (indice) => transferir(inventario, inventarioJogador, indice));
  definirAoClicarSlot((indice) => transferir(inventarioJogador, inventario, indice));
}
