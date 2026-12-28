/**
 * correio.js — Cartas entre jogadores (cliente).
 *
 * Fluxo:
 *   1. Em pé no PRÓPRIO correio, a ação "Escrever carta" abre o painel de escrita (só existe nessa situação).
 *   2. "Enviar" → { tipo: "carta_enviar", para, msg } → o servidor repassa "carta_recebida" ao destinatário.
 *   3. O destinatário guarda a carta na CASA dele (armazenamento). Se a casa estiver cheia, responde
 *      "carta_devolver" e a carta volta ao remetente ("carta_devolvida"), que a guarda no próprio correio.
 *   4. Botão direito numa carta (no inventário ou na casa) abre a leitura; "Fechar" (ou Esc) fecha.
 */

import { MAX_CARACTERES_CARTA } from "./config.js";
import { obterJogadores, obterMeuId, obterMinhaCasa, obterConstrucoes } from "./jogo.js";
import { inventarioJogador, obterArmazenamento, definirLeitorDeCartas } from "./inventario.js";
import { solicitarAoServidor } from "./construcoes.js";
import { mostrarToast } from "./ui.js";

const elPainel = document.getElementById("painelCarta");
const elDestino = document.getElementById("cartaDestino");
const elTexto = document.getElementById("cartaTexto");
const elContador = document.getElementById("cartaContador");
const elEnviar = document.getElementById("cartaEnviar");
const elCancelar = document.getElementById("cartaCancelar");
const elLeitor = document.getElementById("leitorCarta");
const elLeitorDe = document.getElementById("leitorDe");
const elLeitorTexto = document.getElementById("leitorTexto");
const elLeitorFechar = document.getElementById("leitorFechar");

let enviarAoServidor = () => {};
let escrevendo = false; // o painel de escrita foi aberto pela ação do correio?

export function inicializarCorreio({ enviar }) {
  enviarAoServidor = enviar;
  elTexto.maxLength = MAX_CARACTERES_CARTA;
  elTexto.addEventListener("input", atualizarContador);
  elCancelar.addEventListener("click", fecharEscrita);
  elEnviar.addEventListener("click", enviarCarta);
  elLeitorFechar.addEventListener("click", fecharLeitura);
  elLeitor.addEventListener("click", (e) => { if (e.target === elLeitor) fecharLeitura(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !elLeitor.hidden) fecharLeitura(); });
  definirLeitorDeCartas(abrirLeitura);
}

/* ------------------------------ Escrever ------------------------------ */

function atualizarContador() {
  elContador.textContent = `${elTexto.value.length}/${MAX_CARACTERES_CARTA}`;
}

/** Ação "Escrever carta" do correio: abre o painel com a lista dos outros jogadores. */
export function abrirEscrita() {
  const outros = obterJogadores().filter((j) => j.id !== obterMeuId());
  if (!outros.length) return mostrarToast("📭 Não há outros jogadores na sala para receber cartas.");
  escrevendo = true;
  elDestino.replaceChildren(...outros.map((j) => new Option(j.nome, j.id)));
  elTexto.value = "";
  atualizarContador();
  elPainel.hidden = false;
  elTexto.focus();
}

export function fecharEscrita() {
  escrevendo = false;
  elPainel.hidden = true;
}

/** Chamado a cada atualização das ações: o painel só fica aberto em pé no próprio correio. */
export function atualizarPainelDeCarta(bloco) {
  const c = bloco?.construcao;
  if (escrevendo && !(c?.tipo === "correio" && c.donoId === obterMeuId())) fecharEscrita();
}

function enviarCarta() {
  const msg = elTexto.value.trim();
  const para = Number(elDestino.value);
  if (!msg) return mostrarToast("✉️ Escreva uma mensagem na carta.");
  if (!para) return mostrarToast("✉️ Escolha o destinatário.");
  solicitarAoServidor({ tipo: "carta_enviar", para, msg }, (resp) => {
    mostrarToast(`📮 Carta enviada para ${resp.para ?? "o jogador"}!`);
    fecharEscrita();
  });
}

/* ------------------------------ Receber ------------------------------ */

/** Chegou uma carta: guarda na casa; se estiver cheia, devolve ao remetente. */
export function receberCarta({ deId, de, msg }) {
  const casa = obterMinhaCasa();
  const armazenamento = casa && obterArmazenamento(casa.id);
  const sobra = armazenamento ? armazenamento.adicionar("carta", 1, { de, deId, msg }) : 1;
  if (sobra > 0) {
    enviarAoServidor({ tipo: "carta_devolver", para: deId, msg });
    mostrarToast(`✉️ Chegou uma carta de ${de}, mas sua casa está cheia: ela foi devolvida.`);
  } else {
    mostrarToast(`✉️ Você recebeu uma carta de ${de}! Está na sua casa (botão direito para ler).`);
  }
}

/** Minha carta voltou (casa do destinatário cheia): vai para o meu correio (ou para o inventário, se não couber). */
export function receberDevolucao({ de, deId, msg, recusadaPor }) {
  const carta = { de, deId, msg };
  const correios = obterConstrucoes(obterMeuId()).filter((c) => c.tipo === "correio");
  for (const correio of correios) {
    const armazenamento = obterArmazenamento(correio.id);
    if (armazenamento && armazenamento.adicionar("carta", 1, carta) === 0) {
      return mostrarToast(`📮 A casa de ${recusadaPor} está cheia: a carta voltou para o seu correio.`);
    }
  }
  if (inventarioJogador.adicionar("carta", 1, carta) === 0) {
    return mostrarToast(`📮 A casa de ${recusadaPor} está cheia e seu correio também: a carta voltou para o inventário.`);
  }
  mostrarToast(`📮 A casa de ${recusadaPor} está cheia e a carta se perdeu (sem espaço para recebê-la de volta).`);
}

/* ------------------------------ Ler ------------------------------ */

function abrirLeitura(carta) {
  elLeitorDe.textContent = `Carta de ${carta.de}`;
  elLeitorTexto.textContent = carta.msg;
  elLeitor.hidden = false;
  elLeitorFechar.focus();
}

function fecharLeitura() {
  elLeitor.hidden = true;
}

/** Ao entrar ou sair de uma partida. */
export function reiniciarCorreio() {
  fecharEscrita();
  fecharLeitura();
}
