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
 *
 * O mapa NÃO trafega pela rede: só a seed e o tamanho. O servidor e cada cliente
 * geram o mesmo mundo com o mesmo código (public/js/mundo.js).
 *
 * ---------------------------- PROTOCOLO (JSON) ----------------------------
 * Cliente → Servidor
 *   { tipo: "entrar", sala, nome, seed, tamanho }   entra (ou cria) uma sala
 *   { tipo: "mover", dx, dy }                       andar 1 bloco (dx/dy: -1, 0 ou 1)
 *   { tipo: "construir", construcao }               constrói (ex.: "bau") no bloco atual
 *   { tipo: "melhorar" }                            sobe 1 nível a construção do bloco atual
 *   { tipo: "destruir" }                            destrói a construção do bloco atual
 *
 * Servidor → Cliente
 *   { tipo: "entrou", papel, sala, seed, tamanho, meuId, hostId, jogadores, construcoes }
 *   { tipo: "jogador_entrou", jogador, casa }
 *   { tipo: "jogador_saiu", id }                    (as construções dele somem junto)
 *   { tipo: "jogador_moveu", id, x, y }
 *   { tipo: "construcao_criada", construcao }
 *   { tipo: "construcao_melhorada", id, nivel }
 *   { tipo: "construcao_removida", id, x, y, donoId }
 *   { tipo: "acao_ok" } | { tipo: "acao_negada", motivo }   resposta a construir/melhorar/destruir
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
import { CONSTRUCOES, BIOMAS_SEM_CONSTRUCAO } from "./public/js/config.js";

/* ============================== CONFIGURAÇÃO ============================== */

const PORTA = Number(process.env.PORT) || 3000;
const PASTA_PUBLICA = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");

const TAMANHO_MIN = 1;
const TAMANHO_MAX = 100;
const MAX_JOGADORES_POR_SALA = 8;
const INTERVALO_PING_MS = 30000; // detecta conexões mortas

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
function criarConstrucao(sala, dono, tipo, x, y) {
  const construcao = {
    id: sala.proximoIdConstrucao++,
    tipo,
    donoId: dono.id,
    donoNome: dono.nome,
    x,
    y,
    nivel: 1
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
    const seed = resolverSeed(msg.seed);
    sala = {
      codigo,
      seed,
      tamanho,
      hostId: null,
      matriz: gerarMundo(tamanho, seed),
      jogadores: new Map(),
      construcoes: new Map(),
      construcoesPorPosicao: new Map(),
      proximoIdConstrucao: 1
    };
    salas.set(codigo, sala);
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

  enviar(ws, {
    tipo: "entrou",
    papel,
    sala: sala.codigo,
    seed: sala.seed,
    tamanho: sala.tamanho,
    meuId: id,
    hostId: sala.hostId,
    jogadores: [...sala.jogadores.values()].map(jogadorPublico),
    construcoes: obterConstrucoes(sala)
  });
  transmitir(sala, { tipo: "jogador_entrou", jogador: jogadorPublico(jogador), casa }, id);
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

  jogador.x = novoX;
  jogador.y = novoY;
  transmitir(sala, { tipo: "jogador_moveu", id: jogador.id, x: novoX, y: novoY });
}

/* ================== CONSTRUIR / MELHORAR / DESTRUIR ================== */
// Os materiais (inventários) são controlados pelo cliente; o servidor valida as
// regras do MUNDO: onde dá para construir, de quem é a construção, níveis etc.

/** Constrói no bloco onde o jogador está. Só em blocos "nada", sem construção e fora da água. */
function tratarConstruir(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const tipo = msg.construcao;
  if (!Object.hasOwn(CONSTRUCOES, tipo) || tipo === "casa") {
    return negar(ws, "Construção inválida.");
  }

  const celula = sala.matriz[jogador.y][jogador.x];
  if (sala.construcoesPorPosicao.has(chavePosicao(jogador.x, jogador.y))) {
    return negar(ws, "Já existe uma construção neste bloco.");
  }
  if (celula.conteudo !== "nada") {
    return negar(ws, "Só é possível construir em blocos com 'nada'.");
  }
  if (BIOMAS_SEM_CONSTRUCAO.includes(celula.bioma)) {
    return negar(ws, "Não é possível construir na água.");
  }

  const construcao = criarConstrucao(sala, jogador, tipo, jogador.x, jogador.y);
  transmitir(sala, { tipo: "construcao_criada", construcao });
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
  enviar(ws, { tipo: "acao_ok" });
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
