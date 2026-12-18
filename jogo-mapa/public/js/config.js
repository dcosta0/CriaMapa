/**
 * config.js — Constantes compartilhadas por todos os módulos do cliente.
 */

/* ============================ GRADE VISÍVEL ============================ */

export const TAMANHO_VISIVEL = 5;                              // a tela mostra 5×5 blocos
export const CENTRO_VISIVEL = Math.floor(TAMANHO_VISIVEL / 2); // índice do bloco central (2)
export const COR_LIMITE = "#9ca3af";                           // cor dos blocos fora do mapa

/* ============================== MAPA ============================== */

export const TAMANHO_MIN = 1;
export const TAMANHO_MAX = 100;

/** Biomas: a chave é guardada em cada célula da matriz (campo `bioma`). */
export const BIOMAS = {
  OCEANO:   { nome: "Oceano",   cor: "#1d4ed8" },
  RIO:      { nome: "Rio",      cor: "#38bdf8" },
  PRAIA:    { nome: "Praia",    cor: "#fde68a" },
  DESERTO:  { nome: "Deserto",  cor: "#f59e0b" },
  PLANICIE: { nome: "Planície", cor: "#60f55b" },
  FLORESTA: { nome: "Floresta", cor: "#15803d" },
  MONTANHA: { nome: "Montanha", cor: "#78716c" },
  NEVE:     { nome: "Neve",     cor: "#f8fafc" }
};

/**
 * Limiares usados na geração do mundo (valores entre 0 e 1).
 * É aqui que se ajusta o "clima" do mapa:
 *  - Mais oceano e ilhas: suba `oceano` (ex.: 0.42). Mais terra firme: desça (ex.: 0.25).
 *  - Para testar a mesma seed várias vezes, altere só estes valores.
 */
export const LIMIARES = {
  oceano: 0.34,      // elevação abaixo disso = Oceano
  praia: 0.39,       // elevação abaixo disso (e acima do oceano) = Praia
  montanha: 0.68,    // elevação acima disso = Montanha
  neve: 0.78,        // elevação acima disso = Neve
  deserto: 0.33,     // umidade abaixo disso = Deserto
  planicie: 0.62,    // umidade abaixo disso = Planície (acima = Floresta)
  nascenteRio: 0.64  // elevação mínima para um ponto poder ser nascente de rio
};

/* ============================ INVENTÁRIO ============================ */

export const SLOTS_INVENTARIO = 16; // quantidade de espaços
export const MAX_POR_SLOT = 20;     // itens iguais empilhados por espaço (1 a 20)

/** Catálogo de itens do jogo. */
export const ITENS = {
  madeira: { nome: "Madeira", icone: "🪵" },
  pedra:   { nome: "Pedra",   icone: "🪨" },
  peixe:   { nome: "Peixe",   icone: "🐟" },
  areia:   { nome: "Areia",   icone: "🟨" },
  gelo:    { nome: "Gelo",    icone: "🧊" },
  fruta:   { nome: "Fruta",   icone: "🍎" },
  cacto:   { nome: "Cacto",   icone: "🌵" }
};
