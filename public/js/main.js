/**
 * main.js — Ponto de entrada: liga a rede, o jogo, os inventários, as ações e as habilidades.
 *
 * Fluxo:
 *   formulário → rede.entrar() → servidor responde "entrou" (host ou guest) com o mundo,
 *     os jogadores e as construções (inclusive a casa de cada um)
 *   setas do teclado → pedido de movimento → servidor confirma "jogador_moveu"
 *   construir / melhorar / destruir → pedido ao servidor → "acao_ok" ou "acao_negada"
 *
 * Organização do arquivo:
 *   1. Inicialização
 *   2. Entrar / sair da partida
 *   3. Mensagens do servidor
 *   4. Meu bloco mudou
 *   5. Teclado
 */

import {
  TAMANHO_MIN, TAMANHO_MAX, CONSTRUCOES, DURACAO_MIN_MINUTOS, DURACAO_MAX_MINUTOS, EVENTOS_NATURAIS
} from "./config.js";
import { Rede } from "./rede.js";
import * as jogo from "./jogo.js";
import * as inventario from "./inventario.js";
import * as armazenamento from "./armazenamento.js";
import * as construcoes from "./construcoes.js";
import * as acoes from "./acoes.js";
import * as habilidades from "./habilidades.js";
import * as producao from "./producao.js";
import * as refinaria from "./refinaria.js";
import * as saque from "./saque.js";
<<<<<<< HEAD
import * as correio from "./correio.js";
import * as transporte from "./transporte.js";
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
import * as ui from "./ui.js";

/* ============================== 1. INICIALIZAÇÃO ============================== */

const rede = new Rede({ aoMensagem: tratarMensagem, aoFechar: tratarFechamento });

/** Redesenha os painéis que dependem do bloco atual e do que o jogador tem. */
function atualizarPaineisDoBloco() {
  acoes.atualizarAcoes();
  armazenamento.atualizarArmazenamento();
}

// Cada coleta alimenta a árvore de habilidades
acoes.inicializarAcoes(({ acao, item, qtd, destruido }) => {
  if (qtd > 0) habilidades.registrarAcao(item, qtd);
  if (destruido && acao.id === "cortar_arvore") habilidades.registrarDerrubada();
});

// Construir/melhorar/destruir conversam com o servidor
construcoes.inicializarConstrucoes({
  enviar: (mensagem) => rede.enviar(mensagem),
  aoAtualizar: atualizarPaineisDoBloco
});

// Saqueadores do acampamento (animação, roubo e entrega)
saque.inicializarSaque({
  enviar: (mensagem) => rede.enviar(mensagem),
  aoAtualizar: atualizarPaineisDoBloco
});
<<<<<<< HEAD
correio.inicializarCorreio({ enviar: (msg) => rede.enviar(msg) });
transporte.inicializarTransporte({
  enviar: (mensagem) => rede.enviar(mensagem),
  aoAtualizar: atualizarPaineisDoBloco
});
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972

// Qualquer mudança de inventário ou missão concluída pode liberar/bloquear ações
inventario.ouvirMudancas(() => {
  sincronizarSapato();
  atualizarBussola();
  atualizarPaineisDoBloco();
});
habilidades.ouvirConclusaoDeMissoes(atualizarPaineisDoBloco);

ui.ouvirFormulario(tentarEntrar);
ui.ouvirSair(sairDaPartida);
window.addEventListener("keydown", tratarTecla);

// Estado inicial das abas (antes de entrar em qualquer sala)
inventario.renderizarInventario();
habilidades.reiniciarHabilidades();
jogo.renderizarGrade();
atualizarPaineisDoBloco();

/* =========================== 2. ENTRAR / SAIR DA PARTIDA =========================== */

/** Avisa o servidor quando o jogador passa a ter (ou deixa de ter) sapato: muda a velocidade dele. */
let sapatoEnviado = false;
function sincronizarSapato() {
  if (!jogo.estaAtivo()) return;
  const tem = inventario.inventarioJogador.contarReal("sapato") > 0;
  if (tem === sapatoEnviado) return;
  sapatoEnviado = tem;
  rede.enviar({ tipo: "sapato", tem });
}

/** Valida o formulário e pede ao servidor para entrar (ou criar) a sala. */
function tentarEntrar(dados) {
  const tamanho = Number(dados.tamanho);

  if (!dados.sala) {
    return ui.mostrarMensagem("Informe um código de sala.", "erro");
  }
  if (!Number.isInteger(tamanho) || tamanho < TAMANHO_MIN || tamanho > TAMANHO_MAX) {
    return ui.mostrarMensagem(`O tamanho do mapa deve ser um inteiro entre ${TAMANHO_MIN} e ${TAMANHO_MAX}.`, "erro");
  }

  const duracao = Number(dados.duracao);
  if (!Number.isInteger(duracao) || duracao < DURACAO_MIN_MINUTOS || duracao > DURACAO_MAX_MINUTOS) {
    return ui.mostrarMensagem(
      `A duração deve ser um inteiro entre ${DURACAO_MIN_MINUTOS} e ${DURACAO_MAX_MINUTOS} minutos.`, "erro"
    );
  }

  // Eventos naturais (só valem se esta pessoa for criar a sala)
  const { min, max } = EVENTOS_NATURAIS.limiteSeg;
  const eventos = { ativo: !!dados.eventosAtivos, min: Number(dados.eventosMin), max: Number(dados.eventosMax) };
  if (eventos.ativo) {
    if (!(eventos.min >= min && eventos.max <= max)) {
      return ui.mostrarMensagem(`O intervalo dos eventos naturais deve ficar entre ${min} e ${max} segundos.`, "erro");
    }
    if (eventos.min > eventos.max) {
      return ui.mostrarMensagem("No intervalo dos eventos naturais, o mínimo não pode passar do máximo.", "erro");
    }
  }

  ui.mostrarMensagem("Conectando…", "info");
  ui.definirConectando(true);
  rede.entrar({
    sala: dados.sala,
    nome: dados.nome,
    seed: Number(dados.seed) || 0,
    tamanho,
    duracao,
    eventos,
    geracao: dados.geracao
  });
}

/** O jogador clicou em "Sair da partida": fecha a conexão e volta ao formulário. */
function sairDaPartida() {
  rede.sair(); // se for o host, o servidor fecha a sala para todos
  voltarAoLobby("Você saiu da partida.", "info");
}

/** Limpa o jogo e mostra de novo o formulário de entrada. */
function voltarAoLobby(mensagem, tipo) {
  acoes.reiniciarPesca();
  acoes.cancelarModoSaque();
  saque.reiniciarSaques();
<<<<<<< HEAD
  transporte.reiniciarTransportes();
  correio.reiniciarCorreio();
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  producao.pararProducao();
  jogo.encerrarJogo();
  construcoes.reiniciarPendencias();
  inventario.limparInventarios();
  refinaria.limparRefinarias();
  habilidades.reiniciarHabilidades();
  atualizarPaineisDoBloco();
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
      jogo.adicionarConstrucao(msg.casa);
      atualizarListaDeJogadores();
      ui.mostrarToast(`👋 ${msg.jogador.nome} entrou na sala`);
      break;

    case "jogador_saiu": {
      const saiu = jogo.obterJogadores().find((j) => j.id === msg.id);
      jogo.removerJogador(msg.id); // leva junto as construções dele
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

    case "construcao_criada":
      jogo.adicionarConstrucao(msg.construcao);
      atualizarPaineisDoBloco();
      break;

    case "construcao_melhorada":
      jogo.melhorarConstrucao(msg.id, msg.nivel, msg.melhorias, msg.extensaoAtiva);
      atualizarPaineisDoBloco();
      break;

    case "muros_adicionados":
      jogo.adicionarMuros(msg.muros);
      atualizarPaineisDoBloco();
      break;

    case "muros_removidos":
      jogo.removerMuros(msg.celulas);
      atualizarPaineisDoBloco();
      break;

    case "desafios_atualizados":
      jogo.definirDesafios(msg.desafios);
      if (msg.concluidoPorId !== jogo.obterMeuId()) {
        ui.mostrarToast(`🎯 ${msg.concluidoPor} concluiu o desafio ${msg.indice + 1} do mercado: ele foi trocado por outro.`);
      }
      atualizarPaineisDoBloco();
      break;

    case "evento_natural":
      aoEventoNatural(msg);
      break;

    case "construcao_consertada":
      jogo.consertarConstrucao(msg.id);
      atualizarPaineisDoBloco();
      break;

    case "construcao_removida":
<<<<<<< HEAD
      transporte.cancelarTransportesDe(msg.id);
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
      if (msg.guerreiros && msg.donoId === jogo.obterMeuId()) { // guerreiros destruíram uma construção MINHA
        const destruida = jogo.obterConstrucaoPorId(msg.id);
        inventario.removerArmazenamento(msg.id);
        refinaria.removerRefinaria(msg.id);
        ui.mostrarToast(`🤺 Guerreiros destruíram sua ${destruida ? CONSTRUCOES[destruida.tipo].nome : "construção"}!`);
      }
      jogo.removerConstrucao(msg.id);
      atualizarPaineisDoBloco();
      break;

    case "placar_parcial":
      jogo.atualizarPontos(msg.pontos);
      atualizarListaDeJogadores();
      break;

    case "natural_atualizado":
      jogo.atualizarNatural(msg.id, { ...(msg.slots && { slots: msg.slots }), ...(msg.trocas && { trocas: msg.trocas }), ...(msg.pegaram && { pegaram: msg.pegaram }) });
      atualizarPaineisDoBloco();
      break;

    case "armazem_atualizado":
      jogo.atualizarNatural(msg.id, { slots: msg.slots });
      atualizarPaineisDoBloco();
      break;

    case "decoracao_atualizada":
      jogo.atualizarDecoracoes(msg.x, msg.y, msg.itens);
      atualizarPaineisDoBloco();
      break;

    case "bloco_alterado":
      jogo.alterarConteudo(msg.x, msg.y, msg.conteudo);
      atualizarPaineisDoBloco();
      break;

    case "saque_pedido": // alguém saqueou uma construção minha
      saque.atenderPedido(msg);
      break;

    case "explorar_resultado": // o que meus exploradores acharam num bloco
      saque.receberExploracao(msg);
      break;

<<<<<<< HEAD
    case "carta_recebida": // alguém me mandou uma carta
      correio.receberCarta(msg);
      break;

    case "carta_devolvida": // minha carta voltou (casa do destinatário cheia)
      correio.receberDevolucao(msg);
      break;

    case "armazem_deposito_resultado": // a montaria da minha fazenda chegou a um armazém
      transporte.receberDeposito(msg);
      break;

=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
    case "saque_resultado": // resultado dos MEUS saqueadores/guerreiros
      saque.receberResultado(msg);
      break;

    case "fim_de_jogo":
      rede.sair();
      voltarAoLobby("⏱️ O tempo acabou!", "info");
      ui.mostrarPlacarFinal(msg.placar, msg.vencedores);
      break;

    case "acao_ok":
      construcoes.tratarResultado(true, null, msg);
      break;

    case "acao_negada":
      construcoes.tratarResultado(false, msg.motivo, msg);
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
  sapatoEnviado = false; // a conexão nova começa sem sapato
  acoes.reiniciarPesca();
  acoes.cancelarModoSaque();
  saque.reiniciarSaques();
<<<<<<< HEAD
  transporte.reiniciarTransportes();
  correio.reiniciarCorreio();
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  jogo.iniciarJogo(msg);
  construcoes.reiniciarPendencias();
  inventario.limparInventarios();
  refinaria.limparRefinarias();
  habilidades.reiniciarHabilidades();
  inventario.inventarioJogador.adicionar("mercado_desafios", 1); // todo jogador começa com um mercado de desafios

  // Sala chamada "teste": recursos ilimitados e todas as habilidades concluídas
  const modoTeste = String(msg.sala ?? "").trim().toLowerCase() === "teste";
  inventario.definirModoTeste(modoTeste);
  if (modoTeste) {
    habilidades.concluirTodas();
    ui.mostrarToast("🧪 Sala de teste: recursos ilimitados e todas as habilidades liberadas");
  }

  // A casa já existe no bloco onde nasci: cria o armazenamento dela
  const casa = jogo.obterMinhaCasa();
  if (casa) inventario.criarArmazenamento(casa.id, CONSTRUCOES.casa.niveis[0].slots);

  ui.mostrarSalaAtiva(msg);
  producao.iniciarProducao();
  producao.ouvirAterro((id, pontos, unidades) => {
    rede.enviar({ tipo: "aterro", id, pontos });
    ui.mostrarToast(`🗑️ Aterro destruiu ${unidades} itens` + (pontos ? `: +${pontos} pontos` : " (sem pontos)"));
  });
  atualizarListaDeJogadores();
  aoMeuBlocoMudar(false);
  atualizarBussola();
}

/** Bússola: com ela no inventário, o topo do mapa sempre mostra a coordenada da minha casa. */
function atualizarBussola() {
  const elBussola = document.getElementById("infoBussola");
  const casa = jogo.estaAtivo() ? jogo.obterMinhaCasa() : null;
<<<<<<< HEAD
  const temBussola = !!casa && inventario.inventarioJogador.contarReal("bussola") > 0;
=======
  const temBussola = !!casa && inventario.inventarioJogador.contar("bussola") > 0;
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  elBussola.hidden = !temBussola;
  if (temBussola) elBussola.textContent = `🧭 Casa: ${casa.x}, ${casa.y}`;
}

function atualizarListaDeJogadores() {
  ui.atualizarListaJogadores(
    jogo.obterJogadores(), jogo.obterMeuId(), jogo.obterHostId(),
    new Map(jogo.obterJogadores().map((j) => [j.id, jogo.obterPontos(j.id)]))
  );
}

/* ============================== 4. MEU BLOCO MUDOU ============================== */

/**
 * Chamado ao nascer no mapa (contarPasso = false) e a cada passo confirmado
 * (contarPasso = true): atualiza missões, ações, armazenamento e a grade.
 */
/** Chuva, tempestade, terremoto ou queimada: aplica no mundo local e avisa o jogador. */
function aoEventoNatural(msg) {
  const regra = EVENTOS_NATURAIS.tipos[msg.evento];
  if (!regra) return;
  const resumo = jogo.aplicarEventoNatural(msg);
  const onde = `(${msg.x}, ${msg.y}) a (${msg.x + msg.lado - 1}, ${msg.y + msg.lado - 1})`;
  let texto = `${regra.icone} ${regra.nome} na área ${onde}`;

  if (resumo.mudaram !== undefined) {
    texto += resumo.mudaram ? `: ${resumo.mudaram} bloco(s) mudaram de bioma.` : ": nenhum bioma mudou.";
  } else if (resumo.queimados !== undefined) {
    texto += `: ${resumo.queimados} bloco(s) queimados.`;
  } else {
    const minhas = resumo.danificadas.filter((c) => c.donoId === jogo.obterMeuId());
    texto += `: ${resumo.danificadas.length} construção(ões) danificada(s)`;
    if (minhas.length) texto += ` — ${minhas.length} sua(s)! Vá até elas e use "Consertar".`;
    else texto += ".";
  }
  ui.mostrarToast(texto);
  atualizarPaineisDoBloco();
}

function aoMeuBlocoMudar(contarPasso) {
  const bloco = jogo.obterBlocoAtual();
  if (!bloco) return;

  if (contarPasso) {
    habilidades.registrarPasso(bloco.bioma);
  } else {
    habilidades.registrarVisita(bloco.bioma);
  }

  if (bloco.conteudo === "animais") habilidades.registrarBlocoComAnimais(bloco.x, bloco.y);

  atualizarPaineisDoBloco();
  jogo.renderizarGrade();
}

/* ================================== 5. TECLADO ================================== */

const MOVIMENTOS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  // W A S D (pelo código da tecla, funciona em qualquer layout/caps lock)
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0]
};

/** Setas ou WASD pedem ao servidor para andar 1 bloco. */
function tratarTecla(evento) {
  if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
  const movimento = MOVIMENTOS[evento.code] ?? MOVIMENTOS[evento.key];
  if (!movimento || !jogo.estaAtivo()) return;

  // Não rouba as setas de campos de texto/número
  const alvo = evento.target;
  if (alvo instanceof HTMLInputElement || alvo instanceof HTMLTextAreaElement || alvo instanceof HTMLSelectElement) return;

  evento.preventDefault();
  const [dx, dy] = movimento;
  const motivo = jogo.motivoBloqueioMovimento(dx, dy);
  if (motivo === null) {
    rede.enviar({ tipo: "mover", dx, dy });
  } else if (motivo !== "limite") {
    ui.mostrarToast(motivo);
  }
}
