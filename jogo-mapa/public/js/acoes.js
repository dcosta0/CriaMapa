/**
 * acoes.js — Ações disponíveis no bloco onde o jogador está.
 *
 * Funciona como o inventário, mas cada espaço é uma ação: ao clicar, o jogo reage
 * (aqui, o jogador coleta itens). As ações são declaradas na lista ACOES, que diz
 * em quais biomas cada uma aparece e o que ela rende — é só acrescentar entradas.
 */

import { ITENS } from "./config.js";
import { sortearInteiro } from "./util.js";
import { adicionarItem } from "./inventario.js";
import { mostrarToast } from "./ui.js";

const elContexto = document.getElementById("acoesContexto");
const elLista = document.getElementById("listaAcoes");
const elLog = document.getElementById("acoesLog");

/* ============================== LISTA DE AÇÕES ============================== */

/**
 * Cada ação: id, nome, icone, descricao,
 *   biomas: chaves dos biomas onde ela aparece (ver BIOMAS em config.js),
 *   gera:   { item, min, max } — item (ver ITENS) e faixa de quantidade sorteada.
 */
const ACOES = [
  { id: "colher_frutas", nome: "Colher frutas", icone: "🍎",
    descricao: "Procura frutas em árvores e arbustos.",
    biomas: ["PLANICIE", "FLORESTA"], gera: { item: "fruta", min: 1, max: 2 } },

  { id: "juntar_gravetos", nome: "Juntar gravetos", icone: "🌿",
    descricao: "Recolhe galhos caídos no chão.",
    biomas: ["PLANICIE"], gera: { item: "madeira", min: 1, max: 1 } },

  { id: "cortar_arvore", nome: "Cortar árvore", icone: "🪓",
    descricao: "Derruba uma árvore para pegar madeira.",
    biomas: ["FLORESTA"], gera: { item: "madeira", min: 2, max: 4 } },

  { id: "minerar_pedra", nome: "Minerar pedra", icone: "⛏️",
    descricao: "Quebra rochas da montanha.",
    biomas: ["MONTANHA"], gera: { item: "pedra", min: 1, max: 3 } },

  { id: "quebrar_gelo", nome: "Quebrar gelo", icone: "🧊",
    descricao: "Lasca blocos de gelo da neve.",
    biomas: ["NEVE"], gera: { item: "gelo", min: 1, max: 2 } },

  { id: "coletar_areia", nome: "Coletar areia", icone: "🏖️",
    descricao: "Enche as mãos de areia.",
    biomas: ["PRAIA", "DESERTO"], gera: { item: "areia", min: 2, max: 4 } },

  { id: "colher_cacto", nome: "Colher cacto", icone: "🌵",
    descricao: "Corta um cacto com cuidado.",
    biomas: ["DESERTO"], gera: { item: "cacto", min: 1, max: 2 } },

  { id: "pescar", nome: "Pescar", icone: "🎣",
    descricao: "Joga o anzol e espera um peixe.",
    biomas: ["RIO", "OCEANO", "PRAIA"], gera: { item: "peixe", min: 1, max: 2 } }
];

/* ================================== ESTADO ================================== */

/** Função chamada depois de cada ação bem-sucedida: ({ acao, item, qtd }) => void */
let aoExecutar = () => {};

/** Registra quem deve ser avisado quando o jogador executar uma ação. */
export function inicializarAcoes(callback) {
  aoExecutar = callback;
}

/* ================================== EXECUÇÃO ================================== */

/** Executa a ação: sorteia o ganho, guarda no inventário e avisa os outros módulos. */
function executarAcao(acao) {
  const { item, min, max } = acao.gera;
  const sorteado = sortearInteiro(min, max);
  const sobra = adicionarItem(item, sorteado);
  const coletado = sorteado - sobra;

  if (coletado <= 0) {
    elLog.textContent = "Inventário cheio! Nada coube.";
    mostrarToast("🎒 Inventário cheio!");
    return;
  }

  const info = ITENS[item];
  elLog.textContent =
    `${acao.icone} ${acao.nome}: +${coletado} ${info.icone} ${info.nome}` +
    (sobra > 0 ? ` (${sobra} não couberam)` : "");

  aoExecutar({ acao, item, qtd: coletado });
}

/* ================================ RENDERIZAÇÃO ================================ */

/** Cria o botão de uma ação. */
function criarBotaoAcao(acao) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.classList.add("acao");

  const info = ITENS[acao.gera.item];
  const faixa = acao.gera.min === acao.gera.max ? `${acao.gera.min}` : `${acao.gera.min}–${acao.gera.max}`;

  const icone = document.createElement("span");
  icone.classList.add("acao-icone");
  icone.textContent = acao.icone;

  const texto = document.createElement("span");
  texto.classList.add("acao-texto");

  const nome = document.createElement("span");
  nome.classList.add("acao-nome");
  nome.textContent = acao.nome;

  const descricao = document.createElement("span");
  descricao.classList.add("acao-desc");
  descricao.textContent = acao.descricao;

  const rende = document.createElement("span");
  rende.classList.add("acao-rende");
  rende.textContent = `Rende: ${info.icone} ${faixa} ${info.nome}`;

  texto.append(nome, descricao, rende);
  botao.append(icone, texto);
  botao.addEventListener("click", () => executarAcao(acao));
  return botao;
}

/**
 * Redesenha a lista de ações para o bloco atual.
 * @param {{x:number, y:number, bioma:string}|null} bloco  null = sem partida
 */
export function atualizarAcoes(bloco, nomeDoBioma = "") {
  elLista.replaceChildren();

  if (!bloco) {
    elContexto.textContent = "Entre em uma sala para ver as ações do bloco.";
    elLog.textContent = "";
    return;
  }

  elContexto.textContent = `Bloco atual: ${nomeDoBioma} (${bloco.x}, ${bloco.y})`;

  const disponiveis = ACOES.filter((acao) => acao.biomas.includes(bloco.bioma));
  if (disponiveis.length === 0) {
    const aviso = document.createElement("p");
    aviso.classList.add("vazio");
    aviso.textContent = "Não há nada para fazer neste bloco.";
    elLista.appendChild(aviso);
    return;
  }

  elLista.append(...disponiveis.map(criarBotaoAcao));
}
