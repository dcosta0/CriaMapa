/**
 * config.js — Constantes e dados do jogo, compartilhados pelo cliente E pelo servidor
 * (por isso este arquivo não pode usar nada do navegador, como `document`).
 *
 * Organização:
 *   1. Grade visível            5. Ações de coleta (e chance de destruir o objeto)
 *   2. Mapa e biomas            6. Construções (níveis, pontos, produção)
 *   3. Partida (duração)        7. Receitas de fabricação (feitas na casa)
 *   4. Conteúdo dos blocos e itens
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

/** Biomas onde não dá para construir (exceto construções que digam o contrário, como o porto). */
export const BIOMAS_SEM_CONSTRUCAO = ["OCEANO", "RIO"];

/* ============================== 3. PARTIDA ============================== */

export const DURACAO_MIN_MINUTOS = 1;
export const DURACAO_MAX_MINUTOS = 60;     // no máximo uma hora
export const DURACAO_PADRAO_MINUTOS = 15;

/* =================== 4. CONTEÚDO DOS BLOCOS E ITENS =================== */

/**
 * "Neste bloco": o que existe em cada bloco além do bioma. É sorteado a partir da
 * seed (todos os jogadores veem o mesmo) e pode MUDAR durante a partida: coletar
 * de uma árvore, pedra ou animais pode destruí-los (ver `chanceDestruir`).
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

export const SLOTS_INVENTARIO = 16; // espaços do inventário do jogador
export const MAX_POR_SLOT = 20;     // itens iguais empilhados por espaço (1 a 20)

/** Catálogo de itens do jogo (materiais, ferramentas, raridades e construções guardadas). */
export const ITENS = {
  madeira:    { nome: "Madeira",       icone: "🪵" },
  pedra:      { nome: "Pedra",         icone: "🪨" },
  peixe:      { nome: "Peixe",         icone: "🐟" },
  carne:      { nome: "Carne",         icone: "🍖" },
  areia:      { nome: "Areia",         icone: "🟨" },
  gelo:       { nome: "Gelo",          icone: "🧊" },
  fruta:      { nome: "Fruta",         icone: "🍎" },
  cacto:      { nome: "Cacto",         icone: "🌵" },
  // Raridades (quebrar pedra com picareta e pedreiras)
  pedra_rara: { nome: "Pedra rara",    icone: "🔷" },
  joia_rara:  { nome: "Joia rara",     icone: "💎" },
  // Ferramentas: precisam estar no inventário do jogador para certas ações
  machado:    { nome: "Machado",       icone: "🪓" },
  picareta:   { nome: "Picareta",      icone: "⛏️" },
  vara_pesca: { nome: "Vara de pesca", icone: "🎣" },
  lanca:      { nome: "Lança",         icone: "🗡️" },
  // Construções fabricadas na casa (ou destruídas): ficam no inventário até serem colocadas no mapa
  bau:        { nome: "Baú",           icone: "📦" },
  pedreira:   { nome: "Pedreira",      icone: "⛰️" },
  porto:      { nome: "Porto",         icone: "⚓" },
  monumento:  { nome: "Monumento",     icone: "🗿" },
  templo:     { nome: "Templo",        icone: "🏛️" }
};

/** Chance de uma pedra rara/joia rara ao quebrar pedra com a picareta. */
export const CHANCE_RARO_PICARETA = 0.05;

/** Quando sai um item raro, chance de ser joia (o resto é pedra rara). */
export const CHANCE_JOIA_ENTRE_RAROS = 0.5;

/**
 * Se true, os materiais guardados na casa também valem para MELHORAR construções de
 * longe. Se false, só valem enquanto o jogador está em cima da própria casa.
 * (Fabricar sempre acontece na casa, então sempre usa a casa.)
 */
export const MATERIAIS_DA_CASA_A_DISTANCIA = true;

/* ============================ 5. AÇÕES DE COLETA ============================ */

/**
 * Cada ação de coleta:
 *   id, nome, icone, descricao
 *   conteudos        "Neste bloco" exigido (arvore, animais, pedra) — ações só funcionam
 *                    em blocos que tenham algo, nunca em "nada"
 *   qualquerConteudo true = não depende do "Neste bloco" (só gelo e areia)
 *   biomas           (opcional) chaves de bioma onde a ação existe
 *   requer           (opcional) item que precisa estar no inventário do jogador
 *   gera             { item, min, max } — item e faixa de quantidade sorteada
 *   chanceDestruir   chance (0 a 1) do objeto do bloco sumir depois da ação
 *   raro             (opcional) chance de, além do ganho normal, vir uma pedra/joia rara
 */
export const ACOES_COLETA = [
  { id: "colher_frutas", nome: "Colher frutas", icone: "🍎",
    descricao: "Procura frutas na árvore.",
    conteudos: ["arvore"], biomas: ["PLANICIE", "FLORESTA"],
    gera: { item: "fruta", min: 1, max: 2 }, chanceDestruir: 0.20 },

  { id: "juntar_gravetos", nome: "Juntar gravetos", icone: "🌿",
    descricao: "Recolhe galhos caídos perto da árvore.",
    conteudos: ["arvore"], biomas: ["PLANICIE", "FLORESTA", "MONTANHA", "NEVE"],
    gera: { item: "madeira", min: 1, max: 1 }, chanceDestruir: 0.15 },

  { id: "cortar_arvore", nome: "Cortar árvore", icone: "🪓",
    descricao: "Derruba a árvore para pegar madeira.",
    conteudos: ["arvore"], biomas: ["PLANICIE", "FLORESTA", "MONTANHA", "NEVE"],
    requer: "machado",
    gera: { item: "madeira", min: 2, max: 4 }, chanceDestruir: 0.50 },

  { id: "colher_cacto", nome: "Colher cacto", icone: "🌵",
    descricao: "Corta um cacto com cuidado.",
    conteudos: ["arvore"], biomas: ["DESERTO"],
    gera: { item: "cacto", min: 1, max: 2 }, chanceDestruir: 0.20 },

  { id: "minerar_pedra", nome: "Quebrar pedra", icone: "⛏️",
    descricao: "Quebra a pedra deste bloco (pode revelar uma raridade).",
    conteudos: ["pedra"],
    requer: "picareta",
    gera: { item: "pedra", min: 1, max: 3 }, chanceDestruir: 0.30, raro: CHANCE_RARO_PICARETA },

  { id: "pescar", nome: "Pescar", icone: "🎣",
    descricao: "Pesca os animais da água.",
    conteudos: ["animais"], biomas: ["RIO", "OCEANO", "PRAIA"],
    requer: "vara_pesca",
    gera: { item: "peixe", min: 1, max: 2 }, chanceDestruir: 0.10 },

  { id: "cacar", nome: "Caçar", icone: "🏹",
    descricao: "Caça os animais deste bloco.",
    conteudos: ["animais"], biomas: ["DESERTO", "PLANICIE", "FLORESTA", "MONTANHA", "NEVE"],
    requer: "lanca",
    gera: { item: "carne", min: 1, max: 2 }, chanceDestruir: 0.35 },

  // Exceções: funcionam mesmo em blocos "nada" e não destroem nada
  { id: "quebrar_gelo", nome: "Quebrar gelo", icone: "🧊",
    descricao: "Lasca blocos de gelo da neve.",
    qualquerConteudo: true, biomas: ["NEVE"],
    gera: { item: "gelo", min: 1, max: 2 } },

  { id: "coletar_areia", nome: "Coletar areia", icone: "🏖️",
    descricao: "Enche as mãos de areia.",
    qualquerConteudo: true, biomas: ["PRAIA", "DESERTO"],
    gera: { item: "areia", min: 2, max: 4 } }
];

/* ====================== 6. CONSTRUÇÕES E NÍVEIS ====================== */

/**
 * Cada construção:
 *   nome, icone, descricao
 *   destruivel      false = não pode ser destruída (a casa)
 *   item            item fabricado na casa e colocado no mapa; volta ao inventário ao destruir
 *   blocos          conteúdos de bloco onde pode ser colocada (padrão: só "nada")
 *   biomasProibidos biomas onde NÃO pode (padrão: BIOMAS_SEM_CONSTRUCAO)
 *   vizinhoDeBioma  exige um bloco desse bioma colado (acima/abaixo/esquerda/direita)
 *   nivelEmPedra    nível inicial se colocada sobre um bloco de pedra
 *   niveis          lista de níveis; niveis[0] é o básico:
 *       pontos      pontos que a construção vale NESSE nível (subir de nível soma a diferença)
 *       custo       materiais para SUBIR até esse nível
 *       slots       espaços de armazenamento (sem `slots` = não guarda itens)
 *       intervaloSeg / chanceRara   só da pedreira: produção de pedra
 * Para criar outra construção: acrescente aqui, uma receita em RECEITAS_ITENS, o item em
 * ITENS e (se quiser) uma missão que a libere em ARVORE (habilidades.js).
 */
export const CONSTRUCOES = {
  casa: {
    nome: "Casa", icone: "🏠", destruivel: false,
    descricao: "Sua base: guarda itens, fabrica ferramentas e construções.",
    niveis: [
      { slots: 12, pontos: 0 },
      { slots: 20, pontos: 5,  custo: { madeira: 10, pedra: 5 } },
      { slots: 30, pontos: 12, custo: { madeira: 20, pedra: 15 } },
      { slots: 40, pontos: 25, custo: { madeira: 30, pedra: 30, pedra_rara: 1 } }
    ]
  },
  bau: {
    nome: "Baú", icone: "📦", destruivel: true, item: "bau",
    descricao: "Armazenamento extra em qualquer bloco vazio.",
    niveis: [
      { slots: 8,  pontos: 1 },
      { slots: 14, pontos: 2, custo: { madeira: 8, pedra: 4 } },
      { slots: 20, pontos: 4, custo: { madeira: 12, pedra: 10 } }
    ]
  },
  pedreira: {
    nome: "Pedreira", icone: "⛰️", destruivel: true, item: "pedreira",
    descricao: "Produz pedra sozinha. Em um bloco de pedra, já começa no nível 2.",
    blocos: ["nada", "pedra"], nivelEmPedra: 2,
    niveis: [
      { slots: 2, pontos: 4,  intervaloSeg: 10, chanceRara: 0.01 },
      { slots: 2, pontos: 8,  intervaloSeg: 8,  chanceRara: 0.02, custo: { madeira: 10, pedra: 10 } },
      { slots: 2, pontos: 14, intervaloSeg: 6,  chanceRara: 0.04, custo: { madeira: 15, pedra: 20, pedra_rara: 1 } }
    ]
  },
  porto: {
    nome: "Porto", icone: "⚓", destruivel: true, item: "porto",
    descricao: "Ao lado do oceano. Quem passa por ele pode navegar pelo oceano.",
    biomasProibidos: ["OCEANO"], vizinhoDeBioma: "OCEANO",
    niveis: [
      { pontos: 5 },
      { pontos: 9,  custo: { madeira: 15, pedra: 10 } },
      { pontos: 15, custo: { madeira: 25, pedra: 20 } }
    ]
  },
  monumento: {
    nome: "Monumento", icone: "🗿", destruivel: true, item: "monumento",
    descricao: "Só rende pontos. Melhore para render mais.",
    niveis: [
      { pontos: 10 },
      { pontos: 22, custo: { pedra: 30, pedra_rara: 1 } },
      { pontos: 40, custo: { pedra: 40, pedra_rara: 2 } }
    ]
  },
  templo: {
    nome: "Templo", icone: "🏛️", destruivel: true, item: "templo",
    descricao: "Só rende pontos. Melhore para render mais.",
    niveis: [
      { pontos: 10 },
      { pontos: 22, custo: { pedra: 30, joia_rara: 1 } },
      { pontos: 40, custo: { pedra: 40, joia_rara: 2 } }
    ]
  }
};

/* ======================== 7. RECEITAS DE FABRICAÇÃO ======================== */

/**
 * O que a casa fabrica (ferramentas e construções, que viram itens no inventário).
 * A chave é o id usado em `desbloqueia` (ARVORE em habilidades.js): receitas que nenhuma
 * missão libera já nascem liberadas.
 *   custo      materiais (do inventário do jogador e da casa)
 *   nivelCasa  nível mínimo da casa para a receita aparecer (padrão 1): melhorar a casa
 *              traz receitas novas
 *   unico      só fabrica se o jogador ainda não tiver um no inventário (ferramentas)
 */
export const RECEITAS_ITENS = {
  machado:    { item: "machado",    custo: { madeira: 4 },            unico: true, descricao: "Corta árvores." },
  picareta:   { item: "picareta",   custo: { madeira: 5 },            unico: true, descricao: "Quebra pedras." },
  vara_pesca: { item: "vara_pesca", custo: { madeira: 3 },            unico: true, descricao: "Pesca em rios, mares e praias." },
  lanca:      { item: "lanca",      custo: { madeira: 4, pedra: 1 },  unico: true, descricao: "Caça animais em terra." },

  // Construções: depois de fabricadas, são colocadas em um bloco do mapa
  bau:        { item: "bau",        custo: { madeira: 6 },                          descricao: "Construção de armazenamento." },
  pedreira:   { item: "pedreira",   custo: { madeira: 10, pedra: 10 },  nivelCasa: 2, descricao: "Construção que produz pedra." },
  porto:      { item: "porto",      custo: { madeira: 15, pedra: 5 },   nivelCasa: 2, descricao: "Construção que dá acesso ao oceano." },
  monumento:  { item: "monumento",  custo: { pedra: 20, madeira: 10 },  nivelCasa: 3, descricao: "Construção que rende pontos." },
  templo:     { item: "templo",     custo: { pedra: 20, areia: 10, fruta: 5 }, nivelCasa: 4, descricao: "Construção que rende pontos." }
};
