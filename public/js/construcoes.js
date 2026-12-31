/**
 * construcoes.js — Lógica do cliente para fabricar, colocar, melhorar e destruir construções
 * (e para pedir ao servidor as coletas que dependem do bloco).
 *
 * Fluxo das construções:
 *   1. Na CASA, o jogador FABRICA a construção (vira um item no inventário), gastando
 *      materiais do inventário e do armazenamento da casa.
 *   2. Em um bloco válido, ele COLOCA a construção (gasta o item). O servidor valida o terreno.
 *   3. Depois pode MELHORAR (gasta materiais, rende mais pontos) ou DESTRUIR (a construção
 *      volta ao inventário no nível básico; os pontos dela deixam de valer).
 *
 * Colocar, melhorar, destruir e coletar dependem do servidor:
 *   • o cliente confere o que pode e envia o pedido;
 *   • enquanto espera a resposta, os botões ficam travados (`estaAguardando`);
 *   • em "acao_ok" o cliente cobra o custo e aplica o efeito; em "acao_negada" só mostra
 *     o motivo, sem gastar nada.
 *
 * Organização do arquivo:
 *   1. Materiais (contar, faltar, pagar)   4. Colocar
 *   2. Pedidos ao servidor                  5. Melhorar e destruir
 *   3. Receitas e fabricação
 */

import {
  CONSTRUCOES, RECEITAS_ITENS, ITENS, MATERIAIS_DA_CASA_A_DISTANCIA
} from "./config.js";
import { pontosDaConstrucao, temMelhoria, slotsDaConstrucao } from "./regras.js";
import { transporteEmAndamento, cancelarTransportesDe } from "./transporte.js";
import {
  obterBlocoAtual, obterMeuId, obterMinhaCasa, obterConstrucaoNaPosicao, avaliarColocacao, obterConstrucoes
} from "./jogo.js";
import {
  inventarioJogador, obterArmazenamento, criarArmazenamento, removerArmazenamento
} from "./inventario.js";
import { criarRefinaria, obterRefinaria, removerRefinaria, refinariaVazia } from "./refinaria.js";
import { registrarConstrucao, registrarMelhoria, receitaLiberada } from "./habilidades.js";
import { saqueEmAndamento } from "./saque.js";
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

/**
 * Envia um pedido ao servidor e trava as ações até a resposta.
 * `aoConfirmar(resposta)` roda só se o servidor responder "acao_ok".
 */
export function solicitarAoServidor(mensagem, aoConfirmar) {
  if (pendente) return;
  pendente = { aoConfirmar };
  enviarAoServidor(mensagem);
  aoAtualizar();
}

/** Chamado pelo main.js quando chega "acao_ok" ou "acao_negada". */
export function tratarResultado(ok, motivo, resposta) {
  const atual = pendente;
  pendente = null;
  if (!atual) return;

  if (ok) {
    atual.aoConfirmar(resposta);
  } else {
    mostrarToast(`⚠️ ${motivo || "O servidor negou a ação."}`);
  }
  aoAtualizar();
}

/* ========================== 3. RECEITAS E FABRICAÇÃO ========================== */

/** Nível atual da casa do jogador. */
export function nivelDaCasa() {
  return obterMinhaCasa()?.nivel ?? 1;
}

/**
 * A receita aparece para o jogador? Precisa estar liberada na árvore de habilidades
 * E a casa precisa ter o nível exigido (melhorar a casa traz receitas novas).
 */
export function receitaDisponivel(id) {
  return receitaLiberada(id) && nivelDaCasa() >= (RECEITAS_ITENS[id].nivelCasa ?? 1);
}

/** Receitas que passam a aparecer quando a casa chega ao `nivel` (ex.: [“pedreira”, “porto”]). */
export function receitasDoNivelDaCasa(nivel) {
  return Object.entries(RECEITAS_ITENS)
    .filter(([, receita]) => receita.nivelCasa === nivel)
    .map(([id]) => id);
}

/** Motivo pelo qual NÃO dá para fabricar agora (ou null se dá). */
export function motivoBloqueioFabricar(id, bloco) {
  const receita = RECEITAS_ITENS[id];
  if (receita.unico && inventarioJogador.contarReal(receita.item) > 0) return "Você já possui este item.";

  const falta = calcularFalta(receita.custo, bloco);
  if (falta.length) return `Faltam: ${formatarFalta(falta)}`;

  if (!inventarioJogador.cabe(receita.item, 1)) return "Inventário cheio.";
  return null;
}

/** Fabrica o item na casa (só no cliente: não depende do servidor). */
export function fabricar(id) {
  const bloco = obterBlocoAtual();
  const motivo = motivoBloqueioFabricar(id, bloco);
  if (motivo) return mostrarToast(`🔒 ${motivo}`);

  const receita = RECEITAS_ITENS[id];
  pagar(receita.custo, bloco);
  inventarioJogador.adicionar(receita.item, 1);
  mostrarToast(`🔨 ${ITENS[receita.item].nome} fabricado!`);
}

/** Motivo pelo qual NÃO dá para criar o serviço com esta opção de custo (ou null se dá). */
export function motivoBloqueioServico(custo, bloco) {
  const falta = calcularFalta(custo, bloco);
  if (falta.length) return `Faltam: ${formatarFalta(falta)}`;
  if (!inventarioJogador.cabe("servico", 1)) return "Inventário cheio.";
  return null;
}

/** Cria 1 serviço no acampamento, pagando o custo da opção escolhida (só no cliente). */
export function criarServico(custo) {
  const bloco = obterBlocoAtual();
  const motivo = motivoBloqueioServico(custo, bloco);
  if (motivo) return mostrarToast(`🔒 ${motivo}`);

  pagar(custo, bloco);
  inventarioJogador.adicionar("servico", 1);
  mostrarToast(`${ITENS.servico.icone} Serviço criado!`);
}

/* ================================= 4. COLOCAR ================================= */

/**
 * Motivo pelo qual NÃO dá para colocar `tipo` agora (ou null se dá): o terreno precisa
 * servir (regras.js) e a construção precisa estar no inventário do jogador.
 */
export function motivoBloqueioColocar(tipo) {
  const terreno = avaliarColocacao(tipo);
  if (terreno) return terreno;

  const item = ITENS[CONSTRUCOES[tipo].item];
  if (inventarioJogador.contar(CONSTRUCOES[tipo].item) === 0) {
    return `Você não tem ${item.icone} ${item.nome} no inventário. Fabrique-o na casa.`;
  }
  return null;
}

/** Coloca a construção do inventário no bloco atual. */
export function colocar(tipo) {
  const bloco = obterBlocoAtual();
  const motivo = motivoBloqueioColocar(tipo);
  if (motivo) return mostrarToast(`🔒 ${motivo}`);

  const def = CONSTRUCOES[tipo];
  const { x, y } = bloco;

  solicitarAoServidor({ tipo: "construir", construcao: tipo }, () => {
    inventarioJogador.remover(def.item, 1);

    const nova = obterConstrucaoNaPosicao(x, y);
    const slots = nova && slotsDaConstrucao(nova);
    if (nova && slots && !def.compartilhado) criarArmazenamento(nova.id, slots); // armazém: conteúdo no servidor
    if (nova && def.refinaria) criarRefinaria(nova.id);

    registrarConstrucao();
    mostrarToast(
      `${def.icone} ${def.nome} colocado (nível ${nova?.nivel ?? 1})! ` +
      `+${nova ? pontosDaConstrucao(nova) : 0} pontos`
    );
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
  const atual = def.niveis[construcao.nivel - 1];
  const proximo = def.niveis[construcao.nivel];
  const novoNivel = construcao.nivel + 1; // guardado antes: o aviso do servidor pode atualizar construcao.nivel antes da confirmação

  solicitarAoServidor({ tipo: "melhorar" }, () => {
    pagar(proximo.custo, bloco);
    if (proximo.slots) obterArmazenamento(construcao.id)?.ampliar(slotsDaConstrucao(construcao));
    registrarMelhoria();
    mostrarToast(
      `⬆️ ${def.nome} agora no nível ${novoNivel}! +${proximo.pontos - atual.pontos} pontos`
    );
  });
}

/* ===================== MELHORIAS INDEPENDENTES ===================== */

/** Motivo pelo qual NÃO dá para comprar a `melhoria` da construção do bloco atual (ou null se dá). */
export function motivoBloqueioMelhoria(bloco, melhoria) {
  if (temMelhoria(bloco.construcao, melhoria.id)) return "Já comprada.";
  if (melhoria.requerConstrucao && !obterConstrucoes(obterMeuId()).some((c) => c.tipo === melhoria.requerConstrucao)) {
    return `Você precisa ter ${CONSTRUCOES[melhoria.requerConstrucao].nome} construído.`;
  }
  const falta = calcularFalta(melhoria.custo, bloco);
  return falta.length ? `Faltam: ${formatarFalta(falta)}` : null;
}

/**
 * Compra uma melhoria independente da construção do bloco atual. `aoComprar` roda depois que o
 * servidor confirma e o custo foi pago (ex.: guardar o destino escolhido para a fazenda).
 */
export function comprarMelhoria(melhoria, aoComprar = null) {
  const bloco = obterBlocoAtual();
  const construcao = bloco?.construcao;
  if (!construcao || construcao.donoId !== obterMeuId()) return;

  const motivo = motivoBloqueioMelhoria(bloco, melhoria);
  if (motivo) return mostrarToast(`🔒 ${motivo}`);

  solicitarAoServidor({ tipo: "melhorar", melhoria: melhoria.id }, () => {
    pagar(melhoria.custo, bloco);
    if (melhoria.slots) { // a melhoria cria ou amplia o armazenamento (pescaria do porto, pedreira)
      const armazenamento = obterArmazenamento(construcao.id);
      if (armazenamento) armazenamento.ampliar(melhoria.slots);
      else criarArmazenamento(construcao.id, melhoria.slots);
    }
    aoComprar?.();
    registrarMelhoria();
    mostrarToast(`${melhoria.icone} ${melhoria.nome} adicionada! +${melhoria.pontos} pontos`);
  });
}

/** Motivo pelo qual NÃO dá para consertar a construção do bloco (ou null): faltam materiais. */
export function motivoBloqueioConserto(bloco) {
  const falta = calcularFalta(bloco.construcao.conserto ?? {}, bloco);
  return falta.length ? `Faltam: ${formatarFalta(falta)}` : null;
}

/** Conserta a construção danificada (do próprio jogador) do bloco atual; o custo foi sorteado no terremoto. */
export function consertarConstrucaoDoBloco() {
  const bloco = obterBlocoAtual();
  const construcao = bloco?.construcao;
  if (!construcao || construcao.donoId !== obterMeuId() || !construcao.danificada) return;

  const motivo = motivoBloqueioConserto(bloco);
  if (motivo) return mostrarToast(`🔒 ${motivo}`);

  const custo = { ...construcao.conserto }; // o aviso de "consertada" pode chegar antes da confirmação e apagar o custo
  solicitarAoServidor({ tipo: "consertar" }, () => {
    pagar(custo, bloco);
    mostrarToast(`🔧 ${CONSTRUCOES[construcao.tipo].nome} consertada!`);
  });
}

/** Liga ou desliga a "Extensão inteligente" do armazém do bloco atual. */
export function alternarExtensao(ligada) {
  solicitarAoServidor({ tipo: "extensao", ligada }, () => {
    mostrarToast(ligada ? "📡 Extensão inteligente ligada." : "📡 Extensão inteligente desligada.");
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

  if (construcao.slots?.length) return "Esvazie o armazém antes de destruir.";
  if (saqueEmAndamento(construcao.id)) return "Os saqueadores ainda estão em missão.";
<<<<<<< HEAD
  if (transporteEmAndamento(construcao.id)) return "A montaria ainda está transportando itens desta construção.";
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  const armazenamento = obterArmazenamento(construcao.id);
  if (armazenamento && !armazenamento.estaVazio()) return "Esvazie o armazenamento antes de destruir.";
  const refinaria = obterRefinaria(construcao.id);
  if (refinaria && !refinariaVazia(refinaria)) return "Esvazie a refinaria antes de destruir.";
  if (def.item && !inventarioJogador.cabe(def.item, 1)) return "Inventário sem espaço para guardar a construção.";
  return null;
}

/** Destrói a construção: ela volta ao inventário no nível básico (melhorias e pontos são perdidos). */
export function destruir() {
  const bloco = obterBlocoAtual();
  const construcao = bloco?.construcao;
  if (!construcao || construcao.donoId !== obterMeuId()) return;

  const motivo = motivoBloqueioDestruir(bloco);
  if (motivo) return mostrarToast(`🔒 ${motivo}`);

  const def = CONSTRUCOES[construcao.tipo];

  solicitarAoServidor({ tipo: "destruir" }, () => {
    removerArmazenamento(construcao.id);
    removerRefinaria(construcao.id);
    cancelarTransportesDe(construcao.id);
    if (def.item) inventarioJogador.adicionar(def.item, 1);
    mostrarToast(`💥 ${def.nome} destruído e guardado no inventário.`);
  });
}
