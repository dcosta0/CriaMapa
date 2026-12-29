/**
 * transporte.js — Montarias que levam itens sozinhas (melhorias "Descarte inteligente" e "Destino inteligente").
 *
 *   • PEDREIRA "Descarte inteligente": a cada TRANSPORTE.intervaloSeg a montaria leva TODA a poeira da
 *     pedreira até o aterro sanitário do jogador. O que o aterro não comportar volta com ela para a
 *     pedreira; se a pedreira estiver cheia, a poeira entra no espaço temporário que ela já tem.
 *   • FAZENDA "Destino inteligente": a cada TRANSPORTE.intervaloSeg a montaria leva TUDO o que a fazenda
 *     gerou para o destino escolhido (a casa ou um armazém do jogador). O que não couber volta.
 *
 * A viagem é animada no mapa (1 bloco por SAQUE.segPorBloco segundos, como as missões do acampamento) e só o
 * dono a vê. Os itens saem da construção na partida e entram no destino na chegada. O armazém guarda o
 * conteúdo no servidor, então o depósito nele é pedido ao servidor ("armazem_deposito").
 *
 * Como o resto do armazenamento das construções, tudo isto vive no cliente do dono.
 */

import { SAQUE, TRANSPORTE, ITENS, CONSTRUCOES } from "./config.js";
import {
  obterConstrucoes, obterConstrucaoPorId, obterMeuId, obterMinhaCasa, renderizarGrade
} from "./jogo.js";
import { obterArmazenamento } from "./inventario.js";
import { slotsDaConstrucao } from "./regras.js";
import { mostrarToast } from "./ui.js";

const ESPERA_DEPOSITO_MS = 5000; // quanto a montaria espera o servidor confirmar o depósito num armazém
const ICONE_MONTARIA = ITENS.montaria.icone;

/** id da construção de origem → viagem em andamento. */
const viagens = new Map();
/** id da fazenda → destino escolhido: { tipo: "casa" } ou { tipo: "armazem", id }. */
const destinos = new Map();
/** id da construção → instante (ms) da próxima partida da montaria. */
const proximaPartida = new Map();

let enviarAoServidor = () => {};
let aoAtualizar = () => {};
let relogio = null;

/**
 * @param {(msg: object) => void} opcoes.enviar  envia uma mensagem ao servidor
 * @param {() => void} opcoes.aoAtualizar        redesenha os painéis
 */
export function inicializarTransporte({ enviar, aoAtualizar: callback }) {
  enviarAoServidor = enviar;
  aoAtualizar = callback;
}

/* ================================ CONSULTAS ================================ */

export function transporteEmAndamento(idConstrucao) {
  return viagens.has(idConstrucao);
}

/** Destino escolhido da fazenda (ou null se ainda não escolheu). */
export function obterDestino(idFazenda) {
  return destinos.get(idFazenda) ?? null;
}

export function definirDestino(idFazenda, destino) {
  destinos.set(idFazenda, destino);
}

/** Texto do destino da fazenda ("🏠 Casa", "📦 Armazém (x, y)") para as ações. */
export function descreverDestino(idFazenda) {
  const destino = destinos.get(idFazenda);
  if (!destino) return "nenhum";
  if (destino.tipo === "casa") return `${CONSTRUCOES.casa.icone} Casa`;
  const armazem = obterConstrucaoPorId(destino.id);
  return armazem ? `${CONSTRUCOES.bau.icone} Armazém (${armazem.x}, ${armazem.y})` : "armazém que não existe mais";
}

/** Texto curto do que a montaria está fazendo (ou null). */
export function descreverViagem(idConstrucao) {
  const v = viagens.get(idConstrucao);
  if (!v) return null;
  const total = unidades(v.carga);
  return v.fase === "ida"
    ? `${ICONE_MONTARIA} Montaria levando ${total} itens para ${v.nomeDestino}…`
    : `${ICONE_MONTARIA} Montaria voltando${total ? ` com ${total} itens que não couberam` : ""}.`;
}

/** Montarias a desenhar no mapa: [{ x, y, icone }]. */
export function listarViagens() {
  return [...viagens.values()].map((v) => ({
    ...v.caminho[v.passo],
    icone: ICONE_MONTARIA + (unidades(v.carga) > 0 ? "📦" : "")
  }));
}

function unidades(itens) {
  return Object.values(itens ?? {}).reduce((soma, qtd) => soma + qtd, 0);
}

/* ================================== TRAJETO ================================== */

/** Blocos de `de` até `ate`: anda na horizontal e depois na vertical (o primeiro bloco é `de`). */
export function montarCaminho(de, ate) {
  const caminho = [{ x: de.x, y: de.y }];
  let { x, y } = de;
  while (x !== ate.x) { x += Math.sign(ate.x - x); caminho.push({ x, y }); }
  while (y !== ate.y) { y += Math.sign(ate.y - y); caminho.push({ x, y }); }
  return caminho;
}

/* ================================== PARTIDA ================================== */

/**
 * Chamado todo segundo (por producao.js) para cada construção com uma melhoria de transporte:
 * quando chega a hora, a montaria parte se houver o que levar.
 */
export function verificarTransporte(construcao, melhoria, agora = Date.now()) {
  const intervalo = TRANSPORTE.intervaloSeg * 1000;
  const alvo = proximaPartida.get(construcao.id) ?? agora + intervalo;
  if (agora < alvo) return void proximaPartida.set(construcao.id, alvo);

  proximaPartida.set(construcao.id, agora + intervalo);
  partir(construcao, melhoria);
}

/** Escolhe o destino da construção: { id?, x, y, tipo: "local" | "armazem", nome } ou null. */
function escolherDestino(construcao, melhoria) {
  const aqui = { x: construcao.x, y: construcao.y };
  const distancia = (c) => Math.abs(c.x - aqui.x) + Math.abs(c.y - aqui.y);

  if (!melhoria.destino) { // pedreira: o aterro sanitário mais perto
    const aterros = obterConstrucoes(obterMeuId()).filter((c) => c.tipo === "aterro" && !c.danificada && obterArmazenamento(c.id));
    aterros.sort((a, b) => distancia(a) - distancia(b));
    const aterro = aterros[0];
    return aterro && { id: aterro.id, x: aterro.x, y: aterro.y, tipo: "local", nome: "o aterro sanitário" };
  }

  const escolhido = destinos.get(construcao.id);
  if (escolhido?.tipo === "casa") {
    const casa = obterMinhaCasa();
    return casa && { id: casa.id, x: casa.x, y: casa.y, tipo: "local", nome: "a casa" };
  }
  const armazem = escolhido && obterConstrucaoPorId(escolhido.id);
  return armazem?.donoId === obterMeuId()
    ? { id: armazem.id, x: armazem.x, y: armazem.y, tipo: "armazem", nome: "o armazém" }
    : null;
}

/** Tira da construção o que será levado e põe a montaria a caminho. */
function partir(construcao, melhoria) {
  if (viagens.has(construcao.id)) return;
  const armazenamento = obterArmazenamento(construcao.id);
  if (!armazenamento) return;

  const carga = {};
  for (const slot of armazenamento.slots) {
    if (melhoria.transporte.itens && !melhoria.transporte.itens.includes(slot.item)) continue;
    carga[slot.item] = (carga[slot.item] || 0) + slot.qtd;
  }
  if (unidades(carga) === 0) return;

  const destino = escolherDestino(construcao, melhoria);
  if (!destino) return;

  for (const [item, qtd] of Object.entries(carga)) armazenamento.remover(item, qtd);

  viagens.set(construcao.id, {
    origem: { id: construcao.id, x: construcao.x, y: construcao.y, tipo: construcao.tipo },
    destino,
    nomeDestino: destino.nome,
    caminho: montarCaminho(construcao, destino),
    passo: 0,
    fase: "ida",       // ida → (espera pelo servidor, se for armazém) → volta
    andadoMs: 0,
    ultimoTick: Date.now(),
    carga,             // o que a montaria carrega agora
    espera: null       // { desde } enquanto espera o servidor confirmar o depósito
  });
  if (!relogio) relogio = setInterval(andar, 100);
  renderizarGrade();
  aoAtualizar();
}

/* ================================ ANIMAÇÃO ================================ */

function andar() {
  const agora = Date.now();
  let redesenhar = false;
  let atualizar = false;

  for (const v of [...viagens.values()]) {
    const dt = agora - v.ultimoTick;
    v.ultimoTick = agora;

    if (!obterConstrucaoPorId(v.origem.id)) { viagens.delete(v.origem.id); redesenhar = true; continue; } // origem destruída

    if (v.espera) { // esperando o servidor confirmar o depósito no armazém
      if (agora - v.espera.desde > ESPERA_DEPOSITO_MS) receberDeposito({ transporte: v.origem.id, guardados: {} });
      continue;
    }

    v.andadoMs += dt;
    const passoMs = SAQUE.segPorBloco * 1000;
    while (v.passo < v.caminho.length - 1 && v.andadoMs >= (v.passo + 1) * passoMs) {
      v.passo++;
      redesenhar = true;
    }
    if (v.passo < v.caminho.length - 1) continue;

    if (v.fase === "ida") { chegarAoDestino(v); atualizar = true; }
    else { concluir(v); atualizar = true; redesenhar = true; }
  }

  if (viagens.size === 0) { clearInterval(relogio); relogio = null; }
  if (redesenhar) renderizarGrade();
  if (atualizar) aoAtualizar();
}

/** A montaria chegou ao destino: entrega o que couber e começa a voltar com o resto. */
function chegarAoDestino(v) {
  if (v.destino.tipo === "armazem") { // o conteúdo do armazém está no servidor
    v.espera = { desde: Date.now() };
    enviarAoServidor({ tipo: "armazem_deposito", transporte: v.origem.id, armazem: v.destino.id, itens: v.carga });
    return;
  }

  const armazenamento = obterArmazenamento(v.destino.id);
  const levou = {};
  const resto = {};
  for (const [item, qtd] of Object.entries(v.carga)) {
    const sobra = armazenamento ? armazenamento.adicionar(item, qtd) : qtd;
    if (qtd - sobra > 0) levou[item] = qtd - sobra;
    if (sobra > 0) resto[item] = sobra;
  }
  comecarVolta(v, levou, resto);
}

/** Chegou "armazem_deposito_resultado" (ou o servidor demorou demais): `guardados` é o que coube. */
export function receberDeposito(msg) {
  const v = viagens.get(msg.transporte);
  if (!v?.espera) return;
  v.espera = null;
  v.ultimoTick = Date.now();

  const levou = {};
  const resto = {};
  for (const [item, qtd] of Object.entries(v.carga)) {
    const guardado = Math.min(qtd, msg.guardados?.[item] ?? 0);
    if (guardado > 0) levou[item] = guardado;
    if (qtd - guardado > 0) resto[item] = qtd - guardado;
  }
  comecarVolta(v, levou, resto);
  aoAtualizar();
}

function comecarVolta(v, levou, resto) {
  if (unidades(levou) > 0) {
    const texto = Object.entries(levou).map(([item, qtd]) => `${qtd} ${ITENS[item].icone}`).join(" ");
    mostrarToast(`${ICONE_MONTARIA} Montaria entregou ${texto} em ${v.nomeDestino}.`);
  }
  v.fase = "volta";
  v.carga = resto;
  v.caminho = montarCaminho(v.destino, v.origem);
  v.passo = 0;
  v.andadoMs = 0;
  v.ultimoTick = Date.now();
  renderizarGrade();
}

/** A montaria voltou à construção: o que sobrou entra de volta (poeira nunca se perde). */
function concluir(v) {
  viagens.delete(v.origem.id);
  const construcao = obterConstrucaoPorId(v.origem.id);
  const armazenamento = obterArmazenamento(v.origem.id);
  let perdidos = 0;

  for (const [item, qtd] of Object.entries(v.carga)) {
    let sobra = armazenamento ? armazenamento.adicionar(item, qtd) : qtd;
    if (sobra > 0 && item === "poeira" && armazenamento && construcao) {
      // pedreira cheia: a poeira usa o espaço temporário (some quando o jogador a coleta)
      armazenamento.capacidade = Math.max(armazenamento.capacidade, slotsDaConstrucao(construcao) + 1);
      sobra = armazenamento.adicionar(item, sobra);
    }
    perdidos += sobra;
  }
  if (unidades(v.carga) > 0) {
    mostrarToast(`${ICONE_MONTARIA} A montaria voltou com ${unidades(v.carga)} itens que não couberam em ${v.nomeDestino}` +
      (perdidos ? ` (${perdidos} se perderam: sem espaço)` : "") + ".");
  }
}

/* ================================== LIMPEZA ================================== */

/** A construção foi destruída: cancela a viagem e esquece o destino. */
export function cancelarTransportesDe(idConstrucao) {
  viagens.delete(idConstrucao);
  destinos.delete(idConstrucao);
  proximaPartida.delete(idConstrucao);
  renderizarGrade();
}

/** Cancela tudo (ao entrar ou sair de uma partida). */
export function reiniciarTransportes() {
  viagens.clear();
  destinos.clear();
  proximaPartida.clear();
  clearInterval(relogio);
  relogio = null;
}
