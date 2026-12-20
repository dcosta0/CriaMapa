/**
 * jogo.js — Estado da partida e renderização da grade 5×5.
 *
 * Guarda a matriz do mundo, os jogadores da sala, as CONSTRUÇÕES e a posição de cada um.
 * Posições e construções são decididas pelo servidor; este módulo só aplica o que ele manda.
 *
 * Organização do arquivo:
 *   1. Estado
 *   2. Ciclo de vida da partida (iniciar / encerrar)
 *   3. Jogadores
 *   4. Construções (variável acessível por código a todos os módulos)
 *   5. Consultas e movimento
 *   6. Renderização
 */

import {
  TAMANHO_VISIVEL, CENTRO_VISIVEL, COR_LIMITE, BIOMAS, CONTEUDOS, CONSTRUCOES
} from "./config.js";
import { gerarMundo } from "./mundo.js";

const elGrid = document.getElementById("grid5x5");
const elGridVazio = document.getElementById("gridVazio");
const elInfoPosicao = document.getElementById("infoPosicao");
const elInfoMatriz = document.getElementById("infoMatriz");
const elInfoSeed = document.getElementById("infoSeed");
const elInfoBioma = document.getElementById("infoBioma");
const elInfoNeste = document.getElementById("infoNeste");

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
    construcoes: new Map(),           // donoId → [construção, ...]  (lista de cada jogador)
    construcoesPorPosicao: new Map()  // "x,y" → construção          (consulta rápida por bloco)
  };
}

let estado = estadoInicial();

/* ====================== 2. CICLO DE VIDA DA PARTIDA ====================== */

/** Começa a partida com os dados enviados pelo servidor (gera o mundo localmente). */
export function iniciarJogo({ seed, tamanho, meuId, hostId, jogadores, construcoes = [] }) {
  estado = {
    ...estadoInicial(),
    ativo: true,
    matriz: gerarMundo(tamanho, seed),
    tamanho,
    seed,
    meuId,
    hostId,
    jogadores: new Map(jogadores.map((j) => [j.id, { ...j }]))
  };
  construcoes.forEach(guardarConstrucao);
  renderizarGrade();
}

/** Encerra a partida e limpa a tela. */
export function encerrarJogo() {
  estado = estadoInicial();
  renderizarGrade();
}

export function estaAtivo() {
  return estado.ativo;
}

/* ============================== 3. JOGADORES ============================== */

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

export function melhorarConstrucao(id, nivel) {
  const construcao = obterConstrucaoPorId(id);
  if (!construcao) return;
  construcao.nivel = nivel;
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
  if (construcao.donoId === estado.meuId) return construcao.tipo === "casa" ? "Sua casa" : def.nome;
  return `${def.nome} de ${construcao.donoNome}`;
}

/** Indica se andar (dx, dy) a partir da posição atual não sai do mapa. */
export function podeMover(dx, dy) {
  const eu = obterMeuJogador();
  if (!estado.ativo || !eu) return false;
  const x = eu.x + dx;
  const y = eu.y + dy;
  return x >= 0 && x < estado.tamanho && y >= 0 && y < estado.tamanho;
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

  if (construcao) {
    const def = CONSTRUCOES[construcao.tipo];
    const dono = estado.jogadores.get(construcao.donoId);
    icone.classList.add("construcao");
    icone.style.setProperty("--cor-dono", dono ? dono.cor : "#ffffff");
    icone.textContent = def.icone;
    icone.title = `${def.nome} de ${construcao.donoNome} (nível ${construcao.nivel})`;
    return icone;
  }

  if (celula.conteudo === "nada") return null;
  icone.textContent = CONTEUDOS[celula.conteudo].icone;
  icone.title = CONTEUDOS[celula.conteudo].nome;
  return icone;
}

/** Cria o elemento de um bloco da grade visível. (vx, vy) = posição na grade; (mx, my) = no mapa. */
function criarBloco(vx, vy, mx, my, outrosPorPosicao) {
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

  const outrosPorPosicao = agruparOutrosPorPosicao();
  const blocos = [];

  for (let vy = 0; vy < TAMANHO_VISIVEL; vy++) {
    for (let vx = 0; vx < TAMANHO_VISIVEL; vx++) {
      // Coordenada no mapa para que o meu jogador fique no centro (2, 2) da grade
      const mx = eu.x + (vx - CENTRO_VISIVEL);
      const my = eu.y + (vy - CENTRO_VISIVEL);
      blocos.push(criarBloco(vx, vy, mx, my, outrosPorPosicao));
    }
  }

  elGrid.replaceChildren(...blocos);
}
