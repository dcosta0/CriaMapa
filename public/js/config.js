/**
 * config.js — Constantes e dados do jogo, compartilhados pelo cliente E pelo servidor
 * (por isso este arquivo não pode usar nada do navegador, como `document`).
 *
 * Organização:
 *   1. Grade visível      4. Itens
 *   2. Mapa e biomas      5. Construções (casa, baú...) e níveis
 *   3. Conteúdo dos blocos 6. Receitas de fabricação
 */

/* ============================ 1. GRADE VISÍVEL ============================ */

export const TAMANHO_VISIVEL = 5;                              // a tela mostra 5×5 blocos
export const CENTRO_VISIVEL = Math.floor(TAMANHO_VISIVEL / 2); // índice do bloco central (2)
export const COR_LIMITE = "#9ca3af";                           // cor dos blocos fora do mapa

/* ========================== 2. MAPA E BIOMAS ========================== */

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

/* ======================== 3. CONTEÚDO DOS BLOCOS ======================== */

/**
 * "Neste bloco": o que existe em cada bloco além do bioma. É sorteado a partir da
 * seed (todos os jogadores veem o mesmo). Construções são uma camada à parte,
 * colocada pelos jogadores por cima de blocos "nada".
 */
export const CONTEUDOS = {
  nada:    { nome: "Nada",    icone: "" },
  arvore:  { nome: "Árvore",  icone: "🌳" },
  animais: { nome: "Animais", icone: "🐾" },
  pedra:   { nome: "Pedra",   icone: "🪨" }
};

/** Chance (0 a 1) de cada conteúdo em cada bioma. O que sobrar vira "nada". */
export const CHANCE_CONTEUDO = {
  OCEANO:   { animais: 0.25 },
  RIO:      { animais: 0.40 },
  PRAIA:    { animais: 0.08, pedra: 0.03 },
  DESERTO:  { arvore: 0.05, pedra: 0.08, animais: 0.03 },
  PLANICIE: { arvore: 0.15, animais: 0.10, pedra: 0.04 },
  FLORESTA: { arvore: 0.55, animais: 0.10, pedra: 0.03 },
  MONTANHA: { pedra: 0.40, arvore: 0.05, animais: 0.03 },
  NEVE:     { pedra: 0.15, arvore: 0.05, animais: 0.06 }
};

/** Biomas onde não dá para construir (mesmo em blocos "nada"). */
export const BIOMAS_SEM_CONSTRUCAO = ["OCEANO", "RIO"];

/* ================================ 4. ITENS ================================ */

export const SLOTS_INVENTARIO = 16; // espaços do inventário do jogador
export const MAX_POR_SLOT = 20;     // itens iguais empilhados por espaço (1 a 20)

/** Catálogo de itens do jogo (materiais, ferramentas e construções guardadas). */
export const ITENS = {
  madeira:    { nome: "Madeira",       icone: "🪵" },
  pedra:      { nome: "Pedra",         icone: "🪨" },
  peixe:      { nome: "Peixe",         icone: "🐟" },
  carne:      { nome: "Carne",         icone: "🍖" },
  areia:      { nome: "Areia",         icone: "🟨" },
  gelo:       { nome: "Gelo",          icone: "🧊" },
  fruta:      { nome: "Fruta",         icone: "🍎" },
  cacto:      { nome: "Cacto",         icone: "🌵" },
  // Ferramentas: precisam estar no inventário do jogador para certas ações
  machado:    { nome: "Machado",       icone: "🪓" },
  picareta:   { nome: "Picareta",      icone: "⛏️" },
  vara_pesca: { nome: "Vara de pesca", icone: "🎣" },
  lanca:      { nome: "Lança",         icone: "🗡️" },
  // Construção destruída: volta ao inventário neste formato (nível básico)
  bau:        { nome: "Baú",           icone: "📦" }
};

/**
 * Se true, os materiais da casa também podem ser usados de longe para construir
 * (ex.: um baú numa clareira usa a madeira guardada na casa). Se false, só valem
 * enquanto o jogador está em cima da própria casa.
 */
export const MATERIAIS_DA_CASA_A_DISTANCIA = true;

/* ====================== 5. CONSTRUÇÕES E NÍVEIS ====================== */

/**
 * Cada construção:
 *   nome, icone, descricao
 *   destruivel  false = não pode ser destruída (a casa)
 *   item        item que volta ao inventário ao destruir (e que pode ser recolocado)
 *   custo       materiais para construir (só construções colocáveis)
 *   niveis      lista de níveis; niveis[0] é o básico. `slots` = espaços de armazenamento;
 *               `custo` = materiais para SUBIR até esse nível.
 * Para criar outra construção, basta acrescentar uma entrada aqui, uma missão que a
 * libere em `ARVORE` (habilidades.js) e um ícone/nome em `ITENS` se ela tiver `item`.
 */
export const CONSTRUCOES = {
  casa: {
    nome: "Casa", icone: "🏠", destruivel: false,
    descricao: "Sua base: guarda itens e fabrica ferramentas.",
    niveis: [
      { slots: 12 },
      { slots: 20, custo: { madeira: 10, pedra: 5 } },
      { slots: 30, custo: { madeira: 20, pedra: 15 } }
    ]
  },
  bau: {
    nome: "Baú", icone: "📦", destruivel: true, item: "bau",
    descricao: "Armazenamento extra em qualquer bloco vazio.",
    custo: { madeira: 6 },
    niveis: [
      { slots: 8 },
      { slots: 14, custo: { madeira: 8, pedra: 4 } },
      { slots: 20, custo: { madeira: 12, pedra: 10 } }
    ]
  }
};

/* ======================== 6. RECEITAS DE FABRICAÇÃO ======================== */

/**
 * Itens que a casa fabrica. A chave também é o id usado em `desbloqueia`
 * (ARVORE em habilidades.js): receitas que nenhuma missão libera já nascem liberadas.
 *   unico: só pode fabricar se o jogador ainda não tiver um no inventário.
 */
export const RECEITAS_ITENS = {
  machado:    { item: "machado",    custo: { madeira: 4 },             unico: true, descricao: "Corta árvores." },
  picareta:   { item: "picareta",   custo: { madeira: 5 },             unico: true, descricao: "Quebra pedras." },
  vara_pesca: { item: "vara_pesca", custo: { madeira: 3 },             unico: true, descricao: "Pesca em rios, mares e praias." },
  lanca:      { item: "lanca",      custo: { madeira: 4, pedra: 1 },   unico: true, descricao: "Caça animais em terra." }
};
