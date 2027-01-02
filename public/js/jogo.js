/**
 * jogo.js — Estado da partida e renderização da grade 5×5.
 *
 * Guarda a matriz do mundo, os jogadores da sala, as CONSTRUÇÕES, os PONTOS, o tempo que
 * falta e a posição de cada um. Posições, construções, pontos e mudanças no mapa são
 * decididos pelo servidor; este módulo só aplica o que ele manda.
 *
 * Organização do arquivo:
 *   1. Estado
 *   2. Ciclo de vida da partida (iniciar / encerrar) e relógio
 *   3. Jogadores, pontos e mudanças no mapa
 *   4. Construções (variável acessível por código a todos os módulos)
 *   5. Consultas e movimento
 *   6. Renderização
 */

import {
  TAMANHO_VISIVEL, CENTRO_VISIVEL, COR_LIMITE, BIOMAS, CONTEUDOS, CONSTRUCOES, ITENS, MUROS
} from "./config.js";
import { gerarMundo, aplicarUmidade } from "./mundo.js";
import { motivoBloqueioDeMovimento, motivoNaoPodeColocar, temOceanoPerto } from "./regras.js";

const elGrid = document.getElementById("grid5x5");
const elGridVazio = document.getElementById("gridVazio");
const elInfoPosicao = document.getElementById("infoPosicao");
const elInfoMatriz = document.getElementById("infoMatriz");
const elInfoSeed = document.getElementById("infoSeed");
const elInfoBioma = document.getElementById("infoBioma");
const elInfoNeste = document.getElementById("infoNeste");
const elInfoTempo = document.getElementById("infoTempo");
const elInfoPontos = document.getElementById("infoPontos");

const chave = (x, y) => `${x},${y}`;

/* ================================ 1. ESTADO ================================ */

/** Estado "sem partida": usado ao carregar a página e ao sair da sala. */
function estadoInicial() {
  return {
    ativo: false,
    matriz: [],                       // matriz[y][x] = { x, y, bioma, cor, conteudo }
    tamanho: 0,
    seed: 0,
    meuId: null,
    hostId: null,
    jogadores: new Map(),             // id → { id, nome, x, y, cor }
    pontos: new Map(),                // id do jogador → pontos (valor das construções dele)
    fimEm: 0,                         // instante (ms, relógio local) em que a partida acaba
    construcoes: new Map(),           // donoId → [construção, ...]  (lista de cada jogador)
    construcoesPorPosicao: new Map(), // "x,y" → construção          (consulta rápida por bloco)
    decoracoes: new Map()             // "x,y" → [item, ...]          (decorações do bloco, de qualquer jogador)
  };
}

let estado = estadoInicial();

/* ====================== 2. CICLO DE VIDA DA PARTIDA ====================== */

/** Começa a partida com os dados enviados pelo servidor (gera o mundo localmente). */
export function iniciarJogo({
  seed, tamanho, geracao, meuId, hostId, jogadores,
  construcoes = [], alteracoes = [], decoracoes = [], eventos = [], desafios = [], muros = [], pontos = {}, restanteMs = 0
}) {
  estado = {
    ...estadoInicial(),
    ativo: true,
    matriz: gerarMundo(tamanho, seed, geracao),
    tamanho,
    seed,
    meuId,
    hostId,
    jogadores: new Map(jogadores.map((j) => [j.id, { ...j }])),
    fimEm: Date.now() + restanteMs
  };
  eventos.forEach((e) => aplicarUmidade(estado.matriz, e.x, e.y, e.lado, e.delta)); // chuvas e tempestades já ocorridas
  estado.desafios = desafios;
  estado.muros = new Map(muros.map((m) => [chave(m.x, m.y), m]));
  alteracoes.forEach((a) => { estado.matriz[a.y][a.x].conteudo = a.conteudo; });
  construcoes.forEach(guardarConstrucao);
  decoracoes.forEach((d) => estado.decoracoes.set(chave(d.x, d.y), [...d.itens]));
  guardarPontos(pontos);

  iniciarRelogio();
  renderizarGrade();
}

/** Encerra a partida e limpa a tela. */
export function encerrarJogo() {
  pararRelogio();
  estado = estadoInicial();
  atualizarRelogio();
  renderizarGrade();
}

/* ---- Relógio: conta o tempo que falta (o servidor é quem encerra a partida) ---- */

let relogio = null;

function iniciarRelogio() {
  pararRelogio();
  relogio = setInterval(atualizarRelogio, 1000);
  atualizarRelogio();
}

function pararRelogio() {
  clearInterval(relogio);
  relogio = null;
}

/** Milissegundos que faltam para o fim da partida. */
export function obterRestanteMs() {
  return Math.max(0, estado.fimEm - Date.now());
}

function atualizarRelogio() {
  if (!estado.ativo) {
    elInfoTempo.textContent = "⏱️ Tempo: -";
    elInfoTempo.classList.remove("urgente");
    return;
  }
  const total = Math.ceil(obterRestanteMs() / 1000);
  const minutos = String(Math.floor(total / 60)).padStart(2, "0");
  const segundos = String(total % 60).padStart(2, "0");
  elInfoTempo.textContent = `⏱️ Tempo: ${minutos}:${segundos}`;
  elInfoTempo.classList.toggle("urgente", total <= 60);
}

export function estaAtivo() {
  return estado.ativo;
}

/* ================= 3. JOGADORES, PONTOS E MUDANÇAS NO MAPA ================= */

export function adicionarJogador(jogador) {
  estado.jogadores.set(jogador.id, { ...jogador });
  renderizarGrade();
}

/** Remove o jogador e todas as construções dele. */
export function removerJogador(id) {
  estado.jogadores.delete(id);
  for (const construcao of estado.construcoes.get(id) ?? []) {
    estado.construcoesPorPosicao.delete(chave(construcao.x, construcao.y));
  }
  estado.construcoes.delete(id);
  renderizarGrade();
}

/** Aplica a nova posição de um jogador (confirmada pelo servidor). */
export function atualizarPosicao(id, x, y) {
  const jogador = estado.jogadores.get(id);
  if (!jogador) return;
  jogador.x = x;
  jogador.y = y;
}

/** Converte { id: pontos } (vindo do servidor) para o Map do estado. */
function guardarPontos(pontos) {
  estado.pontos = new Map(Object.entries(pontos).map(([id, valor]) => [Number(id), valor]));
}

/** Pontos atuais de cada jogador (atualizados pelo servidor). */
export function atualizarPontos(pontos) {
  guardarPontos(pontos);
  renderizarGrade();
}

export function obterPontos(id) {
  return estado.pontos.get(id) ?? 0;
}

/** Um objeto do mapa mudou (ex.: a árvore foi destruída e o bloco virou "nada"). */
export function alterarConteudo(x, y, conteudo) {
  const celula = estado.matriz[y]?.[x];
  if (!celula) return;
  celula.conteudo = conteudo;
  renderizarGrade();
}

<<<<<<< HEAD
/**
 * Aplica um evento natural vindo do servidor ({ evento, x, y, lado, ... }) e devolve um resumo:
 *   chuva/tempestade → { mudaram } blocos que mudaram de bioma (o conteúdo do bloco não muda)
 *   terremoto        → { danificadas } construções danificadas (ids), cada uma com o custo do conserto
 *   queimada         → { queimados } blocos que perderam o conteúdo (e as decorações)
 */
export function aplicarEventoNatural(msg) {
  const resumo = {};
  if (msg.evento === "terremoto") {
    resumo.danificadas = [];
    for (const { id, conserto } of msg.danificadas ?? []) {
      const construcao = obterConstrucaoPorId(id);
      if (!construcao) continue;
      construcao.danificada = true;
      construcao.conserto = conserto;
      resumo.danificadas.push(construcao);
    }
  } else if (msg.evento === "queimada") {
    for (const a of msg.alteracoes ?? []) {
      const celula = estado.matriz[a.y]?.[a.x];
      if (celula) celula.conteudo = a.conteudo;
    }
    for (const d of msg.decoracoesRemovidas ?? []) estado.decoracoes.delete(chave(d.x, d.y));
    resumo.queimados = (msg.alteracoes ?? []).length;
  } else {
    resumo.mudaram = aplicarUmidade(estado.matriz, msg.x, msg.y, msg.lado, msg.delta).length;
  }
  renderizarGrade();
  return resumo;
}

/** O dono consertou uma construção danificada. */
export function consertarConstrucao(id) {
  const construcao = obterConstrucaoPorId(id);
  if (!construcao) return;
  delete construcao.danificada;
  delete construcao.conserto;
  renderizarGrade();
}

/* ---- Muros (ligam duas torres do mesmo dono; ninguém atravessa) ---- */

export function adicionarMuros(muros) {
  for (const m of muros) estado.muros.set(chave(m.x, m.y), m);
  renderizarGrade();
}

export function removerMuros(celulas) {
  for (const c of celulas) estado.muros.delete(chave(c.x, c.y));
  renderizarGrade();
}

/** Leitura do mundo para `opcoesDeMuro` (regras.js). */
export function leitorDoMundo() {
  return {
    celula: (x, y) => estado.matriz[y]?.[x],
    temConstrucao: (x, y) => estado.construcoesPorPosicao.has(chave(x, y)),
    temMuro: (x, y) => estado.muros.has(chave(x, y))
  };
}

/** Desafios atuais do mercado de desafios (iguais para todos os jogadores). */
export function obterDesafios() {
  return estado.desafios ?? [];
}

export function definirDesafios(desafios) {
  estado.desafios = desafios;
}

=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
/** As decorações de um bloco mudaram (lista completa vinda do servidor). */
export function atualizarDecoracoes(x, y, itens) {
  if (itens.length) estado.decoracoes.set(chave(x, y), [...itens]);
  else estado.decoracoes.delete(chave(x, y));
  renderizarGrade();
}

/** Decorações do bloco (x, y), em ordem. */
export function obterDecoracoes(x, y) {
  return estado.decoracoes.get(chave(x, y)) ?? [];
}

/* ============================== 4. CONSTRUÇÕES ============================== */

/** Guarda a construção na lista do dono e no índice por posição (sem redesenhar). */
function guardarConstrucao(construcao) {
  const copia = { ...construcao };
  if (!estado.construcoes.has(copia.donoId)) estado.construcoes.set(copia.donoId, []);
  estado.construcoes.get(copia.donoId).push(copia);
  estado.construcoesPorPosicao.set(chave(copia.x, copia.y), copia);
}

export function adicionarConstrucao(construcao) {
  guardarConstrucao(construcao);
  renderizarGrade();
}

/** Tira a construção da lista do respectivo jogador. */
export function removerConstrucao(id) {
  const construcao = obterConstrucaoPorId(id);
  if (!construcao) return;

  const lista = estado.construcoes.get(construcao.donoId) ?? [];
  const indice = lista.indexOf(construcao);
  if (indice >= 0) lista.splice(indice, 1);
  estado.construcoesPorPosicao.delete(chave(construcao.x, construcao.y));
  renderizarGrade();
}

/** Atualiza um bloco especial sem dono (slots ou trocas mudaram porque alguém usou). */
export function atualizarNatural(id, dados) {
  const construcao = obterConstrucaoPorId(id);
  if (construcao) Object.assign(construcao, dados);
}

export function melhorarConstrucao(id, nivel, melhorias = null, extensaoAtiva = false) {
  const construcao = obterConstrucaoPorId(id);
  if (!construcao) return;
  construcao.nivel = nivel;
  if (melhorias) construcao.melhorias = [...melhorias];
  construcao.extensaoAtiva = !!extensaoAtiva;
  renderizarGrade();
}

/**
 * Construções da sala: de todos os jogadores ou só de um dono.
 * (Para mecânicas futuras; não é exibido como lista na interface.)
 */
export function obterConstrucoes(donoId = null) {
  if (donoId !== null) return [...(estado.construcoes.get(donoId) ?? [])];
  return [...estado.construcoes.values()].flat();
}

export function obterConstrucaoPorId(id) {
  return obterConstrucoes().find((c) => c.id === id) ?? null;
}

export function obterCelula(x, y) {
  return estado.matriz?.[y]?.[x] ?? null;
}

/** Lado do mapa (em blocos). */
export function obterTamanhoMapa() {
  return estado.tamanho;
}

export function obterConstrucaoNaPosicao(x, y) {
  return estado.construcoesPorPosicao.get(chave(x, y)) ?? null;
}

/** A casa do meu jogador (ou null). */
export function obterMinhaCasa() {
  return obterConstrucoes(estado.meuId).find((c) => c.tipo === "casa") ?? null;
}

/* ====================== 5. CONSULTAS E MOVIMENTO ====================== */

export function obterMeuId() {
  return estado.meuId;
}

export function obterHostId() {
  return estado.hostId;
}

export function obterJogadores() {
  return [...estado.jogadores.values()];
}

export function obterMeuJogador() {
  return estado.jogadores.get(estado.meuId) || null;
}

/**
 * Bloco onde o meu jogador está: { x, y, bioma, cor, conteudo, construcao }.
 * `conteudo` é o do mundo (nada/arvore/animais/pedra); `construcao` é a construção
 * que existir nele (ou null). Devolve null se não há partida.
 */
export function obterBlocoAtual() {
  const eu = obterMeuJogador();
  if (!eu) return null;
  return { ...estado.matriz[eu.y][eu.x], construcao: obterConstrucaoNaPosicao(eu.x, eu.y) };
}

/** Texto de "Neste bloco": a construção (se houver) ou o conteúdo do mundo. */
export function descreverNesteBloco(bloco) {
  const construcao = bloco.construcao;
  if (!construcao) return CONTEUDOS[bloco.conteudo].nome;

  const def = CONSTRUCOES[construcao.tipo];
  if (construcao.natural) return def.somenteNatural ? def.nome : `${def.nome} antigo`;
  if (construcao.donoId === estado.meuId) return construcao.tipo === "casa" ? "Sua casa" : def.nome;
  return `${def.nome} de ${construcao.donoNome}`;
}

/**
 * Por que NÃO dá para andar (dx, dy) a partir daqui? Devolve null se dá, "limite" se
 * sairia do mapa, ou o texto do motivo (ex.: oceano sem passar por um porto).
 */
export function motivoBloqueioMovimento(dx, dy) {
  const eu = obterMeuJogador();
  if (!estado.ativo || !eu) return "limite";

  const x = eu.x + dx;
  const y = eu.y + dy;
  if (x < 0 || x >= estado.tamanho || y < 0 || y >= estado.tamanho) return "limite";

  const origemTemPorto = obterConstrucaoNaPosicao(eu.x, eu.y)?.tipo === "porto";
  const destino = obterConstrucaoNaPosicao(x, y);
  const extras = {
    muro: estado.muros.has(chave(x, y)),
    torreAlheia: destino?.tipo === "torre" && destino.donoId !== eu.id
  };
  return motivoBloqueioDeMovimento(estado.matriz[eu.y][eu.x], estado.matriz[y][x], origemTemPorto, extras);
}

/** Há oceano a até `raio` blocos do meu jogador? (para pescar no oceano) */
export function temOceanoPertoDeMim(raio) {
  const eu = obterMeuJogador();
  return !!eu && estado.ativo && temOceanoPerto(estado.matriz, eu.x, eu.y, raio);
}

/** Por que NÃO dá para colocar `tipo` no bloco atual por causa do terreno (ou null se dá). */
export function avaliarColocacao(tipo) {
  const eu = obterMeuJogador();
  if (!estado.ativo || !eu) return "Entre em uma sala primeiro.";
  return motivoNaoPodeColocar(tipo, estado.matriz, eu.x, eu.y, estado.construcoesPorPosicao.has(chave(eu.x, eu.y)));
}

/* ============================= 6. RENDERIZAÇÃO ============================= */

/** Agrupa os OUTROS jogadores por posição ("x,y" → lista) para desenhar rápido. */
function agruparOutrosPorPosicao() {
  const grupos = new Map();
  for (const jogador of estado.jogadores.values()) {
    if (jogador.id === estado.meuId) continue;
    const posicao = chave(jogador.x, jogador.y);
    if (!grupos.has(posicao)) grupos.set(posicao, []);
    grupos.get(posicao).push(jogador);
  }
  return grupos;
}

/** Cria um pequeno círculo colorido com a inicial do nome de outro jogador. */
function criarMarcadorJogador(jogador) {
  const marcador = document.createElement("span");
  marcador.classList.add("marcador");
  marcador.style.backgroundColor = jogador.cor;
  marcador.textContent = (jogador.nome[0] || "?").toUpperCase();
  marcador.title = jogador.nome;
  return marcador;
}

/**
 * Ícone do que há no bloco: a construção (com a cor do dono) ou o conteúdo do mundo.
 * Devolve null para blocos "nada".
 */
function criarIconeDoBloco(celula) {
  const construcao = obterConstrucaoNaPosicao(celula.x, celula.y);
  const icone = document.createElement("span");
  icone.classList.add("icone-bloco");

  if (!construcao && estado.muros.has(chave(celula.x, celula.y))) {
    icone.classList.add("muro");
    icone.textContent = MUROS.icone;
    icone.title = "Muro: ninguém passa";
    return icone;
  }

  if (construcao) {
    const def = CONSTRUCOES[construcao.tipo];
    const dono = estado.jogadores.get(construcao.donoId);
    icone.classList.add("construcao");
    icone.style.setProperty("--cor-dono", dono ? dono.cor : "#ffffff");
    icone.textContent = def.icone + (construcao.danificada ? "⚠️" : "");
    if (construcao.danificada) icone.classList.add("danificada");
    icone.title = construcao.danificada ? `${def.nome} de ${construcao.donoNome} — DANIFICADA (terremoto)` : construcao.natural
      ? (def.somenteNatural ? def.nome : `${def.nome} antigo`)
      : `${def.nome} de ${construcao.donoNome} (nível ${construcao.nivel})`;
    return icone;
  }

  if (celula.conteudo === "nada") return null;
  icone.textContent = CONTEUDOS[celula.conteudo].icone;
  icone.title = CONTEUDOS[celula.conteudo].nome;
  return icone;
}

/** Cria o elemento de um bloco da grade visível. (vx, vy) = posição na grade; (mx, my) = no mapa. */
function criarBloco(vx, vy, mx, my, outrosPorPosicao, saqueadoresPorPosicao) {
  const bloco = document.createElement("div");
  bloco.classList.add("bloco");

  const spanCoord = document.createElement("span");
  spanCoord.classList.add("coord");

  const dentroDoLimite = mx >= 0 && mx < estado.tamanho && my >= 0 && my < estado.tamanho;

  if (dentroDoLimite) {
    const celula = estado.matriz[my][mx];
    bloco.style.backgroundColor = celula.cor;
    spanCoord.textContent = `${mx},${my}`;

    const icone = criarIconeDoBloco(celula);
    if (icone) bloco.appendChild(icone);
  } else {
    bloco.classList.add("fora-limite");
    bloco.style.backgroundColor = COR_LIMITE;
    spanCoord.textContent = "LIM";
  }
  bloco.appendChild(spanCoord);

  // Outros jogadores que estão neste bloco
  const outros = outrosPorPosicao.get(chave(mx, my));
  if (outros) {
    const caixa = document.createElement("div");
    caixa.classList.add("marcadores");
    outros.forEach((jogador) => caixa.appendChild(criarMarcadorJogador(jogador)));
    bloco.appendChild(caixa);
  }

  // Decorações (bazar): emojis pequenos no canto inferior esquerdo, visíveis para todos
  const decoracoes = dentroDoLimite ? estado.decoracoes.get(chave(mx, my)) : null;
  if (decoracoes?.length) {
    const elDecoracoes = document.createElement("span");
    elDecoracoes.classList.add("decoracoes");
    elDecoracoes.textContent = decoracoes.map((item) => ITENS[item]?.icone ?? "").join("");
    elDecoracoes.setAttribute("aria-label", "Decorações");
    bloco.appendChild(elDecoracoes);
  }

  // Saqueadores em missão (animação; ver saque.js)
  const saqueadores = saqueadoresPorPosicao.get(chave(mx, my));
  if (saqueadores) {
    const elSaqueadores = document.createElement("span");
    elSaqueadores.classList.add("saqueadores");
    elSaqueadores.textContent = saqueadores.icone;
    elSaqueadores.setAttribute("aria-label", "Saqueadores");
    bloco.appendChild(elSaqueadores);
  }

  // O meu bonequinho fica sempre no centro da grade
  if (vx === CENTRO_VISIVEL && vy === CENTRO_VISIVEL) {
    const bonequinho = document.createElement("span");
    bonequinho.classList.add("bonequinho");
    bonequinho.textContent = "🧍";
    bonequinho.setAttribute("aria-label", "Você");
    bloco.appendChild(bonequinho);
  }

  return bloco;
}

/** Quem fornece os saqueadores a desenhar: () => [{ x, y, carregando }] (definido por saque.js). */
let provedorDeSaqueadores = () => [];

export function definirProvedorDeSaqueadores(funcao) {
  provedorDeSaqueadores = funcao;
}

/** Redesenha a grade 5×5 centrada no meu jogador e atualiza as informações de status. */
export function renderizarGrade() {
  const eu = obterMeuJogador();

  // Sem partida: esconde a grade e mostra o aviso
  if (!estado.ativo || !eu) {
    elGrid.hidden = true;
    elGrid.replaceChildren();
    elGridVazio.hidden = false;
    elInfoPosicao.textContent = "Posição: -";
    elInfoMatriz.textContent = "Matriz: -";
    elInfoSeed.textContent = "Seed: -";
    elInfoBioma.textContent = "Bioma: -";
    elInfoNeste.textContent = "Neste bloco: -";
    elInfoPontos.textContent = "⭐ Pontos: -";
    return;
  }

  elGrid.hidden = false;
  elGridVazio.hidden = true;

  const blocoAtual = obterBlocoAtual();
  elInfoPosicao.textContent = `Posição: (${eu.x}, ${eu.y})`;
  elInfoMatriz.textContent = `Matriz: ${estado.tamanho} × ${estado.tamanho}`;
  elInfoSeed.textContent = `Seed: ${estado.seed}`;
  elInfoBioma.textContent = `Bioma: ${BIOMAS[blocoAtual.bioma].nome}`;
  elInfoNeste.textContent = `Neste bloco: ${descreverNesteBloco(blocoAtual)}`;
  elInfoPontos.textContent = `⭐ Pontos: ${obterPontos(estado.meuId)}`;

  const outrosPorPosicao = agruparOutrosPorPosicao();
  const saqueadoresPorPosicao = new Map(provedorDeSaqueadores().map((s) => [chave(s.x, s.y), s]));
  const blocos = [];

  for (let vy = 0; vy < TAMANHO_VISIVEL; vy++) {
    for (let vx = 0; vx < TAMANHO_VISIVEL; vx++) {
      // Coordenada no mapa para que o meu jogador fique no centro (2, 2) da grade
      const mx = eu.x + (vx - CENTRO_VISIVEL);
      const my = eu.y + (vy - CENTRO_VISIVEL);
      blocos.push(criarBloco(vx, vy, mx, my, outrosPorPosicao, saqueadoresPorPosicao));
    }
  }

  elGrid.replaceChildren(...blocos);
}
