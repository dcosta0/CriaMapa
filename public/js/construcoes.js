/**
 * construcoes.js — Lógica do cliente para fabricar, construir, melhorar e destruir.
 *
 * Materiais: saem primeiro do inventário do jogador e depois do armazenamento da casa
 * (veja MATERIAIS_DA_CASA_A_DISTANCIA em config.js). Ferramentas contam só no inventário
 * do jogador.
 *
 * Construir, melhorar e destruir dependem do servidor (ele valida o mundo). O fluxo é:
 *   1. o cliente checa os materiais e envia o pedido;
 *   2. enquanto espera a resposta, os botões ficam travados (`estaAguardando`);
 *   3. em "acao_ok" o cliente cobra os materiais e aplica o efeito;
 *      em "acao_negada" só mostra o motivo, sem gastar nada.
 *
 * Organização do arquivo:
 *   1. Materiais (contar, faltar, pagar)   4. Construir
 *   2. Pedidos ao servidor                  5. Melhorar e destruir
 *   3. Fabricar itens
 */

import {
  CONSTRUCOES, RECEITAS_ITENS, ITENS, BIOMAS_SEM_CONSTRUCAO, MATERIAIS_DA_CASA_A_DISTANCIA
} from "./config.js";
import { obterBlocoAtual, obterMeuId, obterMinhaCasa, obterConstrucaoNaPosicao } from "./jogo.js";
import {
  inventarioJogador, obterArmazenamento, criarArmazenamento, removerArmazenamento
} from "./inventario.js";
import { registrarConstrucao, registrarMelhoria } from "./habilidades.js";
import { mostrarToast } from "./ui.js";

/* ================================ 1. MATERIAIS ================================ */

/** De onde os materiais podem sair, em ordem: jogador primeiro, casa depois. */
function fontesDeMateriais(bloco) {
  const fontes = [inventarioJogador];
  const casa = obterMinhaCasa();
  const estaNaCasa = bloco?.construcao?.id === casa?.id;

  if (casa && (MATERIAIS_DA_CASA_A_DISTANCIA || estaNaCasa)) {
    const armazenamento = obterArmazenamento(casa.id);
    if (armazenamento) fontes.push(armazenamento);
  }
  return fontes;
}

export function contarMaterial(item, bloco) {
  return fontesDeMateriais(bloco).reduce((total, fonte) => total + fonte.contar(item), 0);
}

/** Lista o que falta para pagar um custo: [{ item, falta }] (vazia = dá para pagar). */
export function calcularFalta(custo, bloco) {
  return Object.entries(custo)
    .map(([item, qtd]) => ({ item, falta: qtd - contarMaterial(item, bloco) }))
    .filter((f) => f.falta > 0);
}

/** Retira o custo dos inventários (jogador primeiro, casa depois). */
function pagar(custo, bloco) {
  const fontes = fontesDeMateriais(bloco);
  for (const [item, qtd] of Object.entries(custo)) {
    let restante = qtd;
    for (const fonte of fontes) {
      const retirar = Math.min(restante, fonte.contar(item));
      if (retirar > 0) {
        fonte.remover(item, retirar);
        restante -= retirar;
      }
      if (restante <= 0) break;
    }
  }
}

/** Texto como "6 🪵 Madeira, 4 🪨 Pedra" a partir de { madeira: 6, pedra: 4 }. */
export function formatarItens(itens) {
  return Object.entries(itens)
    .map(([item, qtd]) => `${qtd} ${ITENS[item].icone} ${ITENS[item].nome}`)
    .join(", ");
}

function formatarFalta(falta) {
  return falta.map((f) => `${f.falta} ${ITENS[f.item].icone} ${ITENS[f.item].nome}`).join(", ");
}

/* ========================== 2. PEDIDOS AO SERVIDOR ========================== */

let enviarAoServidor = () => {};
let aoAtualizar = () => {};
let pendente = null; // { aoConfirmar } enquanto espera a resposta

/**
 * @param {object} opcoes
 * @param {(msg: object) => void} opcoes.enviar  envia uma mensagem ao servidor
 * @param {() => void} opcoes.aoAtualizar        redesenha os painéis quando o estado de espera muda
 */
export function inicializarConstrucoes({ enviar, aoAtualizar: callback }) {
  enviarAoServidor = enviar;
  aoAtualizar = callback;
}

/** true enquanto um pedido ao servidor não foi respondido. */
export function estaAguardando() {
  return pendente !== null;
}

export function reiniciarPendencias() {
  pendente = null;
}

function solicitar(mensagem, aoConfirmar) {
  if (pendente) return;
  pendente = { aoConfirmar };
  enviarAoServidor(mensagem);
  aoAtualizar();
}

/** Chamado pelo main.js quando chega "acao_ok" ou "acao_negada". */
export function tratarResultado(ok, motivo) {
  const atual = pendente;
  pendente = null;
  if (!atual) return;

  if (ok) {
    atual.aoConfirmar();
  } else {
    mostrarToast(`⚠️ ${motivo || "O servidor negou a ação."}`);
  }
  aoAtualizar();
}

/* ============================== 3. FABRICAR ITENS ============================== */

/** Motivo pelo qual NÃO dá para fabricar agora (ou null se dá). */
export function motivoBloqueioFabricar(id, bloco) {
  const receita = RECEITAS_ITENS[id];
  if (receita.unico && inventarioJogador.contar(receita.item) > 0) return "Você já possui este item.";

  const falta = calcularFalta(receita.custo, bloco);
  if (falta.length) return `Faltam: ${formatarFalta(falta)}`;

  if (!inventarioJogador.cabe(receita.item, 1)) return "Inventário cheio.";
  return null;
}

/** Fabrica o item (acontece só no cliente: não depende do servidor). */
export function fabricar(id) {
  const bloco = obterBlocoAtual();
  const motivo = motivoBloqueioFabricar(id, bloco);
  if (motivo) return mostrarToast(`🔒 ${motivo}`);

  const receita = RECEITAS_ITENS[id];
  pagar(receita.custo, bloco);
  inventarioJogador.adicionar(receita.item, 1);
  mostrarToast(`🔨 ${ITENS[receita.item].nome} fabricado!`);
}

/* ================================= 4. CONSTRUIR ================================= */

/**
 * O que a construção vai custar agora: se o jogador tiver a construção guardada
 * (uma que ele destruiu antes), gasta 1 desse item; senão, gasta os materiais.
 */
export function planoDeConstrucao(tipo, bloco) {
  const def = CONSTRUCOES[tipo];
  if (def.item && contarMaterial(def.item, bloco) > 0) {
    return { custo: { [def.item]: 1 }, usaItemGuardado: true };
  }
  return { custo: def.custo, usaItemGuardado: false };
}

/** Motivo pelo qual NÃO dá para construir `tipo` no bloco atual (ou null se dá). */
export function motivoBloqueioConstruir(tipo, bloco) {
  if (bloco.construcao) return "Já existe uma construção neste bloco.";
  if (bloco.conteudo !== "nada") return "Só é possível construir em blocos com 'nada'.";
  if (BIOMAS_SEM_CONSTRUCAO.includes(bloco.bioma)) return "Não é possível construir na água.";

  const falta = calcularFalta(planoDeConstrucao(tipo, bloco).custo, bloco);
  if (falta.length) return `Faltam: ${formatarFalta(falta)}`;
  return null;
}

export function construir(tipo) {
  const bloco = obterBlocoAtual();
  const motivo = motivoBloqueioConstruir(tipo, bloco);
  if (motivo) return mostrarToast(`🔒 ${motivo}`);

  const def = CONSTRUCOES[tipo];
  const plano = planoDeConstrucao(tipo, bloco);
  const { x, y } = bloco;

  solicitar({ tipo: "construir", construcao: tipo }, () => {
    pagar(plano.custo, bloco);
    const nova = obterConstrucaoNaPosicao(x, y);
    if (nova) criarArmazenamento(nova.id, def.niveis[0].slots);
    registrarConstrucao();
    mostrarToast(`${def.icone} ${def.nome} construído!`);
  });
}

/* ========================== 5. MELHORAR E DESTRUIR ========================== */

/** Motivo pelo qual NÃO dá para melhorar a construção do bloco atual (ou null se dá). */
export function motivoBloqueioMelhorar(bloco) {
  const proximo = CONSTRUCOES[bloco.construcao.tipo].niveis[bloco.construcao.nivel];
  if (!proximo) return "Nível máximo atingido.";

  const falta = calcularFalta(proximo.custo, bloco);
  if (falta.length) return `Faltam: ${formatarFalta(falta)}`;
  return null;
}

export function melhorar() {
  const bloco = obterBlocoAtual();
  const construcao = bloco?.construcao;
  if (!construcao || construcao.donoId !== obterMeuId()) return;

  const motivo = motivoBloqueioMelhorar(bloco);
  if (motivo) return mostrarToast(`🔒 ${motivo}`);

  const def = CONSTRUCOES[construcao.tipo];
  const proximo = def.niveis[construcao.nivel];

  solicitar({ tipo: "melhorar" }, () => {
    pagar(proximo.custo, bloco);
    obterArmazenamento(construcao.id)?.ampliar(proximo.slots);
    registrarMelhoria();
    mostrarToast(`⬆️ ${def.nome} agora no nível ${construcao.nivel + 1}!`);
  });
}

/**
 * Motivo pelo qual NÃO dá para destruir (ou null se dá). Para não perder itens, o
 * armazenamento precisa estar vazio e o inventário precisa ter espaço para a construção.
 */
export function motivoBloqueioDestruir(bloco) {
  const construcao = bloco.construcao;
  const def = CONSTRUCOES[construcao.tipo];
  if (!def.destruivel) return "Esta construção não pode ser destruída.";

  const armazenamento = obterArmazenamento(construcao.id);
  if (armazenamento && !armazenamento.estaVazio()) return "Esvazie o armazenamento antes de destruir.";
  if (def.item && !inventarioJogador.cabe(def.item, 1)) return "Inventário sem espaço para guardar a construção.";
  return null;
}

/** Destrói a construção: ela volta ao inventário no nível básico (melhorias são perdidas). */
export function destruir() {
  const bloco = obterBlocoAtual();
  const construcao = bloco?.construcao;
  if (!construcao || construcao.donoId !== obterMeuId()) return;

  const motivo = motivoBloqueioDestruir(bloco);
  if (motivo) return mostrarToast(`🔒 ${motivo}`);

  const def = CONSTRUCOES[construcao.tipo];

  solicitar({ tipo: "destruir" }, () => {
    removerArmazenamento(construcao.id);
    if (def.item) inventarioJogador.adicionar(def.item, 1);
    mostrarToast(`💥 ${def.nome} destruído e guardado no inventário.`);
  });
}
