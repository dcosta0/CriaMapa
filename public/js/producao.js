/**
 * producao.js — Produção automática das construções do jogador (pedreira, plantação) e
 * funcionamento do aterro sanitário.
 *
 * Cada construção com `producao` em CONSTRUCOES gera itens a cada `intervaloSeg` segundos
 * (depende do nível) no armazenamento dela (2 espaços):
 *   • pedreira → 10% poeira; nos outros 90% sorteia pedra, carvão, cobre, ferro, pedra rara
 *     ou joia rara conforme a tabela de pesos
 *   • plantação → 3 a 6 frutas por vez
<<<<<<< HEAD
 *   • fazenda → 1 carne, 1–2 frutas, 1–2 madeiras ou 1 cavalo (24,75% cada); no 1% restante, 1–2 peixes
=======
 *   • fazenda → 1 carne, 1–2 frutas ou 1–2 madeiras (33% cada); no 1% restante, 1–2 peixes
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
 * Se o armazenamento estiver cheio, espera o próximo ciclo e tenta de novo. A exceção é a
 * POEIRA da pedreira: se os espaços fixos estiverem cheios, abre-se 1 espaço TEMPORÁRIO só
 * para ela, que some quando o jogador coleta a poeira.
 *
 * Aterro: a cada `aterro.intervaloSeg` segundos apaga tudo o que está guardado nele e avisa
 * quantos pontos isso rendeu (2 por unidade, exceto gelo e areia).
 *
 * O armazenamento fica no cliente do dono, então tudo roda aqui. O cálculo usa o relógio
 * (não "1 tick = 1 item"), então abas em segundo plano recuperam o atraso.
 */

import { CONSTRUCOES } from "./config.js";
import { sortearInteiro } from "./util.js";
import { estaAtivo, obterConstrucoes, obterMeuId } from "./jogo.js";
import { obterArmazenamento } from "./inventario.js";
import { producaoAtiva, slotsDaConstrucao, melhoriasAplicadas, pontosPorUnidadeNoAterro } from "./regras.js";
import { verificarTransporte } from "./transporte.js";

const LIMITE_DE_RECUPERACAO = 60; // máximo de itens recuperados de uma vez (aba muito tempo parada)

/** id da construção → instante (ms) do próximo ciclo (produção ou limpeza do aterro) */
const proximoCiclo = new Map();
let temporizador = null;

/** Função chamada quando o aterro destrói itens: (idConstrucao, pontos, unidades) => void */
let aoDestruirNoAterro = () => {};

export function ouvirAterro(funcao) {
  aoDestruirNoAterro = funcao;
}

/** Liga a produção (chamar ao entrar na partida). */
export function iniciarProducao() {
  pararProducao();
  temporizador = setInterval(() => produzir(), 1000);
}

/** Desliga a produção (ao sair da partida). */
export function pararProducao() {
  clearInterval(temporizador);
  temporizador = null;
  proximoCiclo.clear();
}

/** Segundos até o próximo ciclo da construção (ou null se ainda não começou a contar). */
export function segundosParaProxima(idConstrucao, agora = Date.now()) {
  const alvo = proximoCiclo.get(idConstrucao);
  return alvo === undefined ? null : Math.max(0, Math.ceil((alvo - agora) / 1000));
}

/* ================================ PRODUÇÃO ================================ */

/** Sorteia uma linha de uma tabela de pesos [{ item, peso, min?, max? }]. */
function sortearDaTabela(tabela) {
  const total = tabela.reduce((soma, linha) => soma + linha.peso, 0);
  let ponto = Math.random() * total;
  for (const linha of tabela) {
    ponto -= linha.peso;
    if (ponto < 0) return linha;
  }
  return tabela[tabela.length - 1];
}

/** O que a construção produz neste ciclo: { item, qtd } (a quantidade é sorteada entre min e max). */
export function sortearProducao(producao) {
  if (!producao.tabela) return { item: producao.item, qtd: sortearInteiro(producao.min ?? 1, producao.max ?? 1) };
  if (producao.chancePoeira && Math.random() < producao.chancePoeira) return { item: "poeira", qtd: 1 };

  const { item, min = 1, max = 1 } = sortearDaTabela(producao.tabela);
  return { item, qtd: sortearInteiro(min, max) };
}

/**
 * Remove o espaço temporário da poeira quando ele não é mais necessário: sobrou espaço nos
 * espaços fixos (ou seja, o jogador coletou algo). `construcao` dá o nível; `armazenamento`
 * é o Inventario dela.
 */
export function normalizarEspacoTemporario(construcao, armazenamento) {
  const fixos = slotsDaConstrucao(construcao);
  if (armazenamento.capacidade > fixos && armazenamento.slots.length <= fixos) {
    armazenamento.capacidade = fixos;
  }
}

/** Produz o que estiver atrasado em uma construção com `producao`. */
function produzirConstrucao(construcao, producaoDaConstrucao, agora) {
  const armazenamento = obterArmazenamento(construcao.id);
  if (!armazenamento) return;
  normalizarEspacoTemporario(construcao, armazenamento);

  const { producao, intervaloSeg } = producaoDaConstrucao;
  const fixos = slotsDaConstrucao(construcao);
  const intervalo = intervaloSeg * 1000;

  // Primeiro contato começa um ciclo novo; melhorar encurta o ciclo em andamento
  let alvo = Math.min(proximoCiclo.get(construcao.id) ?? agora + intervalo, agora + intervalo);

  for (let i = 0; agora >= alvo && i < LIMITE_DE_RECUPERACAO; i++) {
<<<<<<< HEAD
    const { item, qtd } = sortearProducao(producao);
=======
    const { item, qtd } = sortearProducao(def.producao);
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972

    // Poeira nunca é perdida: se os espaços fixos estão cheios, abre um temporário
    if (item === "poeira" && !armazenamento.cabe(item, 1)) {
      armazenamento.capacidade = fixos + 1;
    }

    if (armazenamento.cabe(item, 1)) {
      armazenamento.adicionar(item, qtd); // o que não couber se perde
      alvo += intervalo;
    } else {
      alvo = agora + intervalo; // cheio: tenta de novo no próximo ciclo
    }
  }

  proximoCiclo.set(construcao.id, alvo);
}

/* ================================== ATERRO ================================== */

/**
 * Apaga, recursivamente, todos os itens guardados: remove o primeiro espaço, soma os pontos
 * e se chama de novo; para quando não sobra nenhum item. Devolve { pontos, unidades }.
 */
export function esvaziarAterro(armazenamento, construcao) {
  const slot = armazenamento.slots[0];
  if (!slot) return { pontos: 0, unidades: 0 };

  const { item, qtd } = slot;
  armazenamento.remover(item, qtd);
  const pontos = qtd * pontosPorUnidadeNoAterro(construcao, item); // a "Reciclagem" valoriza itens raros

  const resto = esvaziarAterro(armazenamento, construcao);
  return { pontos: pontos + resto.pontos, unidades: qtd + resto.unidades };
}

/** Quando chega a hora, limpa o aterro e avisa quantos pontos rendeu. */
function limparAterro(construcao, def, agora) {
  const armazenamento = obterArmazenamento(construcao.id);
  if (!armazenamento) return;

  const intervalo = def.aterro.intervaloSeg * 1000;
  const alvo = proximoCiclo.get(construcao.id) ?? agora + intervalo;
  if (agora < alvo) return proximoCiclo.set(construcao.id, alvo);

  proximoCiclo.set(construcao.id, agora + intervalo);
  const { pontos, unidades } = esvaziarAterro(armazenamento, construcao);
  if (unidades > 0) aoDestruirNoAterro(construcao.id, pontos, unidades);
}

/* ================================== LOOP ================================== */

/**
 * Processa todas as construções do jogador. `agora` pode ser informado (útil em testes).
 */
export function produzir(agora = Date.now()) {
  if (!estaAtivo()) return;

  for (const construcao of obterConstrucoes(obterMeuId())) {
    if (construcao.danificada) continue; // terremoto: não produz nem transporta até ser consertada
    const def = CONSTRUCOES[construcao.tipo];
    const producao = producaoAtiva(construcao);
    if (producao) produzirConstrucao(construcao, producao, agora);
    else if (def.aterro) limparAterro(construcao, def, agora);

    // Melhorias de transporte (descarte da pedreira, destino da fazenda): a montaria parte a cada 1 min
    const transporte = melhoriasAplicadas(construcao).find((m) => m.transporte);
    if (transporte) verificarTransporte(construcao, transporte, agora);
  }
}
