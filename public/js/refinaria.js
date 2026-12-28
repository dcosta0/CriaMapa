/**
 * refinaria.js — Estado e regras das refinarias do jogador.
 *
 * Cada refinaria tem 3 espaços (cada um é um Inventario de 1 slot) e uma barra de potência:
 *   • combustível — aceita só madeira (+1 potência) ou carvão (+4)
 *   • para cozinhar — aceita ferro, cobre, carne, pedra rara ou fruta
 *   • resultado — recebe o item cozido
 * (A melhoria "Potência premium" dobra a potência de cada unidade de combustível.)
 * Cozinhar custa 2 de potência e é instantâneo. Sempre que algo muda (item colocado, combustível
 * colocado, resultado retirado) a refinaria processa tudo o que for possível: se faltar potência,
 * queima 1 unidade de combustível por vez; se sobrar, cozinha na hora.
 * As regras (valores de potência, receitas) ficam em REFINARIA, em config.js.
 *
 * Como os outros inventários, isto vive no cliente do dono da construção.
 */

import { REFINARIA, MAX_POR_SLOT } from "./config.js";
import { Inventario } from "./inventario.js";
import { obterConstrucaoPorId } from "./jogo.js";
import { temMelhoria } from "./regras.js";

/** id da construção → { combustivel, entrada, saida, potencia } */
const refinarias = new Map();

export function criarRefinaria(idConstrucao) {
  refinarias.set(idConstrucao, {
    construcao: idConstrucao,
    combustivel: new Inventario(1),
    entrada: new Inventario(1),
    saida: new Inventario(1),
    potencia: 0
  });
}

export function obterRefinaria(idConstrucao) {
  return refinarias.get(idConstrucao) ?? null;
}

export function removerRefinaria(idConstrucao) {
  refinarias.delete(idConstrucao);
}

export function limparRefinarias() {
  refinarias.clear();
}

/** A refinaria está sem nenhum item (a potência guardada não conta)? */
export function refinariaVazia(refinaria) {
  return refinaria.combustivel.estaVazio() && refinaria.entrada.estaVazio() && refinaria.saida.estaVazio();
}

/** Qual espaço aceita este item? "combustivel", "entrada" ou null (a refinaria não aceita). */
export function espacoParaItem(item) {
  if (item in REFINARIA.combustivel) return "combustivel";
  if (item in REFINARIA.cozimentos) return "entrada";
  return null;
}

/**
 * Cozinha tudo o que for possível agora. Atualiza a potência ANTES de mexer nos inventários,
 * porque cada mudança de inventário redesenha a tela.
 */
export function processar(refinaria) {
  for (let i = 0; i < 200; i++) { // limite de segurança
    const entrada = refinaria.entrada.slots[0];
    const produto = entrada && REFINARIA.cozimentos[entrada.item];
    if (!produto) return;

    const saida = refinaria.saida.slots[0];
    if (saida && (saida.item !== produto || saida.qtd >= MAX_POR_SLOT)) return; // resultado ocupado

    if (refinaria.potencia < REFINARIA.custoPotencia) {
      const combustivel = refinaria.combustivel.slots[0];
      if (!combustivel) return; // sem potência e sem combustível
      // "Potência premium": madeira e carvão dão o dobro de potência
      const dobro = temMelhoria(obterConstrucaoPorId(refinaria.construcao), "potencia_premium") ? 2 : 1;
      refinaria.potencia += REFINARIA.combustivel[combustivel.item] * dobro;
      refinaria.combustivel.remover(combustivel.item, 1);
      continue;
    }

    refinaria.potencia -= REFINARIA.custoPotencia;
    refinaria.entrada.remover(entrada.item, 1);
    refinaria.saida.adicionar(produto, 1);
  }
}
