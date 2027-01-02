/**
 * server.js — Servidor HTTP + WebSocket do jogo.
 *
 * Responsabilidades:
 *  1. Servir os arquivos estáticos da pasta /public (o jogo em si).
 *  2. Gerenciar as salas: o primeiro jogador a usar um código de sala vira HOST
 *     (e define a seed e o tamanho do mapa); quem entrar depois vira GUEST.
 *  3. Validar e retransmitir os movimentos (o servidor é a autoridade das posições).
 *  4. Guardar as CONSTRUÇÕES de cada sala (casas, armazéns...) e validar construir,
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
 *   { tipo: "entrar", sala, nome, seed, tamanho, duracao, geracao }   entra (ou cria) uma sala
 *                                                   (seed, tamanho e duracao em minutos: só do host)
 *   { tipo: "mover", dx, dy }                       andar 1 bloco (dx/dy: -1, 0 ou 1)
 *   { tipo: "construir", construcao }               coloca uma construção (ex.: "bau") no bloco atual
 *   { tipo: "coletar", acao }                       faz uma ação de coleta que depende do bloco
 *   { tipo: "pegar_natural", indice }               pega um item de monumento/templo sem dono
 *   { tipo: "guardar", item, qtd } / { tipo: "retirar", indice }   usa o armazém do bloco (de qualquer dono)
 *   { tipo: "aterro", id, pontos }                  pontos ganhos ao destruir itens no aterro
 *   { tipo: "trocar", indice }                      faz uma troca com o mercador do bloco
 *   { tipo: "decorar", item, missaoNatal? }         põe uma decoração (item com decoracao: true) no bloco atual
 *   { tipo: "coletar_decoracao", indice, item }     tira uma decoração do bloco atual (de qualquer jogador)
 *   { tipo: "pegar_presente" }                      pega o presente da árvore natalina do bloco (1 por jogador)
 *   { tipo: "saque", acampamento, alvo, missao? }   saqueadores (padrão) ou guerreiros ("guerreiros") chegaram ao alvo
 *   { tipo: "explorar", acampamento, x, y }         os exploradores chegaram ao bloco (x, y) perto do acampamento
 *   { tipo: "saque_entrega", saqueId, itens }       (do dono do alvo) o que foi tirado: { item: qtd }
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
 *   { tipo: "decoracao_atualizada", x, y, itens }   as decorações de um bloco mudaram (lista completa)
 *   { tipo: "bloco_alterado", x, y, conteudo }      um objeto do mapa sumiu (conteudo: "nada")
 *   { tipo: "placar_parcial", pontos }              pontos atuais: { idDoJogador: pontos }
 *   { tipo: "fim_de_jogo", placar, vencedores }     acabou o tempo; a sala é encerrada
 *   { tipo: "natural_atualizado", id, slots? | trocas? | pegaram? }  alguém pegou um item / fez uma troca em um bloco especial
 *   { tipo: "acao_ok", destruido?, item?, qtd? } | { tipo: "acao_negada", motivo }
 *                                                   resposta a construir/melhorar/destruir/coletar
 *   { tipo: "saque_pedido", saqueId, construcao, max }  (ao dono do alvo) tire até `max` unidades aleatórias
 *   { tipo: "saque_resultado", acampamento, sucesso, itens }  (a quem saqueou ou atacou) resultado
 *   { tipo: "explorar_resultado", acampamento, x, y, conteudo }  o que havia no bloco (e foi removido); null = nada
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

import { gerarMundo, aplicarUmidade } from "./public/js/mundo.js";
import {
  ESPERA_PASSO_MS, ESPERA_PASSO_SAPATO_MS, ESPERA_PASSO_OCEANO_MS,
  CHANCE_ESTRUTURA_NATURAL, SLOTS_ESTRUTURA_NATURAL, TESOURO_NATURAL, SAQUE, GUERREIROS, EXPLORADORES,
  MAX_DECORACOES_POR_BLOCO, EVENTOS_NATURAIS, MERCADO_DESAFIOS, TIPOS_DE_GERACAO, GERACAO_PADRAO
} from "./public/js/config.js";
import {
  CONSTRUCOES, ITENS, MAX_POR_SLOT, MAX_CARACTERES_CARTA, ACOES_COLETA, BIOMAS_SEM_CONSTRUCAO, DURACAO_MIN_MINUTOS, DURACAO_MAX_MINUTOS
} from "./public/js/config.js";
import {
  acaoCombinaComBloco, motivoNaoPodeColocar, nivelInicial, somarPontos, motivoBloqueioDeMovimento, opcoesDeMuro,
  chanceDeDestruir, sortearTrocasDoMercador, podeSerSaqueada, sortearUnidadesDoSaque,
<<<<<<< HEAD
  podeSerAtacada, explorarPossivel, sortearPresente, temMelhoria, slotsDaConstrucao,
  maiorPontoPorUnidadeNoAterro, estaProtegida
=======
  podeSerAtacada, explorarPossivel, sortearPresente
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
} from "./public/js/regras.js";

/* ============================== CONFIGURAÇÃO ============================== */

const PORTA = Number(process.env.PORT) || 3000;
const PASTA_PUBLICA = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");

const TAMANHO_MIN = 1;
const TAMANHO_MAX = 100;
const MAX_JOGADORES_POR_SALA = 8;
const INTERVALO_PING_MS = 30000; // detecta conexões mortas

// Só para testes: ESCALA_TEMPO=60 faz cada "minuto" de partida durar 1 segundo
// Folga para atrasos de rede ao medir a espera entre passos
const TOLERANCIA_PASSO_MS = 30;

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
    criadaEm: Date.now(),
    x,
    y,
    nivel,
    melhorias: [] // ids das melhorias independentes compradas (somem junto com a construção)
  };

  if (!sala.construcoes.has(dono.id)) sala.construcoes.set(dono.id, []);
  sala.construcoes.get(dono.id).push(construcao);
  sala.construcoesPorPosicao.set(chavePosicao(x, y), construcao);
  return construcao;
}

/**
 * Cria uma estrutura NATURAL (monumento/templo sem dono) com espaços de itens que qualquer
 * jogador pode pegar. Fica na lista de construções sob a chave `null` (sem dono), então
 * não conta pontos para ninguém.
 */
function criarEstruturaNatural(sala, tipo, x, y, extras) {
  const construcao = {
    id: sala.proximoIdConstrucao++, tipo, donoId: null, donoNome: null,
    x, y, nivel: 1, natural: true, ...extras // slots (monumento/templo) ou trocas (mercador)
  };
  if (!sala.construcoes.has(null)) sala.construcoes.set(null, []);
  sala.construcoes.get(null).push(construcao);
  sala.construcoesPorPosicao.set(chavePosicao(x, y), construcao);
  return construcao;
}

/** Gerador pseudoaleatório pequeno (mulberry32): o mesmo seed gera as mesmas estruturas. */
function criarAleatorio(semente) {
  let a = (semente >>> 0) + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sorteia o conteúdo dos espaços de uma estrutura natural (pelo menos um espaço vem preenchido). */
function sortearTesouro(aleatorio) {
  const slots = [];
  const linhas = [...TESOURO_NATURAL];
  for (let i = 0; i < SLOTS_ESTRUTURA_NATURAL && linhas.length; i++) {
    const [linha] = linhas.splice(Math.floor(aleatorio() * linhas.length), 1); // sem repetir item
    const qtd = linha.min + Math.floor(aleatorio() * (linha.max - linha.min + 1));
    slots.push(qtd > 0 ? { item: linha.item, qtd } : null);
  }
  if (slots.every((s) => s === null)) slots[0] = { item: "pedra", qtd: 1 };
  return slots;
}

/**
 * Espalha blocos especiais sem dono (raros) em blocos vazios de terra: monumento e templo
 * (com tesouro) ou mercador (com trocas). Qualquer jogador usa, ninguém destrói.
 */
function gerarEstruturasNaturais(sala) {
  const aleatorio = criarAleatorio(sala.seed + 424242);
  for (const linha of sala.matriz) {
    for (const celula of linha) {
      if (celula.conteudo !== "nada" || BIOMAS_SEM_CONSTRUCAO.includes(celula.bioma)) continue;
      if (aleatorio() >= CHANCE_ESTRUTURA_NATURAL) continue;
      const sorteio = aleatorio();
      let tipo, extras;
      if (sorteio < 0.35) {
        tipo = "monumento"; extras = { slots: sortearTesouro(aleatorio) };
      } else if (sorteio < 0.70) {
        tipo = "templo"; extras = { slots: sortearTesouro(aleatorio) };
      } else {
        tipo = "mercador"; extras = { trocas: sortearTrocasDoMercador(aleatorio) };
      }
      // Na neve o bloco especial vira sempre uma árvore natalina (os sorteios acima continuam
      // acontecendo para o resto do mundo ser igual ao de antes)
      if (celula.bioma === "NEVE") { tipo = "arvore_natalina"; extras = { pegaram: [] }; }
      criarEstruturaNatural(sala, tipo, celula.x, celula.y, extras);
    }
  }
}

/** Cópia da construção para enviar a `jogadorId`: o conteúdo de um cofre só vai para o dono. */
function visivelPara(construcao, jogadorId) {
  if (construcao.slots && temMelhoria(construcao, "cofre") && construcao.donoId !== jogadorId) {
    return { ...construcao, slots: [] };
  }
  return construcao;
}

/** Avisa que o conteúdo de um armazém mudou (se for cofre, só o dono fica sabendo). */
function transmitirArmazem(sala, construcao) {
  const mensagem = { tipo: "armazem_atualizado", id: construcao.id, slots: construcao.slots };
  if (!temMelhoria(construcao, "cofre")) return transmitir(sala, mensagem);
  const dono = sala.jogadores.get(construcao.donoId);
  if (dono) enviar(dono.ws, mensagem);
}

/** Remove a construção da lista do respectivo jogador e do índice por posição. */
function removerConstrucao(sala, construcao) {
  const lista = sala.construcoes.get(construcao.donoId) ?? [];
  const indice = lista.indexOf(construcao);
  if (indice >= 0) lista.splice(indice, 1);
  sala.construcoesPorPosicao.delete(chavePosicao(construcao.x, construcao.y));
  removerMurosDaTorre(sala, construcao);
}

/** Uma torre destruída leva junto os muros que a ligavam a outras torres (as pedras não voltam). */
function removerMurosDaTorre(sala, construcao) {
  if (construcao.tipo !== "torre") return;
  const removidos = [];
  for (const [chave, muro] of sala.muros) {
    if (muro.a !== construcao.id && muro.b !== construcao.id) continue;
    sala.muros.delete(chave);
    removidos.push({ x: muro.x, y: muro.y });
  }
  if (removidos.length) transmitir(sala, { tipo: "muros_removidos", celulas: removidos });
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
    [...sala.jogadores.entries()].map(([id, j]) => [id, somarPontos(obterConstrucoes(sala, id), obterConstrucoes(sala)) + j.pontosExtras])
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

  pararEventos(sala);
  salas.delete(sala.codigo);
  for (const jogador of sala.jogadores.values()) {
    jogador.ws.jogador = null;
    jogador.ws.sala = null;
    jogador.ws.close();
  }
  sala.jogadores.clear();
}

/**
 * Escolhe, ao acaso, o bloco onde um jogador nasce (e onde ficará a casa dele). Nunca é rio nem
 * oceano. Prefere blocos vazios ("nada") e sem construção; se não houver, aceita qualquer bloco
 * de terra sem construção. Devolve null se o mapa não tiver mais espaço.
 */
function encontrarBlocoDeNascimento(sala) {
  const livre = (c) => !sala.construcoesPorPosicao.has(chavePosicao(c.x, c.y)) && !sala.muros.has(chavePosicao(c.x, c.y)) &&
    !BIOMAS_SEM_CONSTRUCAO.includes(c.bioma);
  const candidatos = sala.matriz.flat().filter(livre);
  const vazios = candidatos.filter((c) => c.conteudo === "nada");
  const lista = vazios.length ? vazios : candidatos;
  return lista.length ? lista[Math.floor(Math.random() * lista.length)] : null;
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
    const eventos = lerConfigDeEventos(msg.eventos);
    if (eventos.erro) return recusar(ws, eventos.erro);
    const duracaoMs = (duracaoMin * 60000) / ESCALA_TEMPO;
    const seed = resolverSeed(msg.seed);
    const geracao = Object.hasOwn(TIPOS_DE_GERACAO, msg.geracao) ? msg.geracao : GERACAO_PADRAO;
    sala = {
      codigo,
      seed,
      tamanho,
      geracao,
      hostId: null,
      matriz: gerarMundo(tamanho, seed, geracao),
      duracaoMin,
      fimEm: Date.now() + duracaoMs,
      temporizador: null,
      alteracoes: new Map(),
      muros: new Map(), // "x,y" → { x, y, donoId, a, b } (a e b = ids das torres que ligam o muro)
      desafios: [], proximoDesafio: 1, // mercado de desafios: iguais para todos os jogadores da sala
      eventos: { ...eventos, timer: null, historico: [] }, // eventos naturais (ver seção própria); historico = só os de umidade
      jogadores: new Map(),
      construcoes: new Map(),
      construcoesPorPosicao: new Map(),
      decoracoes: new Map(), // "x,y" → [item, ...]: decorações de cada bloco (de qualquer jogador)
      proximoIdConstrucao: 1
    };
    gerarEstruturasNaturais(sala);
    salas.set(codigo, sala);
    sala.temporizador = setTimeout(() => encerrarPartida(sala), duracaoMs); // o tempo começa agora
    while (sala.desafios.length < MERCADO_DESAFIOS.quantos) sala.desafios.push(sortearDesafio(sala));
    agendarEvento(sala);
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
    pontosExtras: 0,  // pontos que não vêm de construções (ex.: itens destruídos no aterro)
    ultimoPasso: 0,   // instante (ms) do último passo, para a espera entre passos
    sapato: false,    // informado pelo cliente: tem sapato no inventário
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
    geracao: sala.geracao,
    duracaoMin: sala.duracaoMin,
    restanteMs: Math.max(0, sala.fimEm - Date.now()),
    meuId: id,
    hostId: sala.hostId,
    jogadores: [...sala.jogadores.values()].map(jogadorPublico),
    construcoes: obterConstrucoes(sala).map((c) => visivelPara(c, id)),
    alteracoes: listarAlteracoes(sala),
    decoracoes: listarDecoracoes(sala),
<<<<<<< HEAD
    eventos: sala.eventos.historico, // chuvas e tempestades já ocorridas (o cliente refaz os biomas)
    eventosNaturais: sala.eventos.ativo,
    desafios: sala.desafios,
    muros: [...sala.muros.values()],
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
    pararEventos(sala);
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
      removerMurosDaTorre(sala, construcao);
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

  // Espera entre passos (silenciosa): 0,8s; 0,6s com sapato; sempre 1s dentro do oceano
  const noOceano = sala.matriz[jogador.y][jogador.x].bioma === "OCEANO";
  const espera = noOceano ? ESPERA_PASSO_OCEANO_MS : jogador.sapato ? ESPERA_PASSO_SAPATO_MS : ESPERA_PASSO_MS;
  const agora = Date.now();
  if (agora - jogador.ultimoPasso < espera - TOLERANCIA_PASSO_MS) return;

  const novoX = jogador.x + dx;
  const novoY = jogador.y + dy;
  if (novoX < 0 || novoY < 0 || novoX >= sala.tamanho || novoY >= sala.tamanho) return;

  // O oceano só é acessível a partir de um porto (ou de dentro do próprio oceano)
  const origemTemPorto =
    sala.construcoesPorPosicao.get(chavePosicao(jogador.x, jogador.y))?.tipo === "porto";
  const destinoConstrucao = sala.construcoesPorPosicao.get(chavePosicao(novoX, novoY));
  const extras = {
    muro: sala.muros.has(chavePosicao(novoX, novoY)),
    torreAlheia: destinoConstrucao?.tipo === "torre" && destinoConstrucao.donoId !== jogador.id
  };
  if (motivoBloqueioDeMovimento(sala.matriz[jogador.y][jogador.x], sala.matriz[novoY][novoX], origemTemPorto, extras)) return;

  jogador.x = novoX;
  jogador.y = novoY;
  jogador.ultimoPasso = agora;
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
  if (!Object.hasOwn(CONSTRUCOES, tipo) || tipo === "casa" || CONSTRUCOES[tipo].somenteNatural) {
    // Se o jogo mostra uma construção que o servidor não conhece, o servidor está rodando uma versão antiga
    return negar(ws, `O servidor não conhece "${String(tipo).slice(0, 30)}": reinicie o servidor (npm start) depois de atualizar os arquivos.`);
  }

  const { x, y } = jogador;
  const existe = sala.construcoesPorPosicao.has(chavePosicao(x, y));
  const motivo = motivoNaoPodeColocar(tipo, sala.matriz, x, y, existe);
  if (motivo) return negar(ws, motivo);

  const nivel = nivelInicial(tipo, sala.matriz[y][x]); // antes de limpar o conteúdo
  const construcao = criarConstrucao(sala, jogador, tipo, x, y, nivel);
  if (CONSTRUCOES[tipo].compartilhado) construcao.slots = []; // conteúdo do armazém (guardado no servidor)

  if (limparConteudo(sala, x, y)) {
    transmitir(sala, { tipo: "bloco_alterado", x, y, conteudo: "nada" });
  }
  transmitir(sala, { tipo: "construcao_criada", construcao });
  transmitirPontos(sala);
  enviar(ws, { tipo: "acao_ok" });
}

/** Devolve a construção do bloco atual se ela for do jogador (ou nega o pedido). */
function obterConstrucaoDoJogador(ws, { aceitaDanificada = false } = {}) {
  const { jogador, sala } = ws;
  const construcao = sala.construcoesPorPosicao.get(chavePosicao(jogador.x, jogador.y));
  if (!construcao) {
    negar(ws, "Não há construção neste bloco.");
    return null;
  }
  if (construcao.natural) {
    negar(ws, "Esta estrutura antiga não tem dono: ninguém pode melhorá-la ou destruí-la.");
    return null;
  }
  if (construcao.donoId !== jogador.id) {
    negar(ws, `Esta construção pertence a ${construcao.donoNome}.`);
    return null;
  }
  if (construcao.danificada && !aceitaDanificada) {
    negar(ws, "Esta construção foi danificada: conserte-a primeiro.");
    return null;
  }
  return construcao;
}

/**
 * { tipo: "melhorar" }                 sobe 1 nível da construção do bloco atual (até o último nível);
 * { tipo: "melhorar", melhoria: id }   compra uma melhoria independente (uma vez só por construção).
 * O custo é cobrado pelo cliente. Os pontos da melhoria passam a valer na hora.
 */
function tratarMelhorar(ws, msg = {}) {
  if (!ws.jogador || !ws.sala) return;
  const construcao = obterConstrucaoDoJogador(ws);
  if (!construcao) return;
  const def = CONSTRUCOES[construcao.tipo];

  if (msg.melhoria !== undefined) {
    const melhoria = def.melhorias?.find((m) => m.id === msg.melhoria);
    if (!melhoria) return negar(ws, "Esta construção não tem essa melhoria.");
    if (temMelhoria(construcao, melhoria.id)) return negar(ws, "Esta melhoria já foi comprada.");
    if (melhoria.requerConstrucao &&
        !obterConstrucoes(ws.sala, ws.jogador.id).some((c) => c.tipo === melhoria.requerConstrucao)) {
      return negar(ws, `Você precisa ter ${CONSTRUCOES[melhoria.requerConstrucao].nome} construído.`);
    }

    construcao.melhorias.push(melhoria.id);
    if (melhoria.id === "extensao") construcao.extensaoAtiva = true; // nasce ligada; o dono liga e desliga
    transmitir(ws.sala, {
      tipo: "construcao_melhorada", id: construcao.id, nivel: construcao.nivel,
      melhorias: construcao.melhorias, extensaoAtiva: !!construcao.extensaoAtiva
    });
    if (melhoria.id === "cofre") { // quem não é o dono deixa de ver o conteúdo
      for (const outro of ws.sala.jogadores.values()) {
        if (outro.id !== construcao.donoId) enviar(outro.ws, { tipo: "armazem_atualizado", id: construcao.id, slots: [] });
      }
    }
    transmitirPontos(ws.sala);
    return enviar(ws, { tipo: "acao_ok" });
  }

  if (construcao.nivel >= def.niveis.length) {
    return negar(ws, "Esta construção já está no nível máximo.");
  }

  construcao.nivel++;
  transmitir(ws.sala, {
    tipo: "construcao_melhorada", id: construcao.id, nivel: construcao.nivel,
    melhorias: construcao.melhorias, extensaoAtiva: !!construcao.extensaoAtiva
  });
  transmitirPontos(ws.sala);
  enviar(ws, { tipo: "acao_ok" });
}

/** { tipo: "extensao", ligada }: liga ou desliga a "Extensão inteligente" do armazém do bloco atual. */
function tratarExtensao(ws, msg) {
  if (!ws.jogador || !ws.sala) return;
  const construcao = obterConstrucaoDoJogador(ws);
  if (!construcao) return;
  if (!temMelhoria(construcao, "extensao")) return negar(ws, "Este armazém não tem a Extensão inteligente.");

  construcao.extensaoAtiva = msg.ligada === true;
  transmitir(ws.sala, {
    tipo: "construcao_melhorada", id: construcao.id, nivel: construcao.nivel,
    melhorias: construcao.melhorias, extensaoAtiva: construcao.extensaoAtiva
  });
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

  if (construcao.slots?.length) return negar(ws, "Esvazie o armazém antes de destruí-lo.");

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

  const destruido = Math.random() < chanceDeDestruir(acao, celula.bioma);
  if (destruido && limparConteudo(sala, x, y)) {
    transmitir(sala, { tipo: "bloco_alterado", x, y, conteudo: "nada" });
  }
  enviar(ws, { tipo: "acao_ok", destruido });
}

/* ===================== SAPATO E ESTRUTURAS NATURAIS ===================== */

/** O cliente informa se tem sapato no inventário (muda a espera entre passos). */
function tratarSapato(ws, msg) {
  if (ws.jogador) ws.jogador.sapato = msg.tem === true;
}

/**
 * Pega o item de um espaço da estrutura natural do bloco atual. O servidor decide quem
 * pegou primeiro; o espaço fica vazio para todos.
 */
function tratarPegarNatural(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const construcao = sala.construcoesPorPosicao.get(chavePosicao(jogador.x, jogador.y));
  if (!construcao?.natural) return negar(ws, "Não há estrutura antiga neste bloco.");

  const slot = construcao.slots && Number.isInteger(msg.indice) ? construcao.slots[msg.indice] : null;
  if (!slot) return negar(ws, "Este espaço já está vazio.");

  construcao.slots[msg.indice] = null;
  transmitir(sala, { tipo: "natural_atualizado", id: construcao.id, slots: construcao.slots });
  enviar(ws, { tipo: "acao_ok", item: slot.item, qtd: slot.qtd });
}

/**
 * { tipo: "pegar_presente" }: pega o presente da árvore natalina do bloco atual. Cada jogador
 * pega só um; o item e a quantidade são sorteados aqui, e ficam registrados em `pegaram`.
 */
function tratarPegarPresente(ws) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const arvore = sala.construcoesPorPosicao.get(chavePosicao(jogador.x, jogador.y));
  if (arvore?.tipo !== "arvore_natalina") return negar(ws, "Não há árvore natalina neste bloco.");
  if (arvore.pegaram.includes(jogador.id)) return negar(ws, "Você já pegou o seu presente.");

  arvore.pegaram.push(jogador.id);
  transmitir(sala, { tipo: "natural_atualizado", id: arvore.id, pegaram: arvore.pegaram });
  enviar(ws, { tipo: "acao_ok", ...sortearPresente() });
}

/* ===================== DECORAÇÕES (BAZAR) ===================== */

/** Decorações da sala para o `entrou`: [{ x, y, itens }]. */
function listarDecoracoes(sala) {
  return [...sala.decoracoes].map(([posicao, itens]) => {
    const [x, y] = posicao.split(",").map(Number);
    return { x, y, itens };
  });
}

/** Avisa todos da lista de decorações atual de um bloco. */
function transmitirDecoracoes(sala, x, y) {
  transmitir(sala, { tipo: "decoracao_atualizada", x, y, itens: sala.decoracoes.get(chavePosicao(x, y)) ?? [] });
}

/** Pontos da missão "Feliz Natal" (habilidade): decorar uma árvore natalina com um presente, uma vez por jogador. */
<<<<<<< HEAD
const PONTOS_FELIZ_NATAL = 50;
=======
const PONTOS_FELIZ_NATAL = 5;
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972

/** { tipo: "decorar", item }: coloca uma decoração no bloco do jogador. */
function tratarDecorar(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;
  if (typeof msg.item !== "string" || !Object.hasOwn(ITENS, msg.item) || !ITENS[msg.item].decoracao) {
    return negar(ws, "Este item não é uma decoração.");
  }
  const posicao = chavePosicao(jogador.x, jogador.y);
  const lista = sala.decoracoes.get(posicao) ?? [];
  if (lista.length >= MAX_DECORACOES_POR_BLOCO) {
    return negar(ws, `Este bloco já tem ${MAX_DECORACOES_POR_BLOCO} decorações.`);
  }
  lista.push(msg.item);
  sala.decoracoes.set(posicao, lista);
  transmitirDecoracoes(sala, jogador.x, jogador.y);

  // Missão "Feliz Natal": presente numa árvore natalina (o cliente diz que a habilidade está liberada)
  const naArvore = sala.construcoesPorPosicao.get(posicao)?.tipo === "arvore_natalina";
  const missao = msg.missaoNatal === true && naArvore && msg.item === "presente" && !jogador.felizNatal;
  if (missao) {
    jogador.felizNatal = true;
    jogador.pontosExtras += PONTOS_FELIZ_NATAL;
    transmitirPontos(sala);
  }
  enviar(ws, { tipo: "acao_ok", item: msg.item, ...(missao && { felizNatal: true }) });
}

/** { tipo: "coletar_decoracao", indice, item }: pega uma decoração do bloco (a de outro jogador também). */
function tratarColetarDecoracao(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const posicao = chavePosicao(jogador.x, jogador.y);
  const lista = sala.decoracoes.get(posicao) ?? [];
  if (!Number.isInteger(msg.indice) || lista[msg.indice] === undefined || lista[msg.indice] !== msg.item) {
    return negar(ws, "Esta decoração não está mais aqui.");
  }
  const [item] = lista.splice(msg.indice, 1);
  if (lista.length === 0) sala.decoracoes.delete(posicao);
  transmitirDecoracoes(sala, jogador.x, jogador.y);
  enviar(ws, { tipo: "acao_ok", item });
}

/* ===================== ARMAZÉM (USADO POR TODOS) ===================== */

/**
 * O armazém que o pedido usa, ou null (já nega o pedido):
 *   • com `msg.armazem` (id): um armazém do PRÓPRIO jogador com a Extensão inteligente ligada, de qualquer lugar;
 *   • sem id: o armazém do bloco atual (de qualquer dono, menos cofre de outro jogador).
 */
function obterArmazemDoPedido(ws, msg) {
  const { jogador, sala } = ws;
  if (msg.armazem !== undefined) {
    const remoto = obterConstrucoes(sala, jogador.id).find((c) => c.id === msg.armazem);
    if (!remoto?.slots || !temMelhoria(remoto, "extensao") || !remoto.extensaoAtiva || remoto.danificada) {
      negar(ws, "Este armazém não está disponível pela Extensão inteligente.");
      return null;
    }
    return remoto;
  }

  const construcao = sala.construcoesPorPosicao.get(chavePosicao(jogador.x, jogador.y));
  if (!construcao || !CONSTRUCOES[construcao.tipo].compartilhado) {
    negar(ws, "Não há armazém neste bloco.");
    return null;
  }
  if (construcao.danificada) {
    negar(ws, "Este armazém foi danificado e precisa ser consertado pelo dono.");
    return null;
  }
  if (temMelhoria(construcao, "cofre") && construcao.donoId !== jogador.id) {
    negar(ws, `Este armazém é um cofre de ${construcao.donoNome}: só o dono pode usar.`);
    return null;
  }
  return construcao;
}

/** Guarda `qtd` de `item` no armazém (completa pilhas iguais antes de abrir espaço novo). Devolve quanto coube. */
function guardarNoArmazem(construcao, item, qtd) {
  const capacidade = slotsDaConstrucao(construcao);
  let restante = qtd;
  for (const slot of construcao.slots) {
    if (slot.item !== item || restante <= 0) continue;
    const colocar = Math.min(restante, MAX_POR_SLOT - slot.qtd);
    slot.qtd += colocar;
    restante -= colocar;
  }
  while (restante > 0 && construcao.slots.length < capacidade) {
    const colocar = Math.min(restante, MAX_POR_SLOT);
    construcao.slots.push({ item, qtd: colocar });
    restante -= colocar;
  }
  return qtd - restante;
}

/** { tipo: "guardar", item, qtd }: o jogador põe itens no armazém em que está. */
function tratarGuardar(ws, msg) {
  if (!ws.jogador || !ws.sala) return;
  const construcao = obterArmazemDoPedido(ws, msg);
  if (!construcao) return;
  if (!Object.hasOwn(ITENS, msg.item) || !Number.isInteger(msg.qtd) || msg.qtd < 1 || msg.qtd > MAX_POR_SLOT) {
    return negar(ws, "Pedido inválido.");
  }
  if (ITENS[msg.item].naoEmpilha) return negar(ws, "Cartas não podem ser guardadas em armazéns.");

  const guardado = guardarNoArmazem(construcao, msg.item, msg.qtd);
  if (guardado === 0) return negar(ws, "O armazém está cheio.");

  transmitirArmazem(ws.sala, construcao);
  enviar(ws, { tipo: "acao_ok", qtd: guardado });
}

/** { tipo: "retirar", indice }: o jogador leva um espaço inteiro do armazém. */
function tratarRetirar(ws, msg) {
  if (!ws.jogador || !ws.sala) return;
  const construcao = obterArmazemDoPedido(ws, msg);
  if (!construcao) return;

  const slot = Number.isInteger(msg.indice) ? construcao.slots[msg.indice] : null;
  if (!slot) return negar(ws, "Este espaço já está vazio.");

  construcao.slots.splice(msg.indice, 1);
  transmitirArmazem(ws.sala, construcao);
  enviar(ws, { tipo: "acao_ok", item: slot.item, qtd: slot.qtd });
}

/* ================================== MUROS ================================== */

/** Funções de leitura do mundo da sala para opcoesDeMuro (regras.js). */
function leitorDoMundo(sala) {
  return {
    celula: (x, y) => sala.matriz[y]?.[x],
    temConstrucao: (x, y) => sala.construcoesPorPosicao.has(chavePosicao(x, y)),
    temMuro: (x, y) => sala.muros.has(chavePosicao(x, y))
  };
}

/**
 * { tipo: "construir_muros", alvo }: o dono, em pé numa torre sua, liga-a à torre `alvo` (outra torre dele,
 * em linha reta e com o caminho livre). Um muro por bloco do meio; o cliente cobra as pedras (resposta: custo).
 */
function tratarMuros(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;
  const torre = obterConstrucaoDoJogador(ws);
  if (!torre) return;
  if (torre.tipo !== "torre") return negar(ws, "Só é possível construir muros a partir de uma torre.");

  const torres = obterConstrucoes(sala, jogador.id).filter((c) => c.tipo === "torre");
  const opcao = opcoesDeMuro(torre, torres, leitorDoMundo(sala)).find((o) => o.alvo.id === msg.alvo);
  if (!opcao) return negar(ws, "Não dá para construir muros até essa torre (caminho bloqueado ou torre fora de linha).");

  const ocupado = [...sala.jogadores.values()].some((j) => opcao.celulas.some((c) => c.x === j.x && c.y === j.y));
  if (ocupado) return negar(ws, "Há um jogador parado no caminho dos muros.");

  const novos = opcao.celulas.map(({ x, y }) => ({ x, y, donoId: jogador.id, a: torre.id, b: opcao.alvo.id }));
  for (const muro of novos) sala.muros.set(chavePosicao(muro.x, muro.y), muro);
  transmitir(sala, { tipo: "muros_adicionados", muros: novos });
  enviar(ws, { tipo: "acao_ok", qtd: novos.length, custo: opcao.custo });
}

/* ========================== MERCADO DE DESAFIOS ========================== */

/** Sorteia `quantidade` itens diferentes de uma lista de ids, cada um com 1 a `maxQtd` unidades. */
function sortearPilhas(ids, maxItens, maxQtd) {
  const embaralhados = [...ids].sort(() => Math.random() - 0.5);
  const quantos = 1 + Math.floor(Math.random() * Math.min(maxItens, embaralhados.length));
  return embaralhados.slice(0, quantos).map((item) => ({ item, qtd: 1 + Math.floor(Math.random() * maxQtd) }));
}

/** Um desafio novo: { id, pedidos: [{ item, qtd }], pontos, recompensa: [{ item, qtd }] }. */
function sortearDesafio(sala) {
  const cfg = MERCADO_DESAFIOS;
  const pedidos = sortearPilhas(Object.keys(cfg.itens), cfg.maxItens, cfg.maxQtd);
  const valor = pedidos.reduce((soma, p) => soma + p.qtd * cfg.itens[p.item], 0);
  return {
    id: sala.proximoDesafio++,
    pedidos,
    pontos: Math.max(1, Math.round(valor * cfg.pontosPorValor)),
    recompensa: sortearPilhas(cfg.recompensa.itens, cfg.recompensa.maxItens, cfg.recompensa.maxQtd)
  };
}

/**
 * { tipo: "desafio_entregar", id }: o jogador, em pé no PRÓPRIO mercado de desafios, conclui um desafio
 * (o cliente cobra os itens pedidos e entrega a recompensa). O servidor paga os pontos e troca o desafio
 * por outro, para todos. Se outro jogador concluiu o mesmo desafio antes, o pedido é negado.
 */
function tratarDesafio(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;
  const mercado = obterConstrucaoDoJogador(ws);
  if (!mercado) return;
  if (mercado.tipo !== "mercado_desafios") return negar(ws, "Você precisa estar no seu mercado de desafios.");

  const indice = sala.desafios.findIndex((d) => d.id === msg.id);
  if (indice < 0) return negar(ws, "Este desafio já foi concluído por outro jogador.");

  const desafio = sala.desafios[indice];
  sala.desafios[indice] = sortearDesafio(sala);
  jogador.pontosExtras += desafio.pontos;
  transmitirPontos(sala);
  transmitir(sala, { tipo: "desafios_atualizados", desafios: sala.desafios, indice, concluidoPor: jogador.nome, concluidoPorId: jogador.id });
  enviar(ws, { tipo: "acao_ok", pontos: desafio.pontos, recompensa: desafio.recompensa });
}

/* ============================ EVENTOS NATURAIS ============================ */

/** Lê as opções do host: { ativo, min, max } (segundos) → { ativo, minSeg, maxSeg } ou { erro }. */
function lerConfigDeEventos(opcoes) {
  if (!opcoes?.ativo) return { ativo: false };
  const { min: limiteMin, max: limiteMax } = EVENTOS_NATURAIS.limiteSeg;
  const minSeg = Number(opcoes.min);
  const maxSeg = Number(opcoes.max);
  if (!Number.isFinite(minSeg) || !Number.isFinite(maxSeg) || minSeg < limiteMin || maxSeg > limiteMax) {
    return { erro: `O intervalo dos eventos naturais deve ficar entre ${limiteMin} e ${limiteMax} segundos.` };
  }
  if (minSeg > maxSeg) return { erro: "No intervalo dos eventos naturais, o mínimo não pode passar do máximo." };
  return { ativo: true, minSeg, maxSeg };
}

/** Marca o próximo evento: daqui a um tempo aleatório entre minSeg e maxSeg. Nem todo sorteio vira evento. */
function agendarEvento(sala) {
  if (!sala.eventos.ativo) return;
  const seg = sala.eventos.minSeg + Math.random() * (sala.eventos.maxSeg - sala.eventos.minSeg);
  sala.eventos.timer = setTimeout(() => {
    if (salas.get(sala.codigo) !== sala) return;
    const chance = process.env.EVENTO_CHANCE !== undefined ? Number(process.env.EVENTO_CHANCE) : EVENTOS_NATURAIS.chance;
    if (Math.random() < chance) dispararEvento(sala);
    agendarEvento(sala);
  }, (seg * 1000) / ESCALA_TEMPO);
}

function pararEventos(sala) {
  clearTimeout(sala.eventos?.timer);
}

/** Sorteia o canto de uma área `lado`×`lado` que cabe inteira no mapa. */
function sortearArea(sala, lado) {
  const l = Math.min(lado, sala.tamanho);
  return {
    x: Math.floor(Math.random() * (sala.tamanho - l + 1)),
    y: Math.floor(Math.random() * (sala.tamanho - l + 1)),
    lado: l
  };
}

/** Faz acontecer um evento natural (o tipo é sorteado se não for informado) e avisa todos da sala. */
function dispararEvento(sala, tipo = process.env.EVENTO_FORCADO) {
  const tipos = Object.keys(EVENTOS_NATURAIS.tipos);
  tipo = tipos.includes(tipo) ? tipo : tipos[Math.floor(Math.random() * tipos.length)];
  const regra = EVENTOS_NATURAIS.tipos[tipo];
  const area = sortearArea(sala, regra.lado);
  const aviso = { tipo: "evento_natural", evento: tipo, ...area };

  if (regra.umidade !== undefined) { // chuva e tempestade
    const evento = { evento: tipo, ...area, delta: regra.umidade };
    aplicarUmidade(sala.matriz, area.x, area.y, area.lado, regra.umidade);
    sala.eventos.historico.push(evento);
    aviso.delta = regra.umidade;
  } else if (tipo === "terremoto") {
    aviso.danificadas = [];
    for (const c of obterConstrucoes(sala)) {
      const dentro = c.x >= area.x && c.x < area.x + area.lado && c.y >= area.y && c.y < area.y + area.lado;
      if (!dentro || c.natural || c.tipo === "casa" || c.donoId == null || c.danificada) continue;
      const { min, max } = regra.conserto;
      c.danificada = true;
      c.conserto = {
        madeira: min + Math.floor(Math.random() * (max - min + 1)),
        pedra: min + Math.floor(Math.random() * (max - min + 1))
      };
      aviso.danificadas.push({ id: c.id, conserto: c.conserto });
    }
  } else if (tipo === "queimada") {
    aviso.alteracoes = [];
    aviso.decoracoesRemovidas = [];
    for (let y = area.y; y < area.y + area.lado; y++) {
      for (let x = area.x; x < area.x + area.lado; x++) {
        if (sala.construcoesPorPosicao.has(chavePosicao(x, y))) continue; // construções resistem ao fogo
        if (limparConteudo(sala, x, y)) aviso.alteracoes.push({ x, y, conteudo: "nada" });
        if (sala.decoracoes.delete(chavePosicao(x, y))) aviso.decoracoesRemovidas.push({ x, y });
      }
    }
  }
  transmitir(sala, aviso);
  return aviso;
}

/** { tipo: "consertar" }: o dono, em pé na construção danificada, a conserta (o custo é cobrado pelo cliente). */
function tratarConsertar(ws) {
  if (!ws.jogador || !ws.sala) return;
  const construcao = obterConstrucaoDoJogador(ws, { aceitaDanificada: true });
  if (!construcao) return;
  if (!construcao.danificada) return negar(ws, "Esta construção não está danificada.");

  delete construcao.danificada;
  delete construcao.conserto;
  transmitir(ws.sala, { tipo: "construcao_consertada", id: construcao.id });
  enviar(ws, { tipo: "acao_ok" });
}

/**
 * { tipo: "carta_enviar", para, msg }: o jogador, em pé no PRÓPRIO correio, manda uma carta para a casa de outro
 * jogador. O servidor só confere e repassa ({ tipo: "carta_recebida", deId, de, msg }); quem recebe a guarda na casa.
 */
function textoDaCarta(valor) {
  return typeof valor === "string" ? valor.trim().slice(0, MAX_CARACTERES_CARTA) : "";
}

function tratarCartaEnviar(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const correio = sala.construcoesPorPosicao.get(chavePosicao(jogador.x, jogador.y));
  if (!correio || correio.tipo !== "correio" || correio.donoId !== jogador.id) {
    return negar(ws, "Você precisa estar no seu correio para enviar cartas.");
  }
  if (correio.danificada) return negar(ws, "O correio foi danificado: conserte-o primeiro.");
  const destino = sala.jogadores.get(msg.para);
  if (!destino || destino.id === jogador.id) return negar(ws, "Escolha outro jogador que esteja na sala.");
  const texto = textoDaCarta(msg.msg);
  if (!texto) return negar(ws, "Escreva uma mensagem na carta.");

  enviar(destino.ws, { tipo: "carta_recebida", deId: jogador.id, de: jogador.nome, msg: texto });
  enviar(ws, { tipo: "acao_ok", para: destino.nome });
}

/**
 * { tipo: "carta_devolver", para, de, msg }: a casa do destinatário estava cheia; a carta volta ao remetente
 * ({ tipo: "carta_devolvida", ... }), que a guarda no próprio correio.
 */
function tratarCartaDevolver(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;
  const remetente = sala.jogadores.get(msg.para);
  const texto = textoDaCarta(msg.msg);
  if (!remetente || remetente.id === jogador.id || !texto) return;
  enviar(remetente.ws, { tipo: "carta_devolvida", deId: remetente.id, de: remetente.nome, msg: texto, recusadaPor: jogador.nome });
}

/**
 * { tipo: "armazem_deposito", transporte, armazem, itens }: a montaria da "Destino inteligente" (fazenda)
 * chegou a um armazém DO PRÓPRIO jogador. Guarda o que couber e responde com o que foi guardado
 * ({ tipo: "armazem_deposito_resultado", transporte, guardados }); o resto volta com a montaria.
 */
function tratarDepositoRemoto(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const guardados = {};
  const armazem = obterConstrucoes(sala, jogador.id).find((c) => c.id === msg.armazem && c.slots && !c.danificada);
  if (armazem) {
    for (const [item, qtd] of Object.entries(msg.itens ?? {})) {
      if (!Object.hasOwn(ITENS, item) || ITENS[item].naoEmpilha || !Number.isInteger(qtd) || qtd < 1 || qtd > 200) continue;
      const coube = guardarNoArmazem(armazem, item, qtd);
      if (coube > 0) guardados[item] = coube;
    }
    if (Object.keys(guardados).length) transmitirArmazem(sala, armazem);
  }
  enviar(ws, { tipo: "armazem_deposito_resultado", transporte: msg.transporte, guardados });
}

/**
 * { tipo: "aterro", id, pontos }: o aterro do jogador destruiu itens e rendeu pontos.
 * O conteúdo do aterro fica no cliente, então o servidor só confere o que consegue:
 * a construção existe e é um aterro do jogador, passou quase o intervalo desde a última
 * limpeza e o valor cabe nos 8 espaços (valor máximo possível).
 */
function tratarAterro(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const construcao = obterConstrucoes(sala, jogador.id).find((c) => c.id === msg.id && c.tipo === "aterro");
  if (!construcao || construcao.danificada) return;

  const def = CONSTRUCOES.aterro;
  const maximo = slotsDaConstrucao(construcao) * MAX_POR_SLOT * maiorPontoPorUnidadeNoAterro();
  const agora = Date.now();
  const minimo = def.aterro.intervaloSeg * 1000 - 5000; // folga de 5s para atrasos
  if (!Number.isInteger(msg.pontos) || msg.pontos < 0 || msg.pontos > maximo) return;
  if (agora - (construcao.ultimaLimpeza ?? construcao.criadaEm ?? 0) < minimo) return;

  construcao.ultimaLimpeza = agora;
  jogador.pontosExtras += msg.pontos;
  transmitirPontos(sala);
}

/* ================================ SAQUEADORES ================================ */

const ESPERA_ENTREGA_SAQUE_MS = 5000; // quanto o servidor espera o dono do alvo responder

/** Retira do armazém (conteúdo no servidor) as unidades sorteadas. */
function retirarUnidadesDoArmazem(construcao, itens) {
  for (const [item, qtd] of Object.entries(itens)) {
    let restante = qtd;
    for (let i = construcao.slots.length - 1; i >= 0 && restante > 0; i--) {
      const slot = construcao.slots[i];
      if (slot.item !== item) continue;
      const retirar = Math.min(slot.qtd, restante);
      slot.qtd -= retirar;
      restante -= retirar;
      if (slot.qtd === 0) construcao.slots.splice(i, 1);
    }
  }
}

/**
<<<<<<< HEAD
 * { tipo: "saque_iniciar", acampamento, alvo, missao }: o jogador quer ENVIAR saqueadores ou guerreiros.
 * É aqui que vale a "Proteção contra roubos": um alvo protegido não pode ser escolhido. Se a proteção
 * for comprada depois que a missão partiu, a missão em andamento não é afetada (ela já foi autorizada).
 */
function tratarSaqueIniciar(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const meuAcampamento = obterConstrucoes(sala, jogador.id).find((c) => c.id === msg.acampamento && c.tipo === "acampamento");
  const alvo = obterConstrucoes(sala).find((c) => c.id === msg.alvo);
  if (!meuAcampamento || !alvo || alvo.donoId === jogador.id) return negar(ws, "Alvo inválido.");
  if (meuAcampamento.danificada) return negar(ws, "Seu acampamento foi danificado: conserte-o primeiro.");
  if (msg.missao !== "saqueadores" && msg.missao !== "guerreiros") return negar(ws, "Missão inválida.");

  if (estaProtegida(alvo)) return negar(ws, "Esta construção tem Proteção contra roubos e não pode ser alvo.");
  const possivel = msg.missao === "guerreiros"
    ? podeSerAtacada(alvo, sala.matriz[alvo.y][alvo.x].bioma)
    : podeSerSaqueada(alvo);
  if (!possivel) return negar(ws, "Esta construção não pode ser alvo desta missão.");

  sala.missoesAutorizadas ??= new Set();
  sala.missoesAutorizadas.add(`${jogador.id}:${msg.acampamento}:${msg.alvo}:${msg.missao}`);
  enviar(ws, { tipo: "acao_ok" });
}

/**
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
 * { tipo: "saque", acampamento, alvo, missao }: os saqueadores (ou os guerreiros, com missao "guerreiros")
 * de um acampamento do jogador chegaram ao alvo.
 * A chance de sucesso é sorteada AQUI, na hora do roubo. Se falhar, nada é roubado. Se der certo:
 *   • armazém: o servidor sorteia e tira os itens;
 *   • outras construções: o conteúdo está no cliente do dono, então o servidor pede a ele
 *     ("saque_pedido") e repassa a resposta ("saque_entrega") a quem saqueou.
 * O resultado volta como { tipo: "saque_resultado", acampamento, sucesso, itens }.
 */
function tratarSaque(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const responder = (sucesso, itens = {}) =>
    enviar(ws, { tipo: "saque_resultado", acampamento: msg.acampamento, sucesso, itens });

  const meuAcampamento = obterConstrucoes(sala, jogador.id).find((c) => c.id === msg.acampamento && c.tipo === "acampamento");
  const alvo = obterConstrucoes(sala).find((c) => c.id === msg.alvo);
  if (!meuAcampamento || !alvo || alvo.donoId === jogador.id) return responder(false);

<<<<<<< HEAD
  // Só chega ao alvo uma missão que partiu autorizada (ver "saque_iniciar")
  const autorizacao = `${jogador.id}:${msg.acampamento}:${msg.alvo}:${msg.missao}`;
  if (!sala.missoesAutorizadas?.delete(autorizacao)) return responder(false);

=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  if (msg.missao === "guerreiros") return tratarAtaque(sala, alvo, responder);

  if (!podeSerSaqueada(alvo)) return responder(false);
  if (Math.random() >= SAQUE.chanceSucesso) return responder(false);

  if (CONSTRUCOES[alvo.tipo].compartilhado) {
    const itens = sortearUnidadesDoSaque(alvo.slots, SAQUE.maxUnidades);
    retirarUnidadesDoArmazem(alvo, itens);
<<<<<<< HEAD
    transmitirArmazem(sala, alvo);
=======
    transmitir(sala, { tipo: "armazem_atualizado", id: alvo.id, slots: alvo.slots });
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
    return responder(true, itens);
  }

  const dono = sala.jogadores.get(alvo.donoId);
  if (!dono) return responder(true);

  sala.saquesPendentes ??= new Map();
  const saqueId = sala.proximoIdSaque = (sala.proximoIdSaque ?? 0) + 1;
  const temporizador = setTimeout(() => {
    if (sala.saquesPendentes.delete(saqueId)) responder(true); // dono não respondeu: volta de mãos vazias
  }, ESPERA_ENTREGA_SAQUE_MS);
  sala.saquesPendentes.set(saqueId, { ws, donoId: alvo.donoId, acampamento: msg.acampamento, temporizador });

  enviar(dono.ws, { tipo: "saque_pedido", saqueId, construcao: alvo.id, max: SAQUE.maxUnidades });
}

/**
 * Ataque dos guerreiros: com 40% de chance (sorteada agora), a construção é destruída. Os itens
 * dela se perdem e o dono deixa de ganhar os pontos dela. Casas, blocos naturais e construções
 * em bioma de oceano não podem ser atacados.
 */
function tratarAtaque(sala, alvo, responder) {
  if (!podeSerAtacada(alvo, sala.matriz[alvo.y][alvo.x].bioma)) return responder(false);
  if (Math.random() >= GUERREIROS.chanceSucesso) return responder(false);

  removerConstrucao(sala, alvo);
  transmitir(sala, { tipo: "construcao_removida", id: alvo.id, x: alvo.x, y: alvo.y, donoId: alvo.donoId, guerreiros: true });
  transmitirPontos(sala);
  responder(true);
}

/**
 * { tipo: "explorar", acampamento, x, y }: os exploradores chegaram a um bloco perto do acampamento.
 * Se houver pedra, árvore ou animais que dê para coletar (e nenhuma construção), o objeto é removido
 * do mapa para todos e o cliente recebe o que havia ali para sortear o ganho.
 */
function tratarExplorar(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const camp = obterConstrucoes(sala, jogador.id).find((c) => c.id === msg.acampamento && c.tipo === "acampamento");
<<<<<<< HEAD
  if (!camp || camp.danificada || !Number.isInteger(msg.x) || !Number.isInteger(msg.y)) return;
=======
  if (!camp || !Number.isInteger(msg.x) || !Number.isInteger(msg.y)) return;
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972

  const { x, y } = msg;
  const dx = x - camp.x;
  const dy = y - camp.y;
  const alcance = Math.max(...EXPLORADORES.areas);
  const naJanela = dx >= -Math.floor((alcance - 1) / 2) && dx <= Math.ceil((alcance - 1) / 2) &&
                   dy >= -Math.floor((alcance - 1) / 2) && dy <= Math.ceil((alcance - 1) / 2);

  let conteudo = null;
  const celula = sala.matriz[y]?.[x];
  if (naJanela && celula && !sala.construcoesPorPosicao.has(chavePosicao(x, y)) && explorarPossivel(celula.conteudo, celula.bioma)) {
    conteudo = celula.conteudo;
    limparConteudo(sala, x, y);
    transmitir(sala, { tipo: "bloco_alterado", x, y, conteudo: "nada" });
  }
  enviar(ws, { tipo: "explorar_resultado", acampamento: camp.id, x, y, conteudo });
}

/** { tipo: "saque_entrega", saqueId, itens }: o dono do alvo diz o que os saqueadores levaram. */
function tratarSaqueEntrega(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const pendente = sala.saquesPendentes?.get(msg.saqueId);
  if (!pendente || pendente.donoId !== jogador.id) return;
  sala.saquesPendentes.delete(msg.saqueId);
  clearTimeout(pendente.temporizador);

  // Confere o formato: só itens que existem e no máximo `maxUnidades` no total
  const itens = {};
  let total = 0;
  for (const [item, qtd] of Object.entries(msg.itens ?? {})) {
    if (!Object.hasOwn(ITENS, item) || !Number.isInteger(qtd) || qtd < 1) continue;
    const aceito = Math.min(qtd, SAQUE.maxUnidades - total);
    if (aceito <= 0) break;
    itens[item] = aceito;
    total += aceito;
  }
  enviar(pendente.ws, { tipo: "saque_resultado", acampamento: pendente.acampamento, sucesso: true, itens });
}

/**
 * Troca com o mercador do bloco atual. O servidor controla quantas vezes cada troca ainda
 * pode ser feita (valem para todos os jogadores juntos) e informa o que foi trocado.
 */
function tratarTrocar(ws, msg) {
  const { jogador, sala } = ws;
  if (!jogador || !sala) return;

  const construcao = sala.construcoesPorPosicao.get(chavePosicao(jogador.x, jogador.y));
  if (!construcao?.trocas) return negar(ws, "Não há mercador neste bloco.");

  const troca = Number.isInteger(msg.indice) ? construcao.trocas[msg.indice] : null;
  if (!troca) return negar(ws, "Troca inválida.");
  if (troca.restantes <= 0) return negar(ws, "Esta troca já se esgotou.");

  troca.restantes--;
  transmitir(sala, { tipo: "natural_atualizado", id: construcao.id, trocas: construcao.trocas });
  enviar(ws, { tipo: "acao_ok", da: troca.da, recebe: troca.recebe });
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
      case "melhorar": tratarMelhorar(ws, msg); break;
      case "consertar": tratarConsertar(ws); break;
      case "construir_muros": tratarMuros(ws, msg); break;
      case "desafio_entregar": tratarDesafio(ws, msg); break;
      case "extensao": tratarExtensao(ws, msg); break;
      case "saque_iniciar": tratarSaqueIniciar(ws, msg); break;
      case "armazem_deposito": tratarDepositoRemoto(ws, msg); break;
      case "carta_enviar": tratarCartaEnviar(ws, msg); break;
      case "carta_devolver": tratarCartaDevolver(ws, msg); break;
      case "sapato": tratarSapato(ws, msg); break;
      case "pegar_natural": tratarPegarNatural(ws, msg); break;
      case "trocar": tratarTrocar(ws, msg); break;
      case "pegar_presente": tratarPegarPresente(ws); break;
      case "decorar": tratarDecorar(ws, msg); break;
      case "coletar_decoracao": tratarColetarDecoracao(ws, msg); break;
      case "aterro": tratarAterro(ws, msg); break;
      case "saque": tratarSaque(ws, msg); break;
      case "saque_entrega": tratarSaqueEntrega(ws, msg); break;
      case "explorar": tratarExplorar(ws, msg); break;
      case "guardar": tratarGuardar(ws, msg); break;
      case "retirar": tratarRetirar(ws, msg); break;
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
