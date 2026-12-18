/**
 * main.js — Ponto de entrada: liga a rede, o jogo, o inventário, as ações e as habilidades.
 *
 * Fluxo:
 *   formulário → rede.entrar() → servidor responde "entrou" (host ou guest)
 *   setas do teclado → pedido de movimento → servidor confirma "jogador_moveu"
 *   ao confirmar o MEU movimento: conta passo, atualiza ações e redesenha.
 *
 * Organização do arquivo:
 *   1. Inicialização
 *   2. Entrar / sair da partida
 *   3. Mensagens do servidor
 *   4. Meu bloco mudou
 *   5. Teclado
 */

import { TAMANHO_MIN, TAMANHO_MAX, BIOMAS } from "./config.js";
import { Rede } from "./rede.js";
import * as jogo from "./jogo.js";
import * as inventario from "./inventario.js";
import * as acoes from "./acoes.js";
import * as habilidades from "./habilidades.js";
import * as ui from "./ui.js";

/* ============================== 1. INICIALIZAÇÃO ============================== */

const rede = new Rede({ aoMensagem: tratarMensagem, aoFechar: tratarFechamento });

// Cada ação executada alimenta a árvore de habilidades
acoes.inicializarAcoes(({ item, qtd }) => habilidades.registrarAcao(item, qtd));

ui.ouvirFormulario(tentarEntrar);
ui.ouvirSair(sairDaPartida);
window.addEventListener("keydown", tratarTecla);

// Estado inicial das abas (antes de entrar em qualquer sala)
inventario.renderizarInventario();
acoes.atualizarAcoes(null);
habilidades.reiniciarHabilidades();
jogo.renderizarGrade();

/* =========================== 2. ENTRAR / SAIR DA PARTIDA =========================== */

/** Valida o formulário e pede ao servidor para entrar (ou criar) a sala. */
function tentarEntrar(dados) {
  const tamanho = Number(dados.tamanho);

  if (!dados.sala) {
    return ui.mostrarMensagem("Informe um código de sala.", "erro");
  }
  if (!Number.isInteger(tamanho) || tamanho < TAMANHO_MIN || tamanho > TAMANHO_MAX) {
    return ui.mostrarMensagem(`O tamanho do mapa deve ser um inteiro entre ${TAMANHO_MIN} e ${TAMANHO_MAX}.`, "erro");
  }

  ui.mostrarMensagem("Conectando…", "info");
  ui.definirConectando(true);
  rede.entrar({
    sala: dados.sala,
    nome: dados.nome,
    seed: Number(dados.seed) || 0,
    tamanho
  });
}

/** O jogador clicou em "Sair da partida": fecha a conexão e volta ao formulário. */
function sairDaPartida() {
  rede.sair(); // se for o host, o servidor fecha a sala para todos
  voltarAoLobby("Você saiu da partida.", "info");
}

/** Limpa o jogo e mostra de novo o formulário de entrada. */
function voltarAoLobby(mensagem, tipo) {
  jogo.encerrarJogo();
  acoes.atualizarAcoes(null);
  ui.mostrarLobby(mensagem, tipo);
}

/** A conexão caiu sem o jogador pedir (rede/servidor). */
function tratarFechamento({ abriu }) {
  voltarAoLobby(
    abriu ? "A conexão com o servidor foi perdida." : "Não foi possível conectar ao servidor.",
    "erro"
  );
}

/* ============================= 3. MENSAGENS DO SERVIDOR ============================= */

/** Decide o que fazer com cada mensagem recebida (veja o protocolo em server.js). */
function tratarMensagem(msg) {
  switch (msg.tipo) {
    case "entrou":
      aoEntrarNaSala(msg);
      break;

    case "jogador_entrou":
      jogo.adicionarJogador(msg.jogador);
      atualizarListaDeJogadores();
      ui.mostrarToast(`👋 ${msg.jogador.nome} entrou na sala`);
      break;

    case "jogador_saiu": {
      const saiu = jogo.obterJogadores().find((j) => j.id === msg.id);
      jogo.removerJogador(msg.id);
      atualizarListaDeJogadores();
      if (saiu) ui.mostrarToast(`🚪 ${saiu.nome} saiu da sala`);
      break;
    }

    case "jogador_moveu":
      jogo.atualizarPosicao(msg.id, msg.x, msg.y);
      if (msg.id === jogo.obterMeuId()) {
        aoMeuBlocoMudar(true);
      } else {
        jogo.renderizarGrade(); // outro jogador andou: só redesenha
      }
      break;

    case "sala_fechada":
      rede.sair();
      voltarAoLobby(msg.motivo, "info");
      break;

    case "erro":
      rede.sair();
      ui.definirConectando(false);
      ui.mostrarMensagem(msg.mensagem, "erro");
      break;
  }
}

/** Entrou na sala (como host ou guest): começa uma partida nova do zero. */
function aoEntrarNaSala(msg) {
  jogo.iniciarJogo(msg);
  inventario.limparInventario();
  habilidades.reiniciarHabilidades();

  ui.mostrarSalaAtiva(msg);
  atualizarListaDeJogadores();
  aoMeuBlocoMudar(false);
}

function atualizarListaDeJogadores() {
  ui.atualizarListaJogadores(jogo.obterJogadores(), jogo.obterMeuId(), jogo.obterHostId());
}

/* ============================== 4. MEU BLOCO MUDOU ============================== */

/**
 * Chamado ao nascer no mapa (contarPasso = false) e a cada passo confirmado
 * (contarPasso = true): atualiza missões, ações disponíveis e a grade.
 */
function aoMeuBlocoMudar(contarPasso) {
  const bloco = jogo.obterBlocoAtual();
  if (!bloco) return;

  if (contarPasso) {
    habilidades.registrarPasso(bloco.bioma);
  } else {
    habilidades.registrarVisita(bloco.bioma);
  }

  acoes.atualizarAcoes(bloco, BIOMAS[bloco.bioma].nome);
  jogo.renderizarGrade();
}

/* ================================== 5. TECLADO ================================== */

const MOVIMENTOS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0]
};

/** Setas do teclado pedem ao servidor para andar 1 bloco. */
function tratarTecla(evento) {
  const movimento = MOVIMENTOS[evento.key];
  if (!movimento || !jogo.estaAtivo()) return;

  // Não rouba as setas de campos de texto/número
  const alvo = evento.target;
  if (alvo instanceof HTMLInputElement || alvo instanceof HTMLTextAreaElement || alvo instanceof HTMLSelectElement) return;

  evento.preventDefault();
  const [dx, dy] = movimento;
  if (jogo.podeMover(dx, dy)) {
    rede.enviar({ tipo: "mover", dx, dy });
  }
}
