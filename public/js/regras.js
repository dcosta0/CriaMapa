/**
 * regras.js — Regras do jogo compartilhadas entre o servidor (que decide) e o cliente
 * (que só explica o motivo ao jogador). Funções puras: sem `document`, sem rede.
 *
 * Organização:
 *   1. Coleta       3. Pontos
 *   2. Construção   4. Mercador (trocas)
 *   (mais: movimento no oceano e raridades, no fim)
 */

import {
  CONSTRUCOES, BIOMAS, CONTEUDOS, BIOMAS_SEM_CONSTRUCAO, CHANCE_JOIA_ENTRE_RAROS,
  VALOR_TROCA, ITENS_TROCA_UNITARIOS, TROCAS_POR_MERCADOR, USOS_POR_TROCA, MAX_POR_SLOT,
  ACOES_COLETA, EXPLORADORES, ITENS, PRESENTE_NATALINO, MUROS
} from "./config.js";
import { sortearInteiro } from "./util.js";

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

/** Há um bloco de OCEANO a até `raio` blocos (inclusive na diagonal e no próprio bloco)? Rio não conta. */
export function temOceanoPerto(matriz, x, y, raio) {
  for (let dy = -raio; dy <= raio; dy++) {
    for (let dx = -raio; dx <= raio; dx++) {
      if (matriz[y + dy]?.[x + dx]?.bioma === "OCEANO") return true;
    }
  }
  return false;
}

/**
 * Motivo pelo qual NÃO dá para colocar `tipo` no bloco (x, y) por causa do TERRENO
 * (ou null se dá). `existeConstrucao`: já há uma construção nesse bloco.
 */
export function motivoNaoPodeColocar(tipo, matriz, x, y, existeConstrucao) {
  const def = CONSTRUCOES[tipo];
  const celula = matriz[y][x];

  if (existeConstrucao) return "Já existe uma construção neste bloco.";

  const permitidos = def.blocosPorBioma?.[celula.bioma] ?? def.blocos ?? ["nada"];
  if (!permitidos.includes(celula.conteudo)) {
    const nomes = permitidos.map((c) => `'${CONTEUDOS[c].nome.toLowerCase()}'`).join(" ou ");
    return `Só é possível colocar ${def.nome} em blocos com ${nomes}.`;
  }

  if (def.biomasPermitidos && !def.biomasPermitidos.includes(celula.bioma)) {
    const nomes = def.biomasPermitidos.map((b) => BIOMAS[b].nome.toLowerCase()).join(", ");
    return `${def.nome} só pode ser colocada em: ${nomes}.`;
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

/** Nível em que a construção nasce (pedreira sobre pedra e plantação em planície começam no nível 2). */
export function nivelInicial(tipo, celula) {
  const def = CONSTRUCOES[tipo];
  if (def.nivelEmPedra && celula.conteudo === "pedra") return def.nivelEmPedra;
  return def.nivelEmBioma?.[celula.bioma] ?? 1;
}

/* ================================== 3. PONTOS ================================== */

/** Pontos que uma construção vale agora: o do nível + o de cada melhoria independente comprada. */
export function pontosDaConstrucao(construcao, todas = []) {
  const def = CONSTRUCOES[construcao.tipo];
  const doNivel = def.niveis[construcao.nivel - 1]?.pontos ?? 0;
  const dasMelhorias = melhoriasAplicadas(construcao).reduce((soma, m) => soma + (m.pontos ?? 0), 0);
  return doNivel + dasMelhorias + pontosPorPerto(construcao, todas);
}

/** Quantas construções que o moinho valoriza (plantação, fazenda) há por perto, de qualquer jogador. */
export function contarPertoDoMoinho(moinho, todas) {
  const regra = CONSTRUCOES[moinho.tipo].moinho;
  if (!regra) return 0;
  const raio = regra.raios[Math.min(moinho.nivel, regra.raios.length) - 1];
  return todas.filter((c) =>
    regra.alvos.includes(c.tipo) && c.id !== moinho.id &&
    Math.abs(c.x - moinho.x) <= raio && Math.abs(c.y - moinho.y) <= raio
  ).length;
}

/** Pontos extras que dependem das construções vizinhas (só o moinho tem). */
function pontosPorPerto(construcao, todas) {
  const regra = CONSTRUCOES[construcao.tipo].moinho;
  return regra ? contarPertoDoMoinho(construcao, todas) * regra.porConstrucao : 0;
}

/* ======================= MELHORIAS INDEPENDENTES ======================= */

/** A construção já tem a melhoria `id`? */
export function temMelhoria(construcao, id) {
  return !!construcao?.melhorias?.includes(id);
}

/** Definições (de CONSTRUCOES.<tipo>.melhorias) das melhorias que a construção já comprou. */
export function melhoriasAplicadas(construcao) {
  const lista = CONSTRUCOES[construcao.tipo]?.melhorias ?? [];
  return lista.filter((m) => temMelhoria(construcao, m.id));
}

/** Quantos espaços de armazenamento a construção tem (nível + melhorias que ampliam ou criam espaços). */
export function slotsDaConstrucao(construcao) {
  const base = CONSTRUCOES[construcao.tipo].niveis[construcao.nivel - 1]?.slots ?? 0;
  return melhoriasAplicadas(construcao).reduce((maior, m) => Math.max(maior, m.slots ?? 0), base);
}

/** O armazenamento só serve para coletar (o jogador não guarda itens nele)? */
export function ehSoColeta(construcao) {
  return !!CONSTRUCOES[construcao.tipo].soColeta || melhoriasAplicadas(construcao).some((m) => m.soColeta);
}

/**
 * O que a construção produz sozinha agora: { producao, intervaloSeg } ou null.
 * Uma melhoria com `producao` pode trocar o que é produzido (rotação da plantação) ou criar a
 * produção (pescaria do porto, que traz o próprio `intervaloSeg`).
 */
export function producaoAtiva(construcao) {
  const def = CONSTRUCOES[construcao.tipo];
  const nivel = def.niveis[construcao.nivel - 1];
  const daMelhoria = melhoriasAplicadas(construcao).find((m) => m.producao);
  const producao = daMelhoria?.producao ?? def.producao;
  if (!producao) return null;
  return { producao, intervaloSeg: daMelhoria?.intervaloSeg ?? nivel?.intervaloSeg };
}

/** Pontos de uma unidade destruída no aterro (a reciclagem valoriza alguns itens). */
export function pontosPorUnidadeNoAterro(construcao, item) {
  const cfg = CONSTRUCOES.aterro.aterro;
  if (cfg.semPontos.includes(item)) return 0;
  const reciclagem = melhoriasAplicadas(construcao).find((m) => m.reciclagem)?.reciclagem;
  return reciclagem?.[item] ?? cfg.pontosPorUnidade;
}

/** Maior valor possível de uma unidade no aterro (usado pelo servidor para conferir os pontos). */
export const maiorPontoPorUnidadeNoAterro = () => Math.max(
  CONSTRUCOES.aterro.aterro.pontosPorUnidade,
  ...CONSTRUCOES.aterro.melhorias.flatMap((m) => Object.values(m.reciclagem ?? {}))
);

/** Soma dos pontos de uma lista de construções. */
export function somarPontos(construcoes, todas = construcoes) {
  return construcoes.reduce((total, construcao) => total + pontosDaConstrucao(construcao, todas), 0);
}

/* ============================ 4. MOVIMENTO E RARIDADES ============================ */

/**
 * O jogador só entra no oceano partindo de um porto — e, dentro do oceano, anda
 * livremente. Sair do oceano para a terra é sempre permitido.
 * Devolve o motivo do bloqueio, ou null se o movimento é permitido.
 */
export function motivoBloqueioDeMovimento(origem, destino, origemTemPorto, { muro = false, torreAlheia = false } = {}) {
  if (muro) return "🧱 Um muro bloqueia o caminho.";
  if (torreAlheia) return "🗼 Só o dono da torre pode andar por ela.";
  if (destino.bioma !== "OCEANO") return null;
  if (origem.bioma === "OCEANO" || origemTemPorto) return null;
  return "🌊 Você só entra no oceano passando por um porto.";
}

/* ================================== MUROS ================================== */

/**
 * Opções de muro a partir de uma torre: uma por outra torre do mesmo dono em linha reta (mesmo X ou mesmo Y)
 * com pelo menos 1 bloco entre elas e o caminho livre. Devolve [{ alvo, qtd, custo, celulas }] da mais
 * perto para a mais longe (um muro por bloco do meio; cada um custa MUROS.custoPorBloco).
 *   torres      todas as torres da sala (qualquer dono)
 *   aoLer       { celula(x, y), temConstrucao(x, y), temMuro(x, y) }
 */
export function opcoesDeMuro(torre, torres, { celula, temConstrucao, temMuro }) {
  const opcoes = [];
  for (const alvo of torres) {
    if (alvo.id === torre.id || alvo.tipo !== "torre" || alvo.donoId !== torre.donoId) continue;
    const mesmaLinha = alvo.y === torre.y;
    const mesmaColuna = alvo.x === torre.x;
    if (mesmaLinha === mesmaColuna) continue; // nem a mesma linha nem a mesma coluna (ou o mesmo bloco)

    const distancia = Math.abs(alvo.x - torre.x) + Math.abs(alvo.y - torre.y);
    if (distancia < 2) continue; // torres coladas: não há bloco no meio

    const passoX = Math.sign(alvo.x - torre.x);
    const passoY = Math.sign(alvo.y - torre.y);
    const celulas = [];
    let livre = true;
    for (let i = 1; i < distancia && livre; i++) {
      const x = torre.x + passoX * i;
      const y = torre.y + passoY * i;
      const c = celula(x, y);
      livre = !!c && c.bioma !== "OCEANO" && !temConstrucao(x, y) && !temMuro(x, y);
      celulas.push({ x, y });
    }
    if (!livre) continue;

    const custo = Object.fromEntries(Object.entries(MUROS.custoPorBloco).map(([item, qtd]) => [item, qtd * celulas.length]));
    opcoes.push({ alvo, qtd: celulas.length, custo, celulas, distancia });
  }
  return opcoes.sort((a, b) => a.distancia - b.distancia);
}

/** Chance de o objeto do bloco sumir depois da ação, considerando o bioma (ex.: animais do rio). */
export function chanceDeDestruir(acao, bioma) {
  return acao.chanceDestruirPorBioma?.[bioma] ?? acao.chanceDestruir ?? 0;
}

/* ================================ 4. MERCADOR ================================ */

/** Quantidades possíveis de um item em uma troca (ferramentas e joia rara: só 1; o resto: 1 a MAX_POR_SLOT). */
function quantidadesPossiveis(item) {
  if (ITENS_TROCA_UNITARIOS.includes(item)) return [1];
  return Array.from({ length: MAX_POR_SLOT }, (_, i) => i + 1);
}

/**
 * Sorteia UMA troca justa: { da: {item, qtd}, recebe: {item, qtd} }, com
 * valor(da) × qtd = valor(recebe) × qtd. `aleatorio` devolve números de 0 a 1.
 * `jaUsadas`: pares já sorteados ("a|b" sem ordem) para não repetir troca.
 */
export function sortearTroca(aleatorio, jaUsadas = new Set()) {
  const itens = Object.keys(VALOR_TROCA);
  for (let tentativa = 0; tentativa < 500; tentativa++) {
    const a = itens[Math.floor(aleatorio() * itens.length)];
    const b = itens[Math.floor(aleatorio() * itens.length)];
    if (a === b || jaUsadas.has([a, b].sort().join("|"))) continue;

    const pares = [];
    for (const qa of quantidadesPossiveis(a)) {
      for (const qb of quantidadesPossiveis(b)) {
        if (VALOR_TROCA[a] * qa === VALOR_TROCA[b] * qb) pares.push([qa, qb]);
      }
    }
    if (!pares.length) continue;

    const [qa, qb] = pares[Math.floor(aleatorio() * pares.length)];
    jaUsadas.add([a, b].sort().join("|"));
    return { da: { item: a, qtd: qa }, recebe: { item: b, qtd: qb } };
  }
  return null;
}

/** As trocas de um mercador: TROCAS_POR_MERCADOR trocas diferentes, cada uma com USOS_POR_TROCA usos. */
export function sortearTrocasDoMercador(aleatorio) {
  const usadas = new Set();
  const trocas = [];
  while (trocas.length < TROCAS_POR_MERCADOR) {
    const troca = sortearTroca(aleatorio, usadas);
    if (!troca) break;
    trocas.push({ ...troca, restantes: USOS_POR_TROCA });
  }
  return trocas;
}

/** Sorteia um item raro: joia rara ou pedra rara. */
export function sortearRaro() {
  return Math.random() < CHANCE_JOIA_ENTRE_RAROS ? "joia_rara" : "pedra_rara";
}

/* ============================== SAQUEADORES ============================== */

/** A construção guarda itens que podem ser saqueados? (não vale casa, refinaria nem blocos naturais) */
export function podeSerSaqueada(construcao) {
  if (!construcao || construcao.natural || construcao.tipo === "casa") return false;
  const def = CONSTRUCOES[construcao.tipo];
<<<<<<< HEAD
  return !!def && !def.refinaria && !def.semSaque && slotsDaConstrucao(construcao) > 0;
}

/** A construção tem "Proteção contra roubos"? (vale só para missões que PARTEM depois da melhoria) */
export function estaProtegida(construcao) {
  return temMelhoria(construcao, "protecao");
=======
  return !!def && !def.refinaria && !!def.niveis?.[0]?.slots;
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
}

/**
 * Sorteia até `max` UNIDADES aleatórias entre os itens guardados em `slots` ([{ item, qtd }]).
 * Não altera nada: devolve só o que foi sorteado, como { item: qtd }. Cada unidade tem a
 * mesma chance, então itens mais abundantes saem mais.
 */
export function sortearUnidadesDoSaque(slots, max) {
  const restante = slots.map((s) => ({ item: s.item, qtd: s.qtd }));
  const levado = {};

  for (let i = 0; i < max; i++) {
    const total = restante.reduce((soma, s) => soma + s.qtd, 0);
    if (total === 0) break;

    let ponto = Math.floor(Math.random() * total);
    for (const slot of restante) {
      if (ponto < slot.qtd) {
        slot.qtd--;
        levado[slot.item] = (levado[slot.item] || 0) + 1;
        break;
      }
      ponto -= slot.qtd;
    }
  }
  return levado;
}

/* ============================== GUERREIROS ============================== */

/** Guerreiros podem destruir? Construção de outro jogador, que não seja casa nem natural, fora de bioma de oceano. */
export function podeSerAtacada(construcao, bioma) {
  if (!construcao || construcao.natural || construcao.tipo === "casa") return false;
<<<<<<< HEAD
  const def = CONSTRUCOES[construcao.tipo];
  return !!def && !def.semAtaque && bioma !== "OCEANO";
=======
  return !!CONSTRUCOES[construcao.tipo] && bioma !== "OCEANO";
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
}

/* ============================== EXPLORADORES ============================== */

<<<<<<< HEAD
/**
 * Os exploradores conseguem coletar este conteúdo neste bioma? (pedra em qualquer um; árvore e animais
 * onde existem as ações de cortar e caçar; no deserto a "árvore" é um cacto, que eles também coletam)
 */
export function explorarPossivel(conteudo, bioma) {
  if (conteudo === "pedra") return true;
  if (conteudo === "arvore" && bioma === "DESERTO") return true;
  const id = (conteudo === "arvore" || conteudo === "arvore_umida") ? "cortar_arvore" : conteudo === "animais" ? "cacar" : null;
=======
/** Os exploradores conseguem coletar este conteúdo neste bioma? (pedra em qualquer um; árvore e animais onde existem as ações de cortar e caçar) */
export function explorarPossivel(conteudo, bioma) {
  if (conteudo === "pedra") return true;
  const id = conteudo === "arvore" ? "cortar_arvore" : conteudo === "animais" ? "cacar" : null;
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  return !!id && ACOES_COLETA.find((a) => a.id === id).biomas.includes(bioma);
}

/** Itens que UM golpe/uso de uma ação de coleta renderia, como { item: qtd } (inclui extras, raros e bônus). */
export function sortearGanhosDaAcao(acao) {
  const ganhos = {};
  const somar = (item, qtd) => { ganhos[item] = (ganhos[item] || 0) + qtd; };

  somar(acao.gera.item, sortearInteiro(acao.gera.min, acao.gera.max));
  for (const extra of acao.extras ?? []) somar(extra.item, sortearInteiro(extra.min, extra.max));
  if (acao.raro && Math.random() < acao.raro) somar(sortearRaro(), 1);
  for (const bonus of acao.bonus ?? []) {
    if (Math.random() < bonus.chance) somar(bonus.item, sortearInteiro(bonus.min, bonus.max));
  }
  return ganhos;
}

/** O que os exploradores levam de um bloco com este conteúdo ({} se não dá para coletar). */
export function sortearGanhosDoExplorador(conteudo, bioma) {
  if (!explorarPossivel(conteudo, bioma)) return {};

  const ganhos = {};
  const somar = (item, qtd) => { ganhos[item] = (ganhos[item] || 0) + qtd; };

  if (conteudo === "pedra") {
<<<<<<< HEAD
    // Cada golpe sorteia como se o jogador quebrasse a pedra (mesmas chances de cobre, carvão, ferro e raros)
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
    const picareta = ACOES_COLETA.find((a) => a.id === "minerar_pedra");
    for (let i = 0; i < EXPLORADORES.picaretadas; i++) {
      for (const [item, qtd] of Object.entries(sortearGanhosDaAcao(picareta))) somar(item, qtd);
    }
<<<<<<< HEAD
  } else if (conteudo === "arvore" && bioma === "DESERTO") {
    for (const linha of EXPLORADORES.cacto) somar(linha.item, sortearInteiro(linha.min, linha.max));
  } else if (conteudo === "arvore" || conteudo === "arvore_umida") {
=======
  } else if (conteudo === "arvore") {
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
    const linha = EXPLORADORES.arvore[Math.floor(Math.random() * EXPLORADORES.arvore.length)];
    somar(linha.item, sortearInteiro(linha.min, linha.max));
  } else {
    for (const linha of EXPLORADORES.animais) somar(linha.item, sortearInteiro(linha.min, linha.max));
  }
  return ganhos;
}

/**
 * Etapas da exploração ao redor do acampamento: uma lista de blocos NOVOS por área
 * (3x3, 4x4, 5x5, 6x6), sem o próprio acampamento e só dentro do mapa. Nas áreas de tamanho
 * par o bloco extra fica para a direita e para baixo (4x4 = de -1 a +2).
 */
export function etapasDeExploracao(acampamento, tamanhoMapa) {
  const visto = new Set([`${acampamento.x},${acampamento.y}`]);
  return EXPLORADORES.areas.map((lado) => {
    const de = -Math.floor((lado - 1) / 2);
    const ate = de + lado - 1;
    const novos = [];
    for (let dy = de; dy <= ate; dy++) {
      for (let dx = de; dx <= ate; dx++) {
        const x = acampamento.x + dx;
        const y = acampamento.y + dy;
        if (x < 0 || y < 0 || x >= tamanhoMapa || y >= tamanhoMapa || visto.has(`${x},${y}`)) continue;
        visto.add(`${x},${y}`);
        novos.push({ x, y });
      }
    }
    return novos;
  });
}

/* ============================ ÁRVORE NATALINA ============================ */

/** Sorteia o presente da árvore natalina: um item qualquer do jogo e uma quantidade de min a max. */
export function sortearPresente() {
  const itens = Object.keys(ITENS);
  return {
    item: itens[Math.floor(Math.random() * itens.length)],
    qtd: sortearInteiro(PRESENTE_NATALINO.min, PRESENTE_NATALINO.max)
  };
}
