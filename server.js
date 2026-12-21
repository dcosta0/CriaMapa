/**
 * server.js — Servidor HTTP + WebSocket do jogo.
 *
 * Responsabilidades:
 *  1. Servir os arquivos estáticos da pasta /public (o jogo em si).
 *  2. Gerenciar as salas: o primeiro jogador a usar um código de sala vira HOST
 *     (e define a seed e o tamanho do mapa); quem entrar depois vira GUEST.
 *  3. Validar e retransmitir os movimentos (o servidor é a autoridade das posições).
 *  4. Guardar as CONSTRUÇÕES de cada sala (casas, baús...) e validar construir,
 *     melhorar e destruir.
 *  5. Controlar o TEMPO da partida (escolhido pelo host), a PONTUAÇÃO (valor das
 *     construções de cada jogador) e o PLACAR final, quando a sala é encerrada.
 *  6. Manter o mundo vivo: coletar de árvores, pedras e animais pode destruí-los.
 *
 * O mapa NÃO trafega pela rede: só a seed e o tamanho. O servidor e cada cliente
 * geram o mesmo mundo com o mesmo código (public/js/mundo.js).
 *
 * ---------------------------- PROTOCOLO (JSON) ----------------------------
 * Cliente → Servidor
 *   { tipo: "entrar", sala, nome, seed, tamanho, duracao }   entra (ou cria) uma sala
 *                                                   (seed, tamanho e duracao em minutos: só do host)
 *   { tipo: "mover", dx, dy }                       andar 1 bloco (dx/dy: -1, 0 ou 1)
 *   { tipo: "construir", construcao }               coloca uma construção (ex.: "bau") no bloco atual
 *   { tipo: "coletar", acao }                       faz uma ação de coleta que depende do bloco
 *   { tipo: "melhorar" }                            sobe 1 nível a construção do bloco atual
 *   { tipo: "destruir" }                            destrói a construção do bloco atual
 *
 * Servidor → Cliente
 *   { tipo: "entrou", papel, sala, seed, tamanho, duracaoMin, restanteMs, meuId, hostId,
 *     jogadores, construcoes, alteracoes, pontos }
 *   { tipo: "jogador_entrou", jogador, casa }
 *   { tipo: "jogador_saiu", id }                    (as construções dele somem junto)
 *   { tipo: "jogador_moveu", id, x, y }
 *   { tipo: "construcao_criada", construcao }
 *   { tipo: "construcao_melhorada", id, nivel }
 *   { tipo: "construcao_removida", id, x, y, donoId }
 *   { tipo: "bloco_alterado", x, y, conteudo }      um objeto do mapa sumiu (conteudo: "nada")
 *   { tipo: "placar_parcial", pontos }              pontos atuais: { idDoJogador: pontos }
 *   { tipo: "fim_de_jogo", placar, vencedores }     acabou o tempo; a sala é encerrada
 *   { tipo: "acao_ok", destruido? } | { tipo: "acao_negada", motivo }
 *                                                   resposta a construir/melhorar/destruir/coletar
 *   { tipo: "sala_fechada", motivo }                o host saiu; a sala acabou
 *   { tipo: "erro", mensagem }                      entrada recusada
 * --------------------------------------------------------------------------
 */

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";

import { gerarMundo } from "./public/js/mundo.js";
import {
  CONSTRUCOES, ACOES_COLETA, BIOMAS_SEM_CONSTRUCAO, DURACAO_MIN_MINUTOS, DURACAO_MAX_MINUTOS
} from "./public/js/config.js";
import {
  acaoCombinaComBloco, motivoNaoPodeColocar, nivelInicial, somarPontos, motivoBloqueioDeMovimento
} from "./public/js/regras.js";

/* ============================== CONFIGURAÇÃO ============================== */

const PORTA = Number(process.env.PORT) || 3000;
const PASTA_PUBLICA = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");

const TAMANHO_MIN = 1;
const TAMANHO_MAX = 100;
const MAX_JOGADORES_POR_SALA = 8;
const INTERVALO_PING_MS = 30000; // detecta conexões mortas

// Só para testes: ESCALA_TEMPO=60 faz cada "minuto" de partida durar 1 segundo
const ESCALA_TEMPO = Number(process.env.ESCALA_TEMPO) || 1;

// Cores que identificam os jogadores no mapa
const CORES_JOGADORES = [
  "#ef4444", "#a855f7", "#ec4899", "#f97316",
  "#4f46e5", "#facc15", "#111827", "#14b8a6"
];

const TIPOS_MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

/* ============================ ARQUIVOS ESTÁTICOS ============================ */

/** Responde requisições HTTP servindo arquivos de /public (com proteção contra "../"). */
function servirArquivo(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    return res.end();
  }

  let caminhoUrl;
  try {
    caminhoUrl = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    res.writeHead(400);
    return res.end("Requisição inválida");
  }

  if (caminhoUrl.endsWith("/")) caminhoUrl += "index.html";

  const arquivo = path.normalize(path.join(PASTA_PUBLICA, caminhoUrl));
  if (!arquivo.startsWith(PASTA_PUBLICA + path.sep)) {
    res.writeHead(403);
    return res.end("Acesso negado");
  }

  fs.readFile(arquivo, (erro, dados) => {
    if (erro) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Não encontrado");
    }
    const tipo = TIPOS_MIME[path.extname(arquivo).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": tipo, "Cache-Control": "no-cache" });
    res.end(req.method === "HEAD" ? undefined : dados);
  });
}

/* ================================== SALAS ================================== */

/**
 * salas: código → {
 *   codigo, seed, tamanho, hostId,
 *   matriz,                 // o mundo (mesmo gerador do cliente)
 *   duracaoMin, fimEm,      // duração escolhida pelo host e o instante (ms) em que a partida acaba
 *   temporizador,           // setTimeout que encerra a partida
 *   alteracoes,             // Map("x,y" → conteudo): blocos que mudaram em relação à seed
 *   jogadores,              // Map(id → { id, nome, x, y, cor, ws })
 *   construcoes,            // Map(donoId → [construção, ...])  ← lista de cada jogador
 *   construcoesPorPosicao,  // Map("x,y" → construção)           ← consulta rápida por bloco
 *   proximoIdConstrucao
 * }
 * construção: { id, tipo, donoId, donoNome, x, y, nivel }
 */
const salas = new Map();
let proximoIdJogador = 1;

/** Limpa o nome digitado: remove caracteres de controle e limita o tamanho. */
function sanitizarNome(valor, id) {
  const nome = String(valor ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);
  return nome || `Jogador ${id}`;
}

/** Normaliza o código da sala: maiúsculas, só letras/números/-/_ (máx. 20). */
function sanitizarCodigo(valor) {
  return String(valor ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 20);
}

/** Seed ≤ 0, vazia ou inválida vira uma seed aleatória positiva. */
function resolverSeed(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero <= 0) {
    return Math.floor(Math.random() * 1000000) + 1;
  }
  return Math.min(Math.max(Math.trunc(numero), 1), 2147483647);
}

/** Escolhe a primeira cor ainda não usada na sala. */
function escolherCor(sala) {
  const usadas = new Set([...sala.jogadores.values()].map((j) => j.cor));
  return CORES_JOGADORES.find((cor) => !usadas.has(cor)) || CORES_JOGADORES[0];
}

/** Versão do jogador que pode ser enviada pela rede (sem o socket). */
function jogadorPublico(jogador) {
  return { id: jogador.id, nome: jogador.nome, x: jogador.x, y: jogador.y, cor: jogador.cor };
}

/* ================================ CONSTRUÇÕES ================================ */

const chavePosicao = (x, y) => `${x},${y}`;

/**
 * Registra uma construção na lista do dono e no índice por posição.
 * É por aqui que a casa de cada jogador também é criada.
 */
function criarConstrucao(sala, dono, tipo, x, y, nivel = 1) {
  const construcao = {
    id: sala.proximoIdConstrucao++,
    tipo,
    donoId: dono.id,
    donoNome: dono.nome,
    x,
    y,
    nivel
  };

  if (!sala.construcoes.has(dono.id)) sala.construcoes.set(dono.id, []);
  sala.construcoes.get(dono.id).push(construcao);
  sala.construcoesPorPosicao.set(chavePosicao(x, y), construcao);
  return construcao;
}

/** Remove a construção da lista do respectivo jogador e do índice por posição. */
function removerConstrucao(sala, construcao) {
  const lista = sala.construcoes.get(construcao.donoId) ?? [];
  const indice = lista.indexOf(construcao);
  if (indice >= 0) lista.splice(indice, 1);
  sala.construcoesPorPosicao.delete(chavePosicao(construcao.x, construcao.y));
}

/**
 * Lista as construções da sala (todas, ou só as de um dono).
 * Ponto de acesso para mecânicas futuras — não é exibido no frontend.
 */
export function obterConstrucoes(sala, donoId = null) {
  if (donoId !== null) return [...(sala.construcoes.get(donoId) ?? [])];
  return [...sala.construcoes.values()].flat();
}

/**
 * Esvazia o "Neste bloco" do mundo (objeto destruído ou coberto por uma construção).
 * Devolve true se o bloco realmente mudou.
 */
function limparConteudo(sala, x, y) {
  const celula = sala.matriz[y][x];
  if (celula.conteudo === "nada") return false;

  celula.conteudo = "nada";
  sala.alteracoes.set(chavePosicao(x, y), "nada");
  return true;
}

/** Blocos que mudaram desde a geração, no formato enviado aos clientes. */
function listarAlteracoes(sala) {
  return [...sala.alteracoes].map(([posicao, conteudo]) => {
    const [x, y] = posicao.split(",").map(Number);
    return { x, y, conteudo };
  });
}

/* ================================ PONTUAÇÃO ================================ */

/** Pontos de cada jogador da sala: { idDoJogador: pontos }. Vêm do valor das construções que ele tem. */
function calcularPontos(sala) {
  return Object.fromEntries(
    [...sala.jogadores.keys()].map((id) => [id, somarPontos(obterConstrucoes(sala, id))])
  );
}

function transmitirPontos(sala) {
  transmitir(sala, { tipo: "placar_parcial", pontos: calcularPontos(sala) });
}

/**
 * Fim do tempo: monta o placar (do maior para o menor), avisa todos, fecha a sala
 * e desconecta os jogadores. Se ninguém pontuou, não há vencedor.
 */
function encerrarPartida(sala) {
  if (salas.get(sala.codigo) !== sala) return; // já foi fechada

  const pontos = calcularPontos(sala);
  const placar = [...sala.jogadores.values()]
    .map((j) => ({ id: j.id, nome: j.nome, cor: j.cor, pontos: pontos[j.id] ?? 0 }))
    .sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome));

  const maior = placar[0]?.pontos ?? 0;
  const vencedores = maior > 0 ? placar.filter((p) => p.pontos === maior).map((p) => p.id) : [];

  transmitir(sala, { tipo: "fim_de_jogo", placar, vencedores });

  salas.delete(sala.codigo);
  for (const jogador of sala.jogadores.values()) {
    jogador.ws.jogador = null;
    jogador.ws.sala = null;
    jogador.ws.close();
  }
  sala.jogadores.clear();
}

/**
 * Escolhe o bloco onde um jogador nasce (e onde ficará a casa dele): o mais perto
 * do centro que seja terra, esteja vazio ("nada") e sem construção. Se não houver,
 * aceita qualquer bloco livre. Devolve null se o mapa não tiver mais espaço.
 */
function encontrarBlocoDeNascimento(sala) {
  const livre = (c) => !sala.construcoesPorPosicao.has(chavePosicao(c.x, c.y));
  const ideal = (c) => livre(c) && c.conteudo === "nada" && !BIOMAS_SEM_CONSTRUCAO.includes(c.bioma);

  for (const criterio of [ideal, livre]) {
    for (const celula of celulasPorDistanciaDoCentro(sala)) {
      if (criterio(celula)) return celula;
    }
  }
  return null;
}

/** Percorre o mapa em anéis, do centro para as bordas. */
function* celulasPorDistanciaDoCentro(sala) {
  const centro = Math.floor(sala.tamanho / 2);
  for (let raio = 0; raio < sala.tamanho; raio++) {
    for (let dy = -raio; dy <= raio; dy++) {
      for (let dx = -raio; dx <= raio; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== raio) continue;
        const x = centro + dx;
        const y = centro + dy;
        if (x >= 0 && y >= 0 && x < sala.tamanho && y < sala.tamanho) yield sala.matriz[y][x];
      }
    }
  }
}

/* ================================ MENSAGENS ================================ */

/** Envia um objeto JSON para um socket (se ainda estiver aberto). */
function enviar(ws, objeto) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(objeto));
}

/** Envia para todos da sala, opcionalmente exceto um jogador. */
function transmitir(sala, objeto, exceptoId = null) {
  for (const jogador of sala.jogadores.values()) {
    if (jogador.id !== exceptoId) enviar(jogador.ws, objeto);
  }
}

/** Recusa a entrada: avisa o cliente e fecha a conexão. */
function recusar(ws, mensagem) {
  enviar(ws, { tipo: "erro", mensagem });
  ws.close();
}

/** Nega um pedido de construir/melhorar/destruir (a conexão continua aberta). */
function negar(ws, motivo) {
  enviar(ws, { tipo: "acao_negada", motivo });
}

/* ============================ ENTRAR / SAIR / MOVER ============================ */

/** Entra numa sala. Se ela não existir, cria e o jogador vira HOST; senão vira GUEST. */
function tratarEntrar(ws, msg) {
  if (ws.jogador) return; // já está em uma sala

  const codigo = sanitizarCodigo(msg.sala);
  if (!codigo) {
    return recusar(ws, "Informe um código de sala (letras, números, - ou _).");
  }

  let sala = salas.get(codigo);
  let papel;

  if (!sala) {
    // Primeiro a chegar: vira host e define as regras do mundo
    const tamanho = Number(msg.tamanho);
    if (!Number.isInteger(tamanho) || tamanho < TAMANHO_MIN || tamanho > TAMANHO_MAX) {
      return recusar(ws, `O tamanho do mapa deve ser um inteiro entre ${TAMANHO_MIN} e ${TAMANHO_MAX}.`);
    }
    const duracaoMin = Number(msg.duracao);
    if (!Number.isInteger(duracaoMin) || duracaoMin < DURACAO_MIN_MINUTOS || duracaoMin > DURACAO_MAX_MINUTOS) {
      return recusar(ws, `A duração da partida deve ser um inteiro entre ${DURACAO_MIN_MINUTOS} e ${DURACAO_MAX_MINUTOS} minutos.`);
    }
    const duracaoMs = (duracaoMin * 60000) / ESCALA_TEMPO;
    const seed = resolverSeed(msg.seed);
    sala = {
      codigo,
      seed,
      tamanho,
      hostId: null,
      matriz: gerarMundo(tamanho, seed),
      duracaoMin,
      fimEm: Date.now() + duracaoMs,
      temporizador: null,
      alteracoes: new Map(),
      jogadores: new Map(),
      construcoes: new Map(),
      construcoesPorPosicao: new Map(),
      proximoIdConstrucao: 1
    };
    salas.set(codigo, sala);
    sala.temporizador = setTimeout(() => encerrarPartida(sala), duracaoMs); // o tempo começa agora
    papel = "host";
  } else {
    if (sala.jogadores.size >= MAX_JOGADORES_POR_SALA) {
      return recusar(ws, "Essa sala está cheia.");
    }
    papel = "guest";
  }

  // Cada jogador nasce num bloco próprio, onde fica a casa dele
  const bloco = encontrarBlocoDeNascimento(sala);
  if (!bloco) {
    return recusar(ws, "O mapa não tem mais espaço para a casa de outro jogador.");
  }

  const id = proximoIdJogador++;
  const jogador = {
    id,
    nome: sanitizarNome(msg.nome, id),
    x: bloco.x,
    y: bloco.y,
    cor: escolherCor(sala),
    ws
  };

  if (papel === "host") sala.hostId = id;
  sala.jogadores.set(id, jogador);
  ws.jogador = jogador;
  ws.sala = sala;

  const casa = criarConstrucao(sala, jogador, "casa", bloco.x, bloco.y);
  const blocoMudou = limparConteudo(sala, bloco.x, bloco.y); // só acontece se não havia bloco vazio livre

  enviar(ws, {
    tipo: "entrou",
    papel,
    sala: sala.codigo,
    seed: sala.seed,
    tamanho: sala.tamanho,
    duracaoMin: sala.duracaoMin,
    restanteMs: Math.max(0, sala.fimEm - Date.now()),
    meuId: id,
    hostId: sala.hostId,
    jogadores: [...sala.jogadores.values()].map(jogadorPublico),
    construcoes: obterConstrucoes(sala),
    alteracoes: listarAlteracoes(sala),
    pontos: calcularPontos(sala)
  });
  if (blocoMudou) transmitir(sala, { tipo: "bloco_alterado", x: bloco.x, y: bloco.y, conteudo: "nada" }, id);
  transmitir(sala, { tipo: "jogador_entrou", jogador: jogadorPublico(jogador), casa }, id);
  transmitirPontos(sala);
}

/**
 * Remove o jogador da sala. Se for o host, a sala é fechada e todos os guests
 * são desconectados; caso contrário, as construções de quem saiu são removidas
 * (os dados dele somem junto) e os outros são avisados.
 */
function sairDaSala(ws) {
  const jogador = ws.jogador;
  const sala = ws.sala;
  if (!jogador || !sala) return;

  ws.jogador = null;
  ws.sala = null;
  sala.jogadores.delete(jogador.id);

  if (jogador.id === sala.hostId) {
    clearTimeout(sala.temporizador);
    salas.delete(sala.codigo);
    for (const outro of sala.jogadores.values()) {
      outro.ws.jogador = null;
      outro.ws.sala = null;
      enviar(outro.ws, { tipo: "sala_fechada", motivo: "O host saiu e a sala foi fechada." });
      outro.ws.close();
    }
    sala.jogadores.clear();
  } else {
    for (const construcao of obterConstrucoes(sala, jogador.id)) {
      sala.construcoesPorPosicao.delete(chavePosicao(construcao.x, construcao.y));
    }
    sala.construcoes.delete(jogador.id);
    transmitir(sala, { tipo: "jogador_saiu", id: jogador.id });
    transmitirPontos(sala);
  }
}

/** Move o jogador 1 bloco (se for válido) e avisa todos da sala, inclusive ele. */
function tratarMover(ws, msg) {
  const jogador = ws.jogador;
  const sala = ws.sala;
  if (!jogador || !sala) return;

  const { dx, dy } = msg;
  const passoValido =
    Number.isInteger(dx) && Number.isInteger(dy) && Math.abs(dx) + Math.abs(dy) === 1;
  if (!passoValido) return;

  const novoX = jogador.x + dx;
  const novoY = jogador.y + dy;
  if (novoX < 0 || novoY < 0 || novoX >= sala.tamanho || novoY >= sala.tamanho) return;

  // O oceano só é acessível a partir de um porto (ou de dentro do próprio oceano)
  const origemTemPorto =
    sala.construcoesPorPosicao.get(chavePosicao(jogador.x, jogador.y))?.tipo === "porto";
  if (motivoBloqueioDeMovimento(sala.matriz[jogador.y][jogador.x], sala.matriz[novoY][novoX], origemTemPorto)) return;

  jogador.x = novoX;
  jogador.y = novoY;
  transmitir(sala, { tipo: "jogador_moveu", id: jogador.id, x: novoX, y: novoY });
}

/* ================== CONSTRUIR / MELHORAR / DESTRUIR ================== */
// Os materiais (inventários) são controlados pelo cliente; o servidor valida as
// regras do MUNDO: onde dá para construir, de quem é a construção, níveis etc.

/**
 * Coloca uma construção no bloco onde o jogador está. As regras do terreno (bloco "nada",
 * bioma, porto ao lado do oceano...) vêm de regras.js. A pedreira sobre pedra nasce no
 * nível 2 e a pedra some; toda construção deixa o bloco como "nada" por baixo.
 */
function tratarConstruir(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const tipo = msg.construcao;
  if (!Object.hasOwn(CONSTRUCOES, tipo) || tipo === "casa") {
    return negar(ws, "Construção inválida.");
  }

  const { x, y } = jogador;
  const existe = sala.construcoesPorPosicao.has(chavePosicao(x, y));
  const motivo = motivoNaoPodeColocar(tipo, sala.matriz, x, y, existe);
  if (motivo) return negar(ws, motivo);

  const nivel = nivelInicial(tipo, sala.matriz[y][x]); // antes de limpar o conteúdo
  const construcao = criarConstrucao(sala, jogador, tipo, x, y, nivel);

  if (limparConteudo(sala, x, y)) {
    transmitir(sala, { tipo: "bloco_alterado", x, y, conteudo: "nada" });
  }
  transmitir(sala, { tipo: "construcao_criada", construcao });
  transmitirPontos(sala);
  enviar(ws, { tipo: "acao_ok" });
}

/** Devolve a construção do bloco atual se ela for do jogador (ou nega o pedido). */
function obterConstrucaoDoJogador(ws) {
  const { jogador, sala } = ws;
  const construcao = sala.construcoesPorPosicao.get(chavePosicao(jogador.x, jogador.y));
  if (!construcao) {
    negar(ws, "Não há construção neste bloco.");
    return null;
  }
  if (construcao.donoId !== jogador.id) {
    negar(ws, `Esta construção pertence a ${construcao.donoNome}.`);
    return null;
  }
  return construcao;
}

/** Sobe 1 nível da construção do bloco atual (até o último nível definido). */
function tratarMelhorar(ws) {
  if (!ws.jogador || !ws.sala) return;
  const construcao = obterConstrucaoDoJogador(ws);
  if (!construcao) return;

  if (construcao.nivel >= CONSTRUCOES[construcao.tipo].niveis.length) {
    return negar(ws, "Esta construção já está no nível máximo.");
  }

  construcao.nivel++;
  transmitir(ws.sala, { tipo: "construcao_melhorada", id: construcao.id, nivel: construcao.nivel });
  transmitirPontos(ws.sala);
  enviar(ws, { tipo: "acao_ok" });
}

/** Destrói a construção do bloco atual e a tira da lista do dono. A casa não pode ser destruída. */
function tratarDestruir(ws) {
  if (!ws.jogador || !ws.sala) return;
  const construcao = obterConstrucaoDoJogador(ws);
  if (!construcao) return;

  if (!CONSTRUCOES[construcao.tipo].destruivel) {
    return negar(ws, "Esta construção não pode ser destruída.");
  }

  removerConstrucao(ws.sala, construcao);
  transmitir(ws.sala, {
    tipo: "construcao_removida",
    id: construcao.id,
    x: construcao.x,
    y: construcao.y,
    donoId: construcao.donoId
  });
  transmitirPontos(ws.sala); // a construção destruída deixa de valer pontos
  enviar(ws, { tipo: "acao_ok" });
}

/* ================================== COLETAR ================================== */

/**
 * Ação de coleta que depende do que há no bloco (árvore, pedra, animais). O servidor
 * confere se a ação cabe neste bloco e sorteia se o objeto some depois (chanceDestruir).
 * Se sumir, o bloco vira "nada" para todos. O ganho de itens é do cliente.
 */
function tratarColetar(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const acao = ACOES_COLETA.find((a) => a.id === msg.acao);
  if (!acao || acao.qualquerConteudo) return negar(ws, "Ação inválida.");

  const { x, y } = jogador;
  const celula = sala.matriz[y][x];
  if (!acaoCombinaComBloco(acao, celula, sala.construcoesPorPosicao.has(chavePosicao(x, y)))) {
    return negar(ws, "Essa ação não é mais possível neste bloco.");
  }

  const destruido = Math.random() < (acao.chanceDestruir ?? 0);
  if (destruido && limparConteudo(sala, x, y)) {
    transmitir(sala, { tipo: "bloco_alterado", x, y, conteudo: "nada" });
  }
  enviar(ws, { tipo: "acao_ok", destruido });
}

/* ================================ WEBSOCKET ================================ */

const servidor = http.createServer(servirArquivo);
const wss = new WebSocketServer({ server: servidor, maxPayload: 1024 });

wss.on("connection", (ws) => {
  ws.vivo = true;
  ws.on("pong", () => { ws.vivo = true; });

  ws.on("message", (bruto) => {
    let msg;
    try {
      msg = JSON.parse(bruto.toString());
    } catch {
      return; // ignora lixo
    }
    if (!msg || typeof msg.tipo !== "string") return;

    switch (msg.tipo) {
      case "entrar": tratarEntrar(ws, msg); break;
      case "mover": tratarMover(ws, msg); break;
      case "construir": tratarConstruir(ws, msg); break;
      case "coletar": tratarColetar(ws, msg); break;
      case "melhorar": tratarMelhorar(ws); break;
      case "destruir": tratarDestruir(ws); break;
    }
  });

  ws.on("close", () => sairDaSala(ws));
  ws.on("error", () => { /* o evento "close" faz a limpeza */ });
});

// Derruba conexões que pararam de responder (ex.: celular que perdeu o Wi-Fi)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.vivo) { ws.terminate(); continue; }
    ws.vivo = false;
    ws.ping();
  }
}, INTERVALO_PING_MS);

servidor.listen(PORTA, () => {
  console.log("\nServidor rodando!");
  console.log(`  Neste computador: http://localhost:${PORTA}`);
  for (const interfaces of Object.values(os.networkInterfaces())) {
    for (const i of interfaces ?? []) {
      if (i.family === "IPv4" && !i.internal) {
        console.log(`  Na mesma rede:    http://${i.address}:${PORTA}`);
      }
    }
  }
  console.log("");
});
