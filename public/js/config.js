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

/**
 * Tipos de geração do mundo (caixa de opções ao criar a sala). A chave vai para o servidor e para
 * todos os clientes, que geram o mesmo mapa a partir da seed.
 *  - normal: biomas por ruído de valor fractal (fBm) com elevação e umidade, rios e oceano
 *  - manchas: tudo começa planície; áreas 2×2 ou 3×3 de outros biomas se espalham até 7×7, com bordas suaves
 *  - voronoi: territórios — pontos sorteados, cada bloco pertence ao ponto mais próximo (diagrama de Voronoi)
 *  - aleatorio: cada bloco sorteia o bioma sozinho, sem padrão nenhum (só repete com a mesma seed)
 */
export const TIPOS_DE_GERACAO = {
  normal:    { nome: "Ruído de valor fractal — fBm (normal)" },
  manchas:   { nome: "Planície com manchas de bioma" },
  voronoi:   { nome: "Territórios (diagrama de Voronoi)" },
  aleatorio: { nome: "Totalmente aleatório (blocos sem padrão)" }
};
export const GERACAO_PADRAO = "normal";

export const TAMANHO_MIN = 1;
export const TAMANHO_MAX = 100;

/** Biomas: a chave é guardada em cada célula da matriz (campo `bioma`). */
export const BIOMAS = {
  OCEANO:   { nome: "Oceano",   cor: "#1d4ed8" },
  RIO:      { nome: "Rio",      cor: "#38bdf8" },
  PRAIA:    { nome: "Praia",    cor: "#fde68a" },
  DESERTO:  { nome: "Deserto",  cor: "#f59e0b" },
  PLANICIE: { nome: "Planície", cor: "#60f55b" },
  FLORESTA: { nome: "Floresta", cor: "#019437" },
  MONTANHA: { nome: "Montanha", cor: "#78716c" },
  NEVE:     { nome: "Neve",     cor: "#f8fafc" },
  FLORESTA_UMIDA: { nome: "Floresta úmida", cor: "#009e6f" }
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
  neve: 0.75,        // elevação acima disso = Neve
  deserto: 0.33,     // umidade abaixo disso = Deserto
  planicie: 0.62,    // umidade abaixo disso = Planície (acima = Floresta)
  florestaUmida: 0.76, // umidade igual ou acima disso (na faixa de floresta) = Floresta úmida
  nascenteRio: 0.64  // elevação mínima para um ponto poder ser nascente de rio
};

/** Biomas onde não dá para construir (exceto construções que digam o contrário, como o porto). */
export const BIOMAS_SEM_CONSTRUCAO = ["OCEANO", "RIO"];

/* ============================== 3. PARTIDA ============================== */

export const DURACAO_MIN_MINUTOS = 1;
export const DURACAO_MAX_MINUTOS = 60;     // no máximo uma hora
export const DURACAO_PADRAO_MINUTOS = 15;

/**
 * Eventos naturais (opção do host ao criar o mundo). A cada tempo aleatório entre `min` e `max` segundos
 * (escolhidos pelo host; padrão abaixo) o servidor sorteia se algo acontece (`chance`) e qual evento:
 *   chuva       sobe a umidade de uma área `lado`×`lado` aleatória em `umidade` e refaz os biomas dela
 *               (o que há em cada bloco não muda: só o bioma)
 *   tempestade  igual à chuva, com mais umidade e numa área maior
 *   queimada    apaga tudo o que há nos blocos de uma área `lado`×`lado` (árvores, pedras, animais, decorações...),
 *               menos as construções
 *   terremoto   danifica as construções de jogadores da área (a casa não é afetada); cada uma precisa ser
 *               consertada (ação "Consertar", custo sorteado de `conserto`.min a .max madeiras e pedras)
 *               antes de qualquer ação, uso do armazenamento ou funcionamento
 */
export const EVENTOS_NATURAIS = {
  padrao: { min: 120, max: 200 },
  limiteSeg: { min: 5, max: 3600 },
  chance: 0.7,
  tipos: {
    chuva:      { nome: "Chuva",      icone: "🌧️", lado: 3, umidade: 0.10 },
    tempestade: { nome: "Tempestade", icone: "⛈️", lado: 6, umidade: 0.22 },
    terremoto:  { nome: "Terremoto",  icone: "🌋", lado: 3, conserto: { min: 1, max: 3 } },
    queimada:   { nome: "Queimada",   icone: "🔥", lado: 3 }
  }
};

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
  pedra:   { nome: "Pedra",   icone: "🪨" },
  cavalo:  { nome: "Cavalo",  icone: "🐴" },
  baleia:  { nome: "Baleia",  icone: "🐋" },
  golfinho: { nome: "Golfinho", icone: "🐬" },
  arvore_umida: { nome: "Árvore úmida", icone: "🌲" }
};

/** Chance (0 a 1) de cada conteúdo em cada bioma. O que sobrar vira "nada". */
export const CHANCE_CONTEUDO = {
  OCEANO:   { animais: 0.25, baleia: 0.10, golfinho: 0.02 },
  RIO:      { animais: 0.40 },
  PRAIA:    { animais: 0.08, pedra: 0.03, cavalo: 0.02 },
  DESERTO:  { arvore: 0.05, pedra: 0.08, animais: 0.03 },
  PLANICIE: { arvore: 0.15, animais: 0.10, pedra: 0.04, cavalo: 0.02 },
  FLORESTA: { arvore: 0.55, animais: 0.10, pedra: 0.03, cavalo: 0.10 },
  FLORESTA_UMIDA: { arvore_umida: 0.55, animais: 0.05, pedra: 0.10 },
  MONTANHA: { pedra: 0.40, arvore: 0.05, animais: 0.03 },
  NEVE:     { pedra: 0.15, arvore: 0.05, animais: 0.06 }
};

export const SLOTS_INVENTARIO = 8;  // espaços do inventário do jogador
export const MAX_CARACTERES_CARTA = 300; // tamanho máximo da mensagem de uma carta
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
  pele:       { nome: "Pele de animal", icone: "🟫" },
  cobre:      { nome: "Cobre",         icone: "🟠" },
  carvao:     { nome: "Carvão",        icone: "⚫" },
  ferro:      { nome: "Ferro",         icone: "⛓️" },
  // Resultados da refinaria
  ferro_cozido: { nome: "Ferro cozido", icone: "🔩" },
  cobre_cozido: { nome: "Cobre cozido", icone: "🔶" },
  refeicao:   { nome: "Refeição",      icone: "🍲" },
  tinta:      { nome: "Tinta",         icone: "🎨" },
  vidro:      { nome: "Vidro",         icone: "🪟" },
  poeira:     { nome: "Poeira",        icone: "🌫️" },
  // Raridades (quebrar pedra com picareta e pedreiras)
  pedra_rara: { nome: "Pedra rara",    icone: "🔷" },
  joia_rara:  { nome: "Joia rara",     icone: "💎" },
  // Ferramentas: precisam estar no inventário do jogador para certas ações
  machado:    { nome: "Machado",       icone: "🪓" },
  picareta:   { nome: "Picareta",      icone: "⛏️" },
  vara_pesca: { nome: "Vara de pesca", icone: "🎣" },
  lanca:      { nome: "Lança",         icone: "🗡️" },
  sapato:     { nome: "Sapato",        icone: "👟" },
  arpao:      { nome: "Arpão",         icone: "🔱" },
  // Construções fabricadas na casa (ou destruídas): ficam no inventário até serem colocadas no mapa
  bau:        { nome: "Armazém",           icone: "📦" },
  pedreira:   { nome: "Pedreira",      icone: "⛰️" },
  porto:      { nome: "Porto",         icone: "⚓" },
  monumento:  { nome: "Monumento",     icone: "🗿" },
  templo:     { nome: "Templo",        icone: "🏛️" },
  plantacao:  { nome: "Plantação",     icone: "🌾" },
  refinaria:  { nome: "Refinaria",     icone: "🏭" },
  aterro:     { nome: "Aterro sanitário", icone: "🗑️" },
  fazenda:    { nome: "Fazenda",       icone: "🐄" },
  acampamento: { nome: "Acampamento",  icone: "⛺" },
  servico:    { nome: "Serviço",       icone: "📜" },
  bazar:      { nome: "Bazar",         icone: "🏪" },
  // Itens do bazar: decorações (decoracao: true) vão nos blocos do mapa; a bússola é um item útil
  girassol:   { nome: "Girassol",      icone: "🌻", decoracao: true },
  presente:   { nome: "Presente",      icone: "🎁", decoracao: true },
  tulipa:     { nome: "Tulipa",        icone: "🌷", decoracao: true },
  rosa:       { nome: "Rosa",          icone: "🌹", decoracao: true },
  margarida:  { nome: "Margarida",     icone: "🌼", decoracao: true },
<<<<<<< HEAD
  bussola:    { nome: "Bússola",       icone: "🧭" },
  // Correio: a carta guarda a mensagem no próprio slot ({ item: "carta", qtd: 1, carta: { de, deId, msg } }), por isso não empilha
  correio:    { nome: "Correio",       icone: "📮" },
  carta:      { nome: "Carta",         icone: "✉️", naoEmpilha: true },
  // Oficina: o cavalo vem da fazenda; os outros itens são fabricados na oficina nível 2
  cavalo:     { nome: "Cavalo",        icone: "🐴" },
  montaria:   { nome: "Montaria",      icone: "🐎" },
  engrenagem: { nome: "Engrenagem",    icone: "⚙️" },
  cadeado:    { nome: "Cadeado",       icone: "🔒" },
  wifi:       { nome: "Wi-Fi",         icone: "📶" },
  oficina:    { nome: "Oficina",       icone: "🔧" },
  moinho:     { nome: "Moinho",        icone: "🌬️" },
  mercado_desafios: { nome: "Mercado de desafios", icone: "🎯" },
  torre:      { nome: "Torre",         icone: "🗼" }
};

/** Chance de uma pedra rara/joia rara ao quebrar pedra com a picareta. */
export const CHANCE_RARO_PICARETA = 0.05;

/** Chance de vir cobre junto ao quebrar pedra (não é mostrada ao jogador). */
export const CHANCE_COBRE = 0.25;

/** Chances (não mostradas ao jogador) de vir carvão e ferro junto ao quebrar pedra. */
export const CHANCE_CARVAO = 0.25;
export const CHANCE_FERRO = 0.15;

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
 *   chanceDestruirPorBioma  (opcional) troca a chance em certos biomas, ex.: { RIO: 0.15 }
 *   raro             (opcional) chance de, além do ganho normal, vir uma pedra/joia rara
 *   extras           (opcional) itens que SEMPRE vêm junto: [{ item, min, max }] (ex.: pele ao caçar)
 *   bonus            (opcional) itens que vêm às vezes e não são anunciados: [{ item, chance, min, max }]
 */
export const ACOES_COLETA = [
  { id: "colher_frutas", nome: "Colher frutas", icone: "🍎",
    descricao: "Procura frutas na árvore.",
    conteudos: ["arvore", "arvore_umida"], biomas: ["PLANICIE", "FLORESTA", "FLORESTA_UMIDA"],
    gera: { item: "fruta", min: 1, max: 2 }, chanceDestruir: 0.20 },

  { id: "juntar_gravetos", nome: "Juntar gravetos", icone: "🌿",
    descricao: "Recolhe galhos caídos perto da árvore.",
    conteudos: ["arvore", "arvore_umida"], biomas: ["PLANICIE", "FLORESTA", "FLORESTA_UMIDA", "MONTANHA", "NEVE"],
    gera: { item: "madeira", min: 1, max: 1 }, chanceDestruir: 0.15 },

  { id: "cortar_arvore", nome: "Cortar árvore", icone: "🪓",
    descricao: "Derruba a árvore para pegar madeira.",
    conteudos: ["arvore", "arvore_umida"], biomas: ["PLANICIE", "FLORESTA", "FLORESTA_UMIDA", "MONTANHA", "NEVE"],
    requer: "machado",
    gera: { item: "madeira", min: 4, max: 8 }, chanceDestruir: 0.50 },

  { id: "colher_cacto", nome: "Colher cacto", icone: "🌵",
    descricao: "Corta um cacto com cuidado.",
    conteudos: ["arvore"], biomas: ["DESERTO"],
    gera: { item: "cacto", min: 1, max: 2 }, chanceDestruir: 0.20 },

  { id: "minerar_pedra", nome: "Quebrar pedra", icone: "⛏️",
    descricao: "Quebra a pedra deste bloco.",
    conteudos: ["pedra"],
    requer: "picareta",
    gera: { item: "pedra", min: 1, max: 3 }, chanceDestruir: 0.30, raro: CHANCE_RARO_PICARETA,
    // Segredo: ganhos extras que a interface NÃO anuncia (o jogador só descobre ao receber)
    bonus: [
      { item: "cobre",  chance: CHANCE_COBRE,  min: 1, max: 2 },
      { item: "carvao", chance: CHANCE_CARVAO, min: 1, max: 2 },
      { item: "ferro",  chance: CHANCE_FERRO,  min: 1, max: 1 }
    ] },

  { id: "pescar", nome: "Pescar", icone: "🎣",
    descricao: "Pesca os animais da água.",
    conteudos: ["animais"], biomas: ["RIO", "OCEANO", "PRAIA"],
    requer: "vara_pesca",
    gera: { item: "peixe", min: 1, max: 2 }, chanceDestruir: 0.10,
    chanceDestruirPorBioma: { RIO: 0.15 } },

  { id: "cacar", nome: "Caçar", icone: "🏹",
    descricao: "Caça os animais deste bloco.",
    conteudos: ["animais"], biomas: ["DESERTO", "PLANICIE", "FLORESTA", "FLORESTA_UMIDA", "MONTANHA", "NEVE"],
    requer: "lanca",
    gera: { item: "carne", min: 1, max: 2 }, chanceDestruir: 0.35,
    extras: [{ item: "pele", min: 1, max: 2 }] },

  { id: "pegar cavalo", nome: "Pegar cavalo", icone: "🐴",
    descricao: "Pega um cavalo.",
    conteudos: ["cavalo"], biomas: ["DESERTO", "PLANICIE", "FLORESTA", "FLORESTA_UMIDA"],
    gera: { item: "cavalo", min: 1, max: 1 }, chanceDestruir: 1.00,
  },

  { id: "cacar baleia", nome: "Caçar baleia", icone: "🏹",
    descricao: "Caça as baleias deste bloco.",
    conteudos: ["baleia"], biomas: ["OCEANO"],
    requer: "arpao",
    gera: { item: "carne", min: 4, max: 8 }, chanceDestruir: 0.60,
    extras: [{ item: "pele", min: 1, max: 2 }] },

  { id: "cacar golfinho", nome: "Caçar golfinho", icone: "🏹",
    descricao: "Caça os golfinhos deste bloco.",
    conteudos: ["golfinho"], biomas: ["OCEANO"],
    requer: "arpao",
    gera: { item: "peixe", min: 15, max: 20 }, chanceDestruir: 0.75,
    extras: [{ item: "pele", min: 3, max: 5 }] },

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

/**
 * Pescar perto do oceano (não passa pelo servidor): vale quando há um bloco de OCEANO a
 * até `raio` blocos do jogador (rio não conta). Tentativas falham na maior parte das vezes.
 */
export const PESCA_OCEANO = {
  id: "pescar_oceano", nome: "Pescar no oceano", icone: "🎣",
  descricao: "Lança a vara em direção ao mar.",
  requer: "vara_pesca",
  raio: 1,
  gera: { item: "peixe", min: 1, max: 3 },
  chanceSucesso: 0.20,
  esperaSeg: 3
};

/* ====================== 6. CONSTRUÇÕES E NÍVEIS ====================== */

/**
 * Cada construção:
 *   nome, icone, descricao
 *   destruivel      false = não pode ser destruída (a casa)
 *   item            item fabricado na casa e colocado no mapa; volta ao inventário ao destruir
 *   blocos          conteúdos de bloco onde pode ser colocada (padrão: só "nada")
 *   biomasPermitidos  (opcional) se existir, SÓ pode nesses biomas
 *   biomasProibidos biomas onde NÃO pode (padrão: BIOMAS_SEM_CONSTRUCAO)
 *   vizinhoDeBioma  exige um bloco desse bioma colado (acima/abaixo/esquerda/direita)
 *   nivelEmPedra    nível inicial se colocada sobre um bloco de pedra
 *   nivelEmBioma    nível inicial por bioma, ex.: { PLANICIE: 2 }
 *   producao        o que é produzido sozinho a cada `intervaloSeg`: { item, min?, max? } (plantação)
 *                   ou { tabela: [{ item, peso, min?, max? }], chancePoeira? } (pedreira, fazenda)
 *   soColeta        true = o armazenamento só serve para COLETAR (o jogador não guarda itens nele)
 *   acampamento     { servicos: [{ custo }] } — opções de fabricar o item "serviço" (ver SAQUE, GUERREIROS e EXPLORADORES)
 *   aterro          { intervaloSeg, pontosPorUnidade, semPontos } — destrói o conteúdo e rende pontos
 *   semMelhoria     true = não tem opção de subir de nível (as `melhorias` abaixo continuam valendo)
 *   nomeNivel       nome do botão que sobe de nível (ex.: "Melhorar produção"); padrão "Melhorar"
 *   melhorias       melhorias INDEPENDENTES: ações liberadas assim que a construção é colocada, cada uma
 *                   comprada uma vez e que dá pontos. Cada uma: { id, nome, icone, custo, pontos, descricao,
 *                   requerConstrucao?, slots?, soColeta?, producao?, intervaloSeg?, transporte?, destino?,
 *                   potenciaX2?, reciclagem? } — os efeitos estão em regras.js, producao.js e transporte.js.
 *                   Ao destruir a construção (ou ela ser atacada) as melhorias se perdem.
 *   niveis          lista de níveis; niveis[0] é o básico:
 *       pontos      pontos que a construção vale NESSE nível (subir de nível soma a diferença)
 *       custo       materiais para SUBIR até esse nível
 *       slots       espaços de armazenamento (sem `slots` = não guarda itens)
 *       intervaloSeg   produção automática (pedreira, plantação)
 * Para criar outra construção: acrescente aqui, uma receita em RECEITAS_ITENS, o item em
 * ITENS e (se quiser) uma missão que a libere em ARVORE (habilidades.js).
 */
export const CONSTRUCOES = {
  casa: {
    nome: "Casa", icone: "🏠", destruivel: false,
    descricao: "Sua base: guarda itens, fabrica ferramentas e construções.",
    niveis: [
      { slots: 12, pontos: 0 },
      { slots: 20, pontos: 50,  custo: { madeira: 10, pedra: 5 } },
      { slots: 30, pontos: 120, custo: { madeira: 20, pedra: 15 } },
      { slots: 40, pontos: 250, custo: { madeira: 30, pedra: 30, pedra_rara: 1 } }
    ]
  },
  bau: {
    nome: "Armazém", icone: "📦", destruivel: true, item: "bau",
    compartilhado: true, // o conteúdo fica no servidor e qualquer jogador pode guardar e retirar itens
    descricao: "Armazenamento extra em qualquer bloco vazio.",
    nomeNivel: "Melhorar armazenamento",
    melhorias: [
      { id: "cofre", nome: "Cofre", icone: "🔐", custo: { cadeado: 1 }, pontos: 30, descricao: "Só você pode acessar este armazém." },
      { id: "extensao", nome: "Extensão inteligente", icone: "📡", custo: { wifi: 1 }, pontos: 40,
        descricao: "O conteúdo do armazém aparece sempre no seu inventário (dá para ligar e desligar)." },
      { id: "protecao", nome: "Proteção contra roubos", icone: "🛡️", custo: { engrenagem: 1, cadeado: 1 }, pontos: 50,
        descricao: "Acampamentos de outros jogadores não podem mais saquear nem destruir este armazém." }
    ],
    niveis: [
      { slots: 8,  pontos: 10 },
      { slots: 14, pontos: 20, custo: { madeira: 8, pedra: 4 } },
      { slots: 20, pontos: 40, custo: { madeira: 12, pedra: 10 } }
    ]
  },
  pedreira: {
    nome: "Pedreira", icone: "⛰️", destruivel: true, item: "pedreira",
    descricao: "Produz pedra sozinha. Em um bloco de pedra, já começa no nível 2.",
    blocos: ["nada", "pedra"], nivelEmPedra: 2,
    nomeNivel: "Melhorar produção",
    melhorias: [
      { id: "armazenamento", nome: "Melhorar armazenamento", icone: "📦", custo: { bau: 1, cobre: 2 }, pontos: 30, slots: 8,
        descricao: "Aumenta o armazenamento da pedreira para 8 espaços." },
      { id: "descarte", nome: "Descarte inteligente", icone: "🐎", custo: { montaria: 1, fruta: 2 }, pontos: 50,
        requerConstrucao: "aterro", transporte: { itens: ["poeira"] },
        descricao: "A cada 1 min uma montaria leva toda a poeira da pedreira até o seu aterro sanitário (precisa ter um aterro)." }
    ],
    // Cada ciclo: 10% de poeira; nos outros 90% sorteia um item pela tabela (pesos em %)
    producao: {
      chancePoeira: 0.10,
      tabela: [
        { item: "pedra", peso: 55 }, { item: "carvao", peso: 10 }, { item: "cobre", peso: 15 },
        { item: "ferro", peso: 15 }, { item: "pedra_rara", peso: 2.5 }, { item: "joia_rara", peso: 2.5 }
      ]
    },
    niveis: [
      { slots: 2, pontos: 40,  intervaloSeg: 10 },
      { slots: 2, pontos: 80,  intervaloSeg: 8,  custo: { madeira: 10, pedra: 10 } },
      { slots: 2, pontos: 140, intervaloSeg: 6,  custo: { madeira: 15, pedra: 20, pedra_rara: 1 } }
    ]
  },
  aterro: {
    nome: "Aterro sanitário", icone: "🗑️", destruivel: true, item: "aterro", semMelhoria: true,
    melhorias: [
      { id: "reciclagem", nome: "Reciclagem", icone: "♻️", custo: { ferro: 3, pedra: 10 }, pontos: 50,
        // pontos por unidade (no lugar de pontosPorUnidade) para os itens citados
        reciclagem: { pedra_rara: 10, joia_rara: 10, ferro: 5, cobre: 5, vidro: 3 },
        descricao: "Itens raros valem mais: pedra e joia rara 10 pontos, ferro e cobre 5, vidro 3." }
    ],
    descricao: "Destrói os itens guardados nele e dá pontos por isso.",
    // A cada `intervaloSeg` apaga tudo; cada unidade destruída vale `pontosPorUnidade` (menos as de `semPontos`)
    aterro: { intervaloSeg: 30, pontosPorUnidade: 2, semPontos: ["gelo", "areia"] },
    niveis: [{ slots: 8, pontos: 50 }]
  },
  plantacao: {
    nome: "Plantação", icone: "🌾", destruivel: true, item: "plantacao",
    descricao: "Produz frutas sozinha. Em planície, já começa no nível 2.",
    nivelEmBioma: { PLANICIE: 2 },
    nomeNivel: "Melhorar produção",
    melhorias: [
      { id: "rotacao", nome: "Rotação de plantação", icone: "🔄", custo: { cacto: 3, madeira: 6 }, pontos: 40,
        // passa a sortear madeira, cacto ou fruta (chances iguais)
        producao: { tabela: [
          { item: "madeira", peso: 1, min: 3, max: 6 },
          { item: "cacto",   peso: 1, min: 3, max: 6 },
          { item: "fruta",   peso: 1, min: 3, max: 6 }
        ] },
        descricao: "A plantação passa a gerar madeira, cacto ou fruta com chances iguais." }
    ],
    producao: { item: "fruta", min: 3, max: 6 },
    niveis: [
      { slots: 2, pontos: 30,  intervaloSeg: 60 },
      { slots: 2, pontos: 60,  intervaloSeg: 30, custo: { madeira: 10, fruta: 5 } },
      { slots: 2, pontos: 110, intervaloSeg: 20, custo: { madeira: 20, fruta: 10 } }
    ]
  },
  fazenda: {
<<<<<<< HEAD
    nome: "Fazenda", icone: "🐄", destruivel: true, item: "fazenda", soColeta: true,
    nomeNivel: "Melhorar produção",
    melhorias: [
      { id: "destino", nome: "Destino inteligente", icone: "🐎", custo: { montaria: 1, fruta: 2 }, pontos: 50, destino: true,
        transporte: { itens: null },
        descricao: "A cada 1 min uma montaria leva tudo o que a fazenda gerou para a sua casa ou para um armazém seu." }
    ],
    descricao: "Produz carne, frutas, madeira ou cavalos sozinha. Só em planície, floresta ou praia.",
    biomasPermitidos: ["PLANICIE", "FLORESTA", "FLORESTA_UMIDA", "PRAIA"],
    // Cada ciclo: carne, fruta, madeira ou cavalo com chance igual (24,75% cada); o 1% restante rende peixe
    producao: {
      tabela: [
        { item: "carne",   peso: 24.75, min: 1, max: 1 },
        { item: "fruta",   peso: 24.75, min: 1, max: 2 },
        { item: "madeira", peso: 24.75, min: 1, max: 2 },
        { item: "cavalo",  peso: 24.75, min: 1, max: 1 },
        { item: "peixe",   peso: 1,     min: 1, max: 2 }
      ]
    },
    niveis: [
      { slots: 4, pontos: 60,  intervaloSeg: 8 },
      { slots: 4, pontos: 100, intervaloSeg: 6, custo: { madeira: 10, carne: 6, fruta: 4 } },
      { slots: 4, pontos: 160, intervaloSeg: 4, custo: { madeira: 20, carne: 12, fruta: 8, pedra_rara: 1 } }
    ]
=======
    nome: "Fazenda", icone: "🐄", destruivel: true, item: "fazenda", semMelhoria: true, soColeta: true,
    descricao: "Produz carne, frutas ou madeira sozinha. Só em planície, floresta ou praia.",
    biomasPermitidos: ["PLANICIE", "FLORESTA", "PRAIA"],
    // Cada ciclo: carne, fruta ou madeira com chance igual (33% cada); o 1% restante rende peixe
    producao: {
      tabela: [
        { item: "carne",   peso: 33, min: 1, max: 1 },
        { item: "fruta",   peso: 33, min: 1, max: 2 },
        { item: "madeira", peso: 33, min: 1, max: 2 },
        { item: "peixe",   peso: 1,  min: 1, max: 2 }
      ]
    },
    niveis: [{ slots: 4, pontos: 6, intervaloSeg: 8 }]
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  },
  acampamento: {
    nome: "Acampamento", icone: "⛺", destruivel: true, item: "acampamento", semMelhoria: true, soColeta: true,
    descricao: "Cria serviços e envia saqueadores para roubar construções de outros jogadores.",
    // Duas formas de fabricar 1 item "serviço" (escolhidas nas ações do acampamento)
    acampamento: { servicos: [{ custo: { refeicao: 2 } }, { custo: { fruta: 20 } }] },
    // 10 espaços só de coleta: é onde chega o que os saqueadores e exploradores trazem
<<<<<<< HEAD
    niveis: [{ slots: 10, pontos: 40 }]
  },
  oficina: {
    nome: "Oficina", icone: "🔧", destruivel: true, item: "oficina",
    descricao: "Fabrica o mesmo que a casa nível 1; no nível 2 também faz montaria, engrenagem, cadeado e wi-fi.",
    niveis: [
      { pontos: 30 },
      { pontos: 60, custo: { carvao: 2, pedra: 5 } }
    ]
  },
  correio: {
    nome: "Correio", icone: "📮", destruivel: true, item: "correio", semMelhoria: true, soColeta: true, semSaque: true,
    descricao: "Entrega cartas escritas por você às casas de outros jogadores. Cartas devolvidas voltam para cá.",
    // 4 espaços só de coleta: é onde chegam as cartas devolvidas (casa do destinatário cheia)
    niveis: [{ slots: 4, pontos: 50 }]
  },
  mercado_desafios: {
    nome: "Mercado de desafios", icone: "🎯", destruivel: true, item: "mercado_desafios", semMelhoria: true,
    semSaque: true, semAtaque: true, // nenhum acampamento pode saquear nem atacar
    descricao: "Troca pilhas de itens por pontos (e alguns itens de volta). Os desafios são os mesmos para todos os jogadores.",
    niveis: [{ pontos: 0 }]
  },
  torre: {
    nome: "Torre", icone: "🗼", destruivel: true, item: "torre", semMelhoria: true,
    descricao: "Só o dono pode andar por ela. Liga-se a outras torres suas, em linha reta, com muros que ninguém atravessa.",
    biomasProibidos: ["OCEANO"],            // pode ficar em cima de um rio
    blocosPorBioma: { RIO: ["nada", "animais"] },
    niveis: [{ pontos: 20 }]
  },
  moinho: {
    nome: "Moinho", icone: "🌬️", destruivel: true, item: "moinho",
    descricao: "Rende pontos a mais por cada plantação ou fazenda por perto (de qualquer jogador). Em um rio já nasce no nível 2.",
    // Pontos: os do nível + `porConstrucao` por cada construção de `alvos` num raio de blocos (3x3 no nível 1, 5x5 no 2)
    moinho: { porConstrucao: 20, alvos: ["plantacao", "fazenda"], raios: [1, 2] },
    biomasProibidos: ["OCEANO"],            // pode ficar em cima de um rio
    blocosPorBioma: { RIO: ["nada", "animais"] },
    nivelEmBioma: { RIO: 2 },
    niveis: [
      { pontos: 30 },
      { pontos: 30, custo: { engrenagem: 1, pedra: 10 } }
    ]
=======
    niveis: [{ slots: 10, pontos: 4 }]
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  },
  bazar: {
    nome: "Bazar", icone: "🏪", destruivel: true, item: "bazar", semMelhoria: true,
    descricao: "Fabrica decorações e itens úteis, como a bússola.",
<<<<<<< HEAD
    niveis: [{ pontos: 40 }]
=======
    niveis: [{ pontos: 4 }]
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  },
  refinaria: {
    nome: "Refinaria", icone: "🏭", destruivel: true, item: "refinaria", refinaria: true,
    descricao: "Queima combustível para cozinhar itens.",
    melhorias: [
      { id: "potencia_premium", nome: "Potência premium", icone: "⚡", custo: { carvao: 2, engrenagem: 1 }, pontos: 40,
        potenciaX2: true, descricao: "Madeira e carvão passam a dar o dobro de potência." }
    ],
    niveis: [{ pontos: 60 }]
  },
  mercador: {
    nome: "Mercador", icone: "🧙", destruivel: false, somenteNatural: true,
    descricao: "Troca itens. Não pode ser construído nem destruído.",
    niveis: [{ pontos: 0 }]
  },
  arvore_natalina: {
    nome: "Árvore natalina", icone: "🎄", destruivel: false, somenteNatural: true,
    descricao: "Cada jogador pode pegar 1 presente aqui. Não pode ser construída nem derrubada.",
    niveis: [{ pontos: 0 }]
  },
  porto: {
    nome: "Porto", icone: "⚓", destruivel: true, item: "porto",
    descricao: "Ao lado do oceano. Quem passa por ele pode navegar pelo oceano.",
    biomasProibidos: ["OCEANO"], vizinhoDeBioma: "OCEANO",
    melhorias: [
      { id: "pescaria", nome: "Adicionar pescaria", icone: "🎣", custo: { madeira: 10, pedra: 10 }, pontos: 60,
        slots: 2, soColeta: true, producao: { item: "peixe", min: 1, max: 3 }, intervaloSeg: 15,
        descricao: "O porto gera 1 a 3 peixes a cada 15s, em 2 espaços só de coleta." }
    ],
    niveis: [{ pontos: 50 }]
  },
  monumento: {
    nome: "Monumento", icone: "🗿", destruivel: true, item: "monumento",
    descricao: "Só rende pontos. Melhore para render mais.",
    niveis: [
      { pontos: 100 },
      { pontos: 220, custo: { pedra: 30, pedra_rara: 1 } },
      { pontos: 400, custo: { pedra: 40, pedra_rara: 2 } }
    ]
  },
  templo: {
    nome: "Templo", icone: "🏛️", destruivel: true, item: "templo",
    descricao: "Só rende pontos. Melhore para render mais.",
    niveis: [
      { pontos: 100 },
      { pontos: 220, custo: { pedra: 30, joia_rara: 1 } },
      { pontos: 400, custo: { pedra: 40, joia_rara: 2 } }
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
  sapato:     { item: "sapato",     custo: { pele: 3 },               unico: true, descricao: "Deixa você mais veloz." },
  arpao:      { item: "arpao",      custo: { madeira: 1, ferro_cozido: 2 }, unico: true, descricao: "Caça baleias no oceano." },

  madeira:    { item: "madeira",    custo: { cacto: 3 },              descricao: "Troca 3 cactos por 1 madeira." },

  // Construções: depois de fabricadas, são colocadas em um bloco do mapa
  bau:        { item: "bau",        custo: { madeira: 6 },                          descricao: "Construção de armazenamento." },
  plantacao:  { item: "plantacao",  custo: { fruta: 10, madeira: 5 },              descricao: "Construção que produz frutas." },
  fazenda:    { item: "fazenda",    custo: { madeira: 4, carne: 4, fruta: 2 },       descricao: "Construção que produz comida e madeira." },
  acampamento: { item: "acampamento", custo: { madeira: 15, carvao: 3 },           descricao: "Construção que cria serviços e envia saqueadores." },
  aterro:     { item: "aterro",     custo: { ferro: 2, pedra: 4 },                descricao: "Construção que destrói itens por pontos." },
<<<<<<< HEAD
  oficina:    { item: "oficina",    custo: { ferro: 2, pedra: 5, picareta: 1 },   descricao: "Construção que repete a fabricação da casa nível 1 e, no nível 2, faz itens novos." },
  correio:    { item: "correio",    custo: { servico: 1, montaria: 1, madeira: 3 }, descricao: "Construção que entrega cartas às casas de outros jogadores." },
  torre:      { item: "torre",      custo: { pedra: 4 }, descricao: "Construção que liga muros a outras torres suas." },
  moinho:     { item: "moinho",     custo: { madeira: 10, ferro_cozido: 2, cobre_cozido: 2 }, descricao: "Construção que rende pontos por plantações e fazendas por perto." },
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  bazar:      { item: "bazar",      custo: { madeira: 4, cacto: 4, gelo: 4 },   descricao: "Construção que fabrica decorações e a bússola." },
  refinaria:  { item: "refinaria",  custo: { pedra: 4, carvao: 2 },               descricao: "Construção que cozinha itens." },
  pedreira:   { item: "pedreira",   custo: { madeira: 10, pedra: 10 },  nivelCasa: 2, descricao: "Construção que produz pedra." },
  porto:      { item: "porto",      custo: { madeira: 15, pedra: 5 },   nivelCasa: 2, descricao: "Construção que dá acesso ao oceano." },
  monumento:  { item: "monumento",  custo: { pedra: 20, madeira: 10 },  nivelCasa: 3, descricao: "Construção que rende pontos." },
  templo:     { item: "templo",     custo: { pedra: 20, areia: 10, fruta: 5 }, nivelCasa: 3, descricao: "Construção que rende pontos." }
};

/**
 * O que o bazar fabrica (o material sai só do inventário). Cada receita faz 1 unidade.
 *   tipo   "decoracao" (colocada nos blocos do mapa) ou "util"
 *   unico  só fabrica se o jogador ainda não tiver um no inventário
 */
export const RECEITAS_BAZAR = {
  girassol:  { item: "girassol",  tipo: "decoracao", custo: { fruta: 1 },                descricao: "Flor decorativa para qualquer bloco." },
  presente:  { item: "presente",  tipo: "decoracao", custo: { tinta: 1, madeira: 1 },    descricao: "Presente decorativo (não é o da árvore natalina)." },
  tulipa:    { item: "tulipa",    tipo: "decoracao", custo: { fruta: 1 },                descricao: "Flor decorativa para qualquer bloco." },
  rosa:      { item: "rosa",      tipo: "decoracao", custo: { fruta: 1 },                descricao: "Flor decorativa para qualquer bloco." },
  margarida: { item: "margarida", tipo: "decoracao", custo: { fruta: 1 },                descricao: "Flor decorativa para qualquer bloco." },
  bussola:   { item: "bussola",   tipo: "util",      custo: { ferro_cozido: 2 }, unico: true,
               descricao: "Com ela no inventário, o topo do mapa mostra a coordenada da sua casa." }
};

/**
 * O que a oficina fabrica a partir do nível 2 (material só do inventário). Cada receita faz 1 unidade.
 * No nível 1 a oficina oferece as mesmas receitas da casa nível 1 (RECEITAS_ITENS).
 */
export const RECEITAS_OFICINA = {
  montaria:   { item: "montaria",   tipo: "util", custo: { cavalo: 1, fruta: 4 },                   descricao: "Item para montar." },
  engrenagem: { item: "engrenagem", tipo: "util", custo: { ferro_cozido: 2 },                       descricao: "Peça mecânica." },
  cadeado:    { item: "cadeado",    tipo: "util", custo: { ferro_cozido: 2, pedra_rara: 1 },        descricao: "Tranca bem segura." },
  wifi:       { item: "wifi",       tipo: "util", custo: { pedra_rara: 1, cobre_cozido: 5 },        descricao: "Conexão sem fio." }
};

/**
 * Mercado de desafios: todo jogador começa com 1 (item no inventário, para colocar em qualquer bloco "nada").
 * Há `quantos` desafios por vez, IGUAIS para todos os jogadores da sala. Cada desafio pede de 1 a `maxItens`
 * itens diferentes, de 1 a `maxQtd` unidades de cada, e dá pontos + itens de volta. Quem conclui um desafio
 * ganha os pontos e ele é trocado por outro sorteado para todos.
 *   itens             itens que podem ser pedidos e o valor de cada um (os pontos = valor total × pontosPorValor)
 *   recompensa        itens de volta: de 1 a `maxItens` diferentes, de 1 a `maxQtd` de cada, sorteados entre `itens`
 */
export const MERCADO_DESAFIOS = {
  quantos: 3,
  maxItens: 5,
  maxQtd: 20,
  pontosPorValor: 1,
  itens: {
    madeira: 1, pedra: 1, peixe: 1, carne: 1, fruta: 1, cacto: 1, areia: 1, gelo: 1, pele: 1, vidro: 1,
    refeicao: 3, tinta: 3, carvao: 2, ferro: 4, cobre: 4, ferro_cozido: 6, cobre_cozido: 6,
    pedra_rara: 10, joia_rara: 12
  },
  recompensa: {
    maxItens: 3,
    maxQtd: 5,
    itens: ["madeira", "pedra", "peixe", "carne", "fruta", "cacto", "areia", "gelo", "pele", "vidro", "carvao", "ferro", "cobre"]
  }
};

/**
 * Muros entre torres: cada bloco entre duas torres do MESMO dono, em linha reta, vira um muro que ninguém
 * atravessa (nem o dono). Não dá para construir se houver oceano, construção (de qualquer um) ou outro muro
 * no caminho, ou algum jogador parado em um dos blocos.
 */
export const MUROS = { icone: "🧱", nome: "Muro", custoPorBloco: { pedra: 2 } };

/** Transporte automático das melhorias "Descarte inteligente" (pedreira) e "Destino inteligente" (fazenda). */
export const TRANSPORTE = { intervaloSeg: 60 };

/** Máximo de decorações em um mesmo bloco (o canto do bloco só comporta poucos emojis). */
export const MAX_DECORACOES_POR_BLOCO = 4;

/**
 * Saqueadores (ação do acampamento). Custam 1 serviço, andam até o alvo e voltam.
 *   chanceSucesso  sorteada pelo servidor na hora do roubo (se falhar, não roubam nada)
 *   maxUnidades    quantas unidades de itens aleatórios eles levam, no máximo
 *   segPorBloco    tempo para andar 1 bloco (vale para saqueadores, guerreiros e exploradores)
 */
export const SAQUE = {
  custo: { servico: 1 },
  chanceSucesso: 0.75,
  maxUnidades: 8,
  segPorBloco: 1
};

/**
 * Guerreiros (ação do acampamento): iguais aos saqueadores no trajeto, mas no lugar de roubar,
 * DESTROEM a construção escolhida se o ataque der certo (os itens dela se perdem e o dono perde
 * os pontos dela). Alvos: construções de outros jogadores, menos casas e menos as em bioma de oceano.
 */
export const GUERREIROS = {
  custo: { servico: 3, lanca: 1, picareta: 1 },
  chanceSucesso: 0.6
};

/**
 * Exploradores (ação do acampamento): visitam os blocos em volta do acampamento (áreas 3x3, depois
 * 4x4, 5x5 e 6x6), coletam e REMOVEM o que houver (pedra, árvore, animais) e voltam. Construções
 * (de qualquer jogador, inclusive monumentos e templos) não são afetadas. Ao juntar
 * `limiteUnidades` itens ou mais, param na hora e voltam.
 *   picaretadas  quantos golpes de picareta dão em cada pedra (mesmos ganhos e chances de quebrar pedra)
 *   arvore       sorteia UMA destas linhas por árvore (madeira ou fruta)
 *   cacto        em blocos de deserto a "árvore" é um cacto: todas estas linhas rendem juntas
 *   animais      todas estas linhas rendem juntas
 *   (pedra: sorteada como se o jogador a quebrasse com a picareta, `picaretadas` vezes)
 */
export const EXPLORADORES = {
  custo: { servico: 1, picareta: 1, machado: 1 },
  areas: [3, 4, 5, 6],
  limiteUnidades: 30,
  picaretadas: 2,
  arvore: [{ item: "madeira", min: 4, max: 8 }, { item: "fruta", min: 4, max: 10 }],
  animais: [{ item: "carne", min: 2, max: 4 }, { item: "pele", min: 2, max: 4 }],
  cacto: [{ item: "cacto", min: 2, max: 4 }]
};

/**
 * O que o bazar fabrica (o material sai só do inventário). Cada receita faz 1 unidade.
 *   tipo   "decoracao" (colocada nos blocos do mapa) ou "util"
 *   unico  só fabrica se o jogador ainda não tiver um no inventário
 */
export const RECEITAS_BAZAR = {
  girassol:  { item: "girassol",  tipo: "decoracao", custo: { fruta: 1 },                descricao: "Flor decorativa para qualquer bloco." },
  presente:  { item: "presente",  tipo: "decoracao", custo: { tinta: 1, madeira: 1 },    descricao: "Presente decorativo (não é o da árvore natalina)." },
  tulipa:    { item: "tulipa",    tipo: "decoracao", custo: { fruta: 1 },                descricao: "Flor decorativa para qualquer bloco." },
  rosa:      { item: "rosa",      tipo: "decoracao", custo: { fruta: 1 },                descricao: "Flor decorativa para qualquer bloco." },
  margarida: { item: "margarida", tipo: "decoracao", custo: { fruta: 1 },                descricao: "Flor decorativa para qualquer bloco." },
  bussola:   { item: "bussola",   tipo: "util",      custo: { ferro_cozido: 2 }, unico: true,
               descricao: "Com ela no inventário, o topo do mapa mostra a coordenada da sua casa." }
};

/** Máximo de decorações em um mesmo bloco (o canto do bloco só comporta poucos emojis). */
export const MAX_DECORACOES_POR_BLOCO = 4;

/**
 * Saqueadores (ação do acampamento). Custam 1 serviço, andam até o alvo e voltam.
 *   chanceSucesso  sorteada pelo servidor na hora do roubo (se falhar, não roubam nada)
 *   maxUnidades    quantas unidades de itens aleatórios eles levam, no máximo
 *   segPorBloco    tempo para andar 1 bloco (vale para saqueadores, guerreiros e exploradores)
 */
export const SAQUE = {
  custo: { servico: 1 },
  chanceSucesso: 0.75,
  maxUnidades: 8,
  segPorBloco: 1
};

/**
 * Guerreiros (ação do acampamento): iguais aos saqueadores no trajeto, mas no lugar de roubar,
 * DESTROEM a construção escolhida se o ataque der certo (os itens dela se perdem e o dono perde
 * os pontos dela). Alvos: construções de outros jogadores, menos casas e menos as em bioma de oceano.
 */
export const GUERREIROS = {
  custo: { servico: 3, lanca: 1, picareta: 1 },
  chanceSucesso: 0.6
};

/**
 * Exploradores (ação do acampamento): visitam os blocos em volta do acampamento (áreas 3x3, depois
 * 4x4, 5x5 e 6x6), coletam e REMOVEM o que houver (pedra, árvore, animais) e voltam. Construções
 * (de qualquer jogador, inclusive monumentos e templos) não são afetadas. Ao juntar
 * `limiteUnidades` itens ou mais, param na hora e voltam.
 *   picaretadas  quantos golpes de picareta dão em cada pedra (mesmos ganhos e chances de quebrar pedra)
 *   arvore       sorteia UMA destas linhas por árvore (madeira ou fruta)
 *   animais      todas estas linhas rendem juntas
 */
export const EXPLORADORES = {
  custo: { servico: 1, picareta: 1, machado: 1 },
  areas: [3, 4, 5, 6],
  limiteUnidades: 30,
  picaretadas: 2,
  arvore: [{ item: "madeira", min: 4, max: 8 }, { item: "fruta", min: 4, max: 10 }],
  animais: [{ item: "carne", min: 2, max: 4 }, { item: "pele", min: 2, max: 4 }]
};

/**
 * Regras da refinaria (só no cliente do dono; ver refinaria.js).
 *   combustivel   itens aceitos no espaço de queima e quantos pontos de potência cada um dá
 *   custoPotencia pontos gastos para cozinhar 1 unidade
 *   cozimentos    item cozido → item resultante
 */
export const REFINARIA = {
  combustivel: { madeira: 1, carvao: 4 },
  custoPotencia: 2,
  cozimentos: {
    ferro: "ferro_cozido",
    cobre: "cobre_cozido",
    carne: "refeicao",
    pedra_rara: "joia_rara",
    fruta: "tinta",
    areia: "vidro"
  }
};

/* ============================ 9. MERCADOR ============================ */

/**
 * Valor de cada item que o mercador negocia (os demais itens não podem ser trocados).
 * Uma troca é justa quando valor × quantidade é igual nos dois lados.
 */
export const VALOR_TROCA = {
  peixe: 1, madeira: 1, fruta: 1, pedra: 1, pele: 1, carne: 1, vidro: 1,
  carvao: 2,
  ferro: 4, cobre: 4,
  pedra_rara: 10, joia_rara: 12,
  picareta: 5, machado: 4, vara_pesca: 3, lanca: 5, sapato: 3
};
/** Estes itens aparecem sempre em quantidade 1 nas trocas. */
export const ITENS_TROCA_UNITARIOS = ["picareta", "machado", "vara_pesca", "lanca", "sapato", "joia_rara"];
export const TROCAS_POR_MERCADOR = 3;
export const USOS_POR_TROCA = 5; // vezes que cada troca pode ser feita (somando todos os jogadores)

/* ====================== 8. VELOCIDADE E ESTRUTURAS NATURAIS ====================== */

/** Espera entre passos (ms). O servidor aplica; o jogador não é avisado disso. */
export const ESPERA_PASSO_MS = 250;
export const ESPERA_PASSO_SAPATO_MS = 100;   // com sapato no inventário
export const ESPERA_PASSO_OCEANO_MS = 350;  // dentro do oceano (vale mesmo com sapato)

/**
 * Monumentos e templos "naturais": nascem sem dono ao criar o mundo, em blocos vazios de
 * terra, com poucos espaços de itens que qualquer jogador pode pegar.
 */
export const CHANCE_ESTRUTURA_NATURAL = 0.012; // por bloco elegível
export const SLOTS_ESTRUTURA_NATURAL = 4;

/**
 * Árvore natalina: um bloco especial que, se nascer na NEVE, vira esta árvore (no lugar de
 * monumento, templo ou mercador). Cada jogador pega UM presente: um item qualquer, de `min` a `max` unidades.
 */
export const PRESENTE_NATALINO = { min: 1, max: 5 };
/** Tesouros possíveis: cada espaço sorteia uma destas linhas e uma quantidade entre min e max (0 = vazio). */
export const TESOURO_NATURAL = [
  { item: "pedra",      min: 0, max: 8 },
  { item: "pedra_rara", min: 0, max: 1 },
  { item: "joia_rara",  min: 0, max: 1 },
  { item: "cobre",      min: 0, max: 4 },
  { item: "madeira",    min: 0, max: 10 },
  { item: "fruta",      min: 0, max: 6 },
  { item: "pele",       min: 0, max: 3 },
  { item: "carvao",     min: 0, max: 4 },
  { item: "ferro",      min: 0, max: 2 }
];
