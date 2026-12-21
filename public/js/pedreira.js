/**
 * pedreira.js — Produção automática de pedra das pedreiras do jogador.
 *
 * Cada pedreira própria gera 1 pedra a cada `intervaloSeg` segundos no armazenamento dela
 * (2 espaços). Com chance `chanceRara` o item é uma pedra rara ou joia rara. Melhorar a
 * pedreira diminui o intervalo e aumenta a chance (ver CONSTRUCOES em config.js).
 * Se o armazenamento estiver cheio, ela espera o próximo ciclo e tenta de novo.
 *
 * O armazenamento fica no cliente do dono, então a produção roda aqui. O cálculo usa o
 * relógio (não "1 tick = 1 pedra"), então abas em segundo plano recuperam o atraso.
 */

import { CONSTRUCOES } from "./config.js";
import { sortearRaro } from "./regras.js";
import { estaAtivo, obterConstrucoes, obterMeuId } from "./jogo.js";
import { obterArmazenamento } from "./inventario.js";

const LIMITE_DE_RECUPERACAO = 60; // máximo de itens recuperados de uma vez (aba muito tempo parada)

/** id da pedreira → instante (ms) da próxima produção */
const proximaProducao = new Map();
let temporizador = null;

/** Liga a produção (chamar ao entrar na partida). */
export function iniciarPedreiras() {
  pararPedreiras();
  temporizador = setInterval(() => produzir(), 1000);
}

/** Desliga a produção (ao sair da partida). */
export function pararPedreiras() {
  clearInterval(temporizador);
  temporizador = null;
  proximaProducao.clear();
}

/** Segundos até a próxima pedra da pedreira (ou null se ainda não começou a contar). */
export function segundosParaProxima(idPedreira, agora = Date.now()) {
  const alvo = proximaProducao.get(idPedreira);
  return alvo === undefined ? null : Math.max(0, Math.ceil((alvo - agora) / 1000));
}

/** O que a pedreira produz: pedra comum ou, com a chance do nível, uma raridade. */
function sortearProducao(chanceRara) {
  return Math.random() < chanceRara ? sortearRaro() : "pedra";
}

/**
 * Produz o que estiver atrasado em todas as pedreiras do jogador.
 * `agora` pode ser informado (útil em testes).
 */
export function produzir(agora = Date.now()) {
  if (!estaAtivo()) return;

  for (const pedreira of obterConstrucoes(obterMeuId())) {
    if (pedreira.tipo !== "pedreira") continue;

    const armazenamento = obterArmazenamento(pedreira.id);
    if (!armazenamento) continue;

    const nivel = CONSTRUCOES.pedreira.niveis[pedreira.nivel - 1];
    const intervalo = nivel.intervaloSeg * 1000;

    // Primeiro contato começa um ciclo novo; melhorar encurta o ciclo em andamento
    let alvo = Math.min(proximaProducao.get(pedreira.id) ?? agora + intervalo, agora + intervalo);

    for (let i = 0; agora >= alvo && i < LIMITE_DE_RECUPERACAO; i++) {
      const item = sortearProducao(nivel.chanceRara);
      if (armazenamento.cabe(item, 1)) {
        armazenamento.adicionar(item, 1);
        alvo += intervalo;
      } else {
        alvo = agora + intervalo; // cheio: tenta de novo no próximo ciclo
      }
    }

    proximaProducao.set(pedreira.id, alvo);
  }
}
