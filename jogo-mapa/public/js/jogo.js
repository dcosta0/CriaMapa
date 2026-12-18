/**
 * jogo.js — Estado da partida e renderização da grade 5×5.
 *
 * Guarda a matriz do mundo, os jogadores da sala e a posição de cada um.
 * As posições são decididas pelo servidor; este módulo só aplica o que ele manda.
 *
 * Organização do arquivo:
 *   1. Estado
 *   2. Ciclo de vida da partida (iniciar / encerrar)
 *   3. Jogadores
 *   4. Consultas e movimento
 *   5. Renderização
 */

import { TAMANHO_VISIVEL, CENTRO_VISIVEL, COR_LIMITE, BIOMAS } from "./config.js";
import { gerarMundo } from "./mundo.js";

const elGrid = document.getElementById("grid5x5");
const elGridVazio = document.getElementById("gridVazio");
const elInfoPosicao = document.getElementById("infoPosicao");
const elInfoMatriz = document.getElementById("infoMatriz");
const elInfoSeed = document.getElementById("infoSeed");
const elInfoBioma = document.getElementById("infoBioma");

/* ================================ 1. ESTADO ================================ */

/** Estado "sem partida": usado ao carregar a página e ao sair da sala. */
function estadoInicial() {
  return {
    ativo: false,
    matriz: [],            // matriz[y][x] = { x, y, bioma, cor }
    tamanho: 0,
    seed: 0,
    meuId: null,
    hostId: null,
    jogadores: new Map()   // id → { id, nome, x, y, cor }
  };
}

let estado = estadoInicial();

/* ====================== 2. CICLO DE VIDA DA PARTIDA ====================== */

/** Começa a partida com os dados enviados pelo servidor (gera o mundo localmente). */
export function iniciarJogo({ seed, tamanho, meuId, hostId, jogadores }) {
  estado = {
    ativo: true,
    matriz: gerarMundo(tamanho, seed),
    tamanho,
    seed,
    meuId,
    hostId,
    jogadores: new Map(jogadores.map((j) => [j.id, { ...j }]))
  };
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

export function removerJogador(id) {
  estado.jogadores.delete(id);
  renderizarGrade();
}

/** Aplica a nova posição de um jogador (confirmada pelo servidor). */
export function atualizarPosicao(id, x, y) {
  const jogador = estado.jogadores.get(id);
  if (!jogador) return;
  jogador.x = x;
  jogador.y = y;
}

/* ====================== 4. CONSULTAS E MOVIMENTO ====================== */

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

/** Célula do mapa onde o meu jogador está (ou null se não há partida). */
export function obterBlocoAtual() {
  const eu = obterMeuJogador();
  return eu ? estado.matriz[eu.y][eu.x] : null;
}

/** Indica se andar (dx, dy) a partir da posição atual não sai do mapa. */
export function podeMover(dx, dy) {
  const eu = obterMeuJogador();
  if (!estado.ativo || !eu) return false;
  const x = eu.x + dx;
  const y = eu.y + dy;
  return x >= 0 && x < estado.tamanho && y >= 0 && y < estado.tamanho;
}

/* ============================= 5. RENDERIZAÇÃO ============================= */

/** Agrupa os OUTROS jogadores por posição ("x,y" → lista) para desenhar rápido. */
function agruparOutrosPorPosicao() {
  const grupos = new Map();
  for (const jogador of estado.jogadores.values()) {
    if (jogador.id === estado.meuId) continue;
    const chave = `${jogador.x},${jogador.y}`;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(jogador);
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

/** Cria o elemento de um bloco da grade visível. (vx, vy) = posição na grade; (mx, my) = no mapa. */
function criarBloco(vx, vy, mx, my, outrosPorPosicao) {
  const bloco = document.createElement("div");
  bloco.classList.add("bloco");

  const spanCoord = document.createElement("span");
  spanCoord.classList.add("coord");

  const dentroDoLimite = mx >= 0 && mx < estado.tamanho && my >= 0 && my < estado.tamanho;

  if (dentroDoLimite) {
    bloco.style.backgroundColor = estado.matriz[my][mx].cor;
    spanCoord.textContent = `${mx},${my}`;
  } else {
    bloco.classList.add("fora-limite");
    bloco.style.backgroundColor = COR_LIMITE;
    spanCoord.textContent = "LIM";
  }
  bloco.appendChild(spanCoord);

  // Outros jogadores que estão neste bloco
  const outros = outrosPorPosicao.get(`${mx},${my}`);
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
    return;
  }

  elGrid.hidden = false;
  elGridVazio.hidden = true;

  elInfoPosicao.textContent = `Posição: (${eu.x}, ${eu.y})`;
  elInfoMatriz.textContent = `Matriz: ${estado.tamanho} × ${estado.tamanho}`;
  elInfoSeed.textContent = `Seed: ${estado.seed}`;
  elInfoBioma.textContent = `Bioma: ${BIOMAS[estado.matriz[eu.y][eu.x].bioma].nome}`;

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
