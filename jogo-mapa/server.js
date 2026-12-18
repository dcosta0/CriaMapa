"use strict";

/**
 * server.js — Servidor HTTP + WebSocket do jogo.
 *
 * Responsabilidades:
 *  1. Servir os arquivos estáticos da pasta /public (o jogo em si).
 *  2. Gerenciar as salas: o primeiro jogador a usar um código de sala vira HOST
 *     (e define a seed e o tamanho do mapa); quem entrar depois vira GUEST.
 *  3. Validar e retransmitir os movimentos (o servidor é a autoridade das posições).
 *
 * O mapa NÃO trafega pela rede: só a seed e o tamanho. Cada cliente gera o mesmo
 * mundo localmente, porque a geração é determinística.
 *
 * ---------------------------- PROTOCOLO (JSON) ----------------------------
 * Cliente → Servidor
 *   { tipo: "entrar", sala, nome, seed, tamanho }   entra (ou cria) uma sala
 *   { tipo: "mover",  dx, dy }                      andar 1 bloco (dx/dy: -1, 0 ou 1)
 *
 * Servidor → Cliente
 *   { tipo: "entrou", papel, sala, seed, tamanho, meuId, hostId, jogadores: [...] }
 *   { tipo: "jogador_entrou", jogador }
 *   { tipo: "jogador_saiu",   id }
 *   { tipo: "jogador_moveu",  id, x, y }
 *   { tipo: "sala_fechada",   motivo }              o host saiu; a sala acabou
 *   { tipo: "erro",           mensagem }            entrada recusada
 * --------------------------------------------------------------------------
 */

const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { WebSocketServer } = require("ws");

/* ============================== CONFIGURAÇÃO ============================== */

const PORTA = Number(process.env.PORT) || 3000;
const PASTA_PUBLICA = path.join(__dirname, "public");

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
 * salas: código → { codigo, seed, tamanho, hostId, jogadores: Map(id → jogador) }
 * jogador: { id, nome, x, y, cor, ws }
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
    sala = { codigo, seed: resolverSeed(msg.seed), tamanho, hostId: null, jogadores: new Map() };
    salas.set(codigo, sala);
    papel = "host";
  } else {
    if (sala.jogadores.size >= MAX_JOGADORES_POR_SALA) {
      return recusar(ws, "Essa sala está cheia.");
    }
    papel = "guest";
  }

  const id = proximoIdJogador++;
  const jogador = {
    id,
    nome: sanitizarNome(msg.nome, id),
    x: Math.floor(sala.tamanho / 2), // todos começam no centro do mapa
    y: Math.floor(sala.tamanho / 2),
    cor: escolherCor(sala),
    ws
  };

  if (papel === "host") sala.hostId = id;
  sala.jogadores.set(id, jogador);
  ws.jogador = jogador;
  ws.sala = sala;

  enviar(ws, {
    tipo: "entrou",
    papel,
    sala: sala.codigo,
    seed: sala.seed,
    tamanho: sala.tamanho,
    meuId: id,
    hostId: sala.hostId,
    jogadores: [...sala.jogadores.values()].map(jogadorPublico)
  });
  transmitir(sala, { tipo: "jogador_entrou", jogador: jogadorPublico(jogador) }, id);
}

/**
 * Remove o jogador da sala. Se for o host, a sala é fechada e todos os guests
 * são desconectados; caso contrário, os outros só são avisados.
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
