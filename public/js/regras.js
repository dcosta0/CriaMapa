/**
 * regras.js — Regras do jogo compartilhadas entre o servidor (que decide) e o cliente
 * (que só explica o motivo ao jogador). Funções puras: sem `document`, sem rede.
 *
 * Organização:
 *   1. Coleta       3. Pontos
 *   2. Construção   4. Movimento (oceano e porto) e raridades
 */

import {
  CONSTRUCOES, BIOMAS, CONTEUDOS, BIOMAS_SEM_CONSTRUCAO, CHANCE_JOIA_ENTRE_RAROS
} from "./config.js";

/* ================================ 1. COLETA ================================ */

/**
 * A ação de coleta existe neste bloco? (bioma certo e "Neste bloco" compatível)
 * Quando há construção no bloco, o "conteúdo efetivo" é "construcao": nenhuma ação
 * que dependa de árvore/pedra/animais funciona ali.
 */
export function acaoCombinaComBloco(acao, celula, temConstrucao) {
  if (acao.biomas && !acao.biomas.includes(celula.bioma)) return false;
  if (acao.qualquerConteudo) return true;

  const conteudoEfetivo = temConstrucao ? "construcao" : celula.conteudo;
  return acao.conteudos.includes(conteudoEfetivo);
}

/* ============================== 2. CONSTRUÇÃO ============================== */

const VIZINHOS = [[0, -1], [0, 1], [-1, 0], [1, 0]]; // cima, baixo, esquerda, direita

/** Algum bloco colado (nas 4 direções) tem este bioma? */
export function temVizinhoDoBioma(matriz, x, y, bioma) {
  return VIZINHOS.some(([dx, dy]) => matriz[y + dy]?.[x + dx]?.bioma === bioma);
}

/**
 * Motivo pelo qual NÃO dá para colocar `tipo` no bloco (x, y) por causa do TERRENO
 * (ou null se dá). `existeConstrucao`: já há uma construção nesse bloco.
 */
export function motivoNaoPodeColocar(tipo, matriz, x, y, existeConstrucao) {
  const def = CONSTRUCOES[tipo];
  const celula = matriz[y][x];

  if (existeConstrucao) return "Já existe uma construção neste bloco.";

  const permitidos = def.blocos ?? ["nada"];
  if (!permitidos.includes(celula.conteudo)) {
    const nomes = permitidos.map((c) => `'${CONTEUDOS[c].nome.toLowerCase()}'`).join(" ou ");
    return `Só é possível colocar ${def.nome} em blocos com ${nomes}.`;
  }

  const proibidos = def.biomasProibidos ?? BIOMAS_SEM_CONSTRUCAO;
  if (proibidos.includes(celula.bioma)) {
    return `Não é possível colocar ${def.nome} no bioma ${BIOMAS[celula.bioma].nome}.`;
  }

  if (def.vizinhoDeBioma && !temVizinhoDoBioma(matriz, x, y, def.vizinhoDeBioma)) {
    return `${def.nome} precisa ficar ao lado de um bloco de ${BIOMAS[def.vizinhoDeBioma].nome}.`;
  }

  return null;
}

/** Nível em que a construção nasce (ex.: pedreira sobre pedra já começa no nível 2). */
export function nivelInicial(tipo, celula) {
  const def = CONSTRUCOES[tipo];
  return def.nivelEmPedra && celula.conteudo === "pedra" ? def.nivelEmPedra : 1;
}

/* ================================== 3. PONTOS ================================== */

/** Pontos que uma construção vale agora (depende do nível). */
export function pontosDaConstrucao(construcao) {
  return CONSTRUCOES[construcao.tipo].niveis[construcao.nivel - 1]?.pontos ?? 0;
}

/** Soma dos pontos de uma lista de construções. */
export function somarPontos(construcoes) {
  return construcoes.reduce((total, construcao) => total + pontosDaConstrucao(construcao), 0);
}

/* ============================ 4. MOVIMENTO E RARIDADES ============================ */

/**
 * O jogador só entra no oceano partindo de um porto — e, dentro do oceano, anda
 * livremente. Sair do oceano para a terra é sempre permitido.
 * Devolve o motivo do bloqueio, ou null se o movimento é permitido.
 */
export function motivoBloqueioDeMovimento(origem, destino, origemTemPorto) {
  if (destino.bioma !== "OCEANO") return null;
  if (origem.bioma === "OCEANO" || origemTemPorto) return null;
  return "🌊 Você só entra no oceano passando por um porto.";
}

/** Sorteia um item raro: joia rara ou pedra rara. */
export function sortearRaro() {
  return Math.random() < CHANCE_JOIA_ENTRE_RAROS ? "joia_rara" : "pedra_rara";
}
