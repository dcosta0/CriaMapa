/**
 * mundo.js — Geração determinística do mundo (biomas e rios) a partir de uma seed.
 *
 * Todos os jogadores da sala recebem a mesma seed e o mesmo tamanho, então cada
 * navegador gera exatamente o mesmo mapa sem precisar trafegar a matriz pela rede.
 *
 * Organização do arquivo:
 *   1. Ruído (smoothstep, hash2D, ruidoSuave2D, fbm2D)
 *   2. Biomas (definirBioma)
 *   3. Rios (gerarRios)
 *   4. Conteúdo do bloco (sortearConteudo)
 *   5. Orquestração (gerarMundo)
 *   6. Eventos naturais (aplicarUmidade)
 */

import { BIOMAS, LIMIARES, CHANCE_CONTEUDO } from "./config.js";

/* =============================== 1. RUÍDO =============================== */

/**
 * Curva 3t² − 2t³. Recebe t entre 0 e 1 (posição dentro de uma célula do ruído)
 * e suaviza a transição perto de 0 e 1, evitando quinas e "degraus" visíveis.
 */
function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

/**
 * Hash determinístico: (x, y, seed) → número entre 0 e 1.
 * Mesmos valores de entrada dão sempre a mesma saída; mudar a seed muda o padrão todo.
 * Usa aritmética de 32 bits (Math.imul, >>>, ^) para misturar bem os números.
 */
function hash2D(x, y, seed = 12345) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/**
 * Ruído suave 2D (value noise): valor contínuo para (x, y) em uma grade de tamanho `scale`.
 * Sorteia o valor dos 4 cantos da célula com hash2D e interpola (horizontal, depois vertical).
 */
function ruidoSuave2D(x, y, scale, seed) {
  const gx = x / scale;
  const gy = y / scale;

  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = x0 + 1;
  const y1 = y0 + 1;

  const tx = smoothstep(gx - x0);
  const ty = smoothstep(gy - y0);

  const n00 = hash2D(x0, y0, seed);
  const n10 = hash2D(x1, y0, seed);
  const n01 = hash2D(x0, y1, seed);
  const n11 = hash2D(x1, y1, seed);

  const nx0 = n00 + (n10 - n00) * tx;
  const nx1 = n01 + (n11 - n01) * tx;

  return nx0 + (nx1 - nx0) * ty;
}

/**
 * fBm: soma várias "oitavas" de ruído, cada uma com escala e peso menores.
 * Escalas grandes dão o relevo geral; as pequenas, variações locais — o resultado
 * parece mais natural que uma camada só. Normalizado para ficar entre 0 e 1.
 */
function fbm2D(x, y, seed, baseScale = 6, octaves = 3) {
  let soma = 0;
  let pesoTotal = 0;
  let amplitude = 1;
  let escala = baseScale;

  for (let i = 0; i < octaves; i++) {
    soma += ruidoSuave2D(x, y, Math.max(1, escala), seed + i * 997) * amplitude;
    pesoTotal += amplitude;
    amplitude *= 0.5;
    escala *= 0.5;
  }

  return soma / pesoTotal;
}

/* =============================== 2. BIOMAS =============================== */

/**
 * Converte elevação e umidade (0 a 1) na chave de um bioma (ver BIOMAS em config.js).
 * Primeiro os extremos de elevação (oceano, praia, neve, montanha);
 * na faixa intermediária de terra, a umidade decide entre deserto, planície e floresta.
 */
function definirBioma(elevacao, umidade) {
  if (elevacao < LIMIARES.oceano) return "OCEANO";
  if (elevacao < LIMIARES.praia) return "PRAIA";
  if (elevacao > LIMIARES.neve) return "NEVE";
  if (elevacao > LIMIARES.montanha) return "MONTANHA";

  if (umidade < LIMIARES.deserto) return "DESERTO";
  if (umidade < LIMIARES.planicie) return "PLANICIE";
  if (umidade >= LIMIARES.florestaUmida) return "FLORESTA_UMIDA";
  return "FLORESTA";
}

/* ================================ 3. RIOS ================================ */

/**
 * Cria os rios e devolve um Set de coordenadas "x,y".
 *
 * Cada rio nasce num ponto alto e desce sempre para o vizinho (entre 8) de menor
 * altitude. O caminho para se chegar ao oceano ou a outro rio (sucesso), cair em
 * loop ou num vale sem saída (falha). Só vale se tiver pelo menos 4 blocos.
 */
function gerarRios(alturas, tamanho, quantidadeRios = 3) {
  const rios = new Set();
  const candidatos = [];

  // Pontos altos (fora das bordas extremas) podem ser nascentes
  for (let y = 1; y < tamanho - 1; y++) {
    for (let x = 1; x < tamanho - 1; x++) {
      if (alturas[y][x] > LIMIARES.nascenteRio) {
        candidatos.push({ x, y, h: alturas[y][x] });
      }
    }
  }

  // Dos mais altos para os mais baixos; separa alguns extras caso algum rio falhe
  candidatos.sort((a, b) => b.h - a.h);
  const pontosIniciais = candidatos.slice(0, Math.min(quantidadeRios * 4, candidatos.length));

  const direcoes = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1]
  ];

  let riosCriados = 0;

  for (const inicio of pontosIniciais) {
    if (riosCriados >= quantidadeRios) break;

    let cx = inicio.x;
    let cy = inicio.y;
    const visitados = new Set();
    const caminho = [];
    let chegouNaAgua = false;

    for (let passo = 0; passo < tamanho * 3; passo++) {
      const chave = `${cx},${cy}`;
      if (visitados.has(chave)) break; // entrou em loop
      visitados.add(chave);
      caminho.push([cx, cy]);

      // Chegou ao oceano ou a outro rio já formado: o rio termina aqui
      if (alturas[cy][cx] < LIMIARES.oceano || rios.has(chave)) {
        chegouNaAgua = true;
        break;
      }

      // Procura o vizinho de menor altitude
      let melhorX = cx;
      let melhorY = cy;
      let menorAltura = alturas[cy][cx];

      for (const [dx, dy] of direcoes) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx >= 0 && nx < tamanho && ny >= 0 && ny < tamanho && alturas[ny][nx] < menorAltura) {
          menorAltura = alturas[ny][nx];
          melhorX = nx;
          melhorY = ny;
        }
      }

      // Vale fechado (mínimo local) sem chegar ao mar
      if (melhorX === cx && melhorY === cy) break;

      cx = melhorX;
      cy = melhorY;
    }

    if (chegouNaAgua && caminho.length >= 4) {
      for (const [rx, ry] of caminho) {
        // Só marca como rio o que está em terra (o oceano continua oceano)
        if (alturas[ry][rx] >= LIMIARES.oceano) rios.add(`${rx},${ry}`);
      }
      riosCriados++;
    }
  }

  return rios;
}

/* ========================= 4. CONTEÚDO DO BLOCO ========================= */

/**
 * Sorteia o que há "neste bloco" (nada, árvore, animais ou pedra) de forma
 * determinística: mesma seed e mesma posição dão sempre o mesmo resultado.
 * As chances de cada conteúdo por bioma ficam em CHANCE_CONTEUDO (config.js).
 */
function sortearConteudo(bioma, x, y, seed) {
  const sorteio = hash2D(x, y, seed + 777001);
  let acumulado = 0;

  for (const [conteudo, chance] of Object.entries(CHANCE_CONTEUDO[bioma])) {
    acumulado += chance;
    if (sorteio < acumulado) return conteudo;
  }
  return "nada";
}

/* ============================ 5. ORQUESTRAÇÃO ============================ */

/**
 * Gera o mundo inteiro e devolve a matriz [y][x] de células { x, y, bioma, cor, conteudo }.
 *
 * Passos: calcula elevação e umidade de cada bloco (com seeds diferentes, para não
 * ficarem idênticas) → traça os rios → define o bioma e o conteúdo de cada bloco.
 * A escala do ruído é proporcional ao tamanho, então mapas pequenos (ex.: 12×12)
 * também ganham variedade de biomas em vez de virar uma cor só.
 */
export function gerarMundo(tamanho, seed) {
  const escalaBase = Math.max(3, Math.round(tamanho / 3));
  const alturas = Array.from({ length: tamanho }, () => Array(tamanho).fill(0));
  const umidades = Array.from({ length: tamanho }, () => Array(tamanho).fill(0));

  for (let y = 0; y < tamanho; y++) {
    for (let x = 0; x < tamanho; x++) {
      alturas[y][x] = fbm2D(x, y, seed, escalaBase, 3);
      umidades[y][x] = fbm2D(x, y, seed + 55555, escalaBase + 2, 2);
    }
  }

  const quantidadeRios = Math.max(1, Math.min(6, Math.floor(tamanho / 6)));
  const rios = gerarRios(alturas, tamanho, quantidadeRios);

  const matriz = [];
  for (let y = 0; y < tamanho; y++) {
    const linha = [];
    for (let x = 0; x < tamanho; x++) {
      const rio = rios.has(`${x},${y}`);
      const bioma = rio ? "RIO" : definirBioma(alturas[y][x], umidades[y][x]);
      // elevacao, umidade e rio ficam na célula para os eventos naturais poderem refazer o bioma depois
      linha.push({
        x, y, bioma, cor: BIOMAS[bioma].cor, conteudo: sortearConteudo(bioma, x, y, seed),
        elevacao: alturas[y][x], umidade: umidades[y][x], rio
      });
    }
    matriz.push(linha);
  }

  return matriz;
}

/* ============================ 6. EVENTOS NATURAIS ============================ */

/**
 * Soma `delta` de umidade (máx. 1) à área `lado`×`lado` com canto superior esquerdo em (x, y) e refaz o
 * bioma de cada bloco (rios e o que há no bloco não mudam). Devolve os blocos cujo bioma mudou:
 * [{ x, y, de, para }]. Cliente e servidor chamam esta mesma função, então o mundo fica igual nos dois.
 */
export function aplicarUmidade(matriz, x, y, lado, delta) {
  const mudou = [];
  for (let cy = y; cy < y + lado; cy++) {
    for (let cx = x; cx < x + lado; cx++) {
      const celula = matriz[cy]?.[cx];
      if (!celula) continue;
      celula.umidade = Math.min(1, celula.umidade + delta);
      if (celula.rio) continue;

      const novo = definirBioma(celula.elevacao, celula.umidade);
      if (novo !== celula.bioma) {
        mudou.push({ x: cx, y: cy, de: celula.bioma, para: novo });
        celula.bioma = novo;
        celula.cor = BIOMAS[novo].cor;
      }
    }
  }
  return mudou;
}
