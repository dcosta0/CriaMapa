const TAMANHO_VISIVEL = 5;
const CENTRO_VISIVEL = Math.floor(TAMANHO_VISIVEL / 2); // 2
const COR_LIMITE = "#9ca3af";

// Variável principal da matriz com cores salvas por posição

let matriz = [];
let tamanhoMatriz = 12;
let playerX = 0;
let playerY = 0;

 

const elGrid = document.getElementById("grid5x5");
const elInfoPosicao = document.getElementById("infoPosicao");
const elInfoMatriz = document.getElementById("infoMatriz");
const elFormTamanho = document.getElementById("formTamanho");
const elInputTamanho = document.getElementById("inputTamanho");
const elInputSeed = document.getElementById("inputSeed");
const elInfoSeed = document.getElementById("infoSeed");
//PARTE DA CRIAÇÃO DE MAPAS

const BIOMAS = {

  OCEANO: { nome: "Oceano", cor: "#1d4ed8" },

  RIO: { nome: "Rio", cor: "#38bdf8" },

  PRAIA: { nome: "Praia", cor: "#fde68a" },

  DESERTO: { nome: "Deserto", cor: "#f59e0b" },

  PLANICIE: { nome: "Planície", cor: "#60f55b" },

  FLORESTA: { nome: "Floresta", cor: "#15803d" },

  MONTANHA: { nome: "Montanha", cor: "#78716c" },

  NEVE: { nome: "Neve", cor: "#f8fafc" }

};

 

function resolverSeed(valorSeed) {

  const numero = Number(valorSeed);

  // Se for 0, vazio/NaN ou negativo, sorteia uma seed positiva aleatória

  if (!Number.isFinite(numero) || numero <= 0) {

    return Math.floor(Math.random() * 1000000) + 1;

  }

  return Math.trunc(numero);

}

 

function smoothstep(t) {

  return t * t * (3 - 2 * t);

}

 

// Hash determinístico a partir de (x, y, seed) retornando valor entre 0 e 1

function hash2D(x, y, seed = 12345) {

  let h = x + y + seed

  //let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);

  h = (h ^ (h >>> 13)) >>> 0;

  h = Math.imul(h, 1274126177) >>> 0;

  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;

}

 

// Ruído suave 2D em uma grade de frequência `scale`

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

 

// Combina oitavas para evitar aspecto rígido de uma única escala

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

 

function definirBioma(elevacao, umidade) {

  const auxdeteste = 0//só para aumentar ou diminuir os valores, defina aqui

  if (elevacao < auxdeteste + 0.34) return BIOMAS.OCEANO;

  if (elevacao < auxdeteste + 0.39) return BIOMAS.PRAIA;

  if (elevacao > auxdeteste + 0.78) return BIOMAS.NEVE;

  if (elevacao > auxdeteste + 0.68) return BIOMAS.MONTANHA;

 

  if (umidade < auxdeteste + 0.33) return BIOMAS.DESERTO;

  if (umidade < auxdeteste + 0.62) return BIOMAS.PLANICIE;

  return BIOMAS.FLORESTA;

}

 

function gerarRios(alturas, tamanho, quantidadeRios = 3) {

  const rios = new Set();

  const candidatos = [];

 

  // Seleciona pontos altos (fora das bordas extremas) para nascerem os rios

  for (let y = 1; y < tamanho - 1; y++) {

    for (let x = 1; x < tamanho - 1; x++) {

      if (alturas[y][x] > 0.64) {

        candidatos.push({ x, y, h: alturas[y][x] });

      }

    }

  }

 

  // Ordena pelos pontos mais altos e pega os melhores pontos de partida

  candidatos.sort((a, b) => b.h - a.h);

  const pontosIniciais = candidatos.slice(0, Math.min(quantidadeRios * 4, candidatos.length));

 

  let riosCriados = 0;

  const dirs = [

    [1, 0], [-1, 0], [0, 1], [0, -1],

    [1, 1], [1, -1], [-1, 1], [-1, -1]

  ];

 

  for (const inicio of pontosIniciais) {

    if (riosCriados >= quantidadeRios) break;

 

    let cx = inicio.x;

    let cy = inicio.y;

    const visitados = new Set();

    let caminho = [];

    let chegouNaAgua = false;

 

    for (let passo = 0; passo < tamanho * 3; passo++) {

      const chave = `${cx},${cy}`;

      if (visitados.has(chave)) break;

      visitados.add(chave);

      caminho.push([cx, cy]);

 

      // Se encontrou oceano ou outro rio já formado, encerra o rio

      if (alturas[cy][cx] < 0.34 || rios.has(chave)) {

        chegouNaAgua = true;

        break;

      }

 

      // Procura o vizinho de menor altitude

      let melhorX = cx;

      let melhorY = cy;

      let menorAltura = alturas[cy][cx];

 

      for (const [dx, dy] of dirs) {

        const nx = cx + dx;

        const ny = cy + dy;

        if (nx >= 0 && nx < tamanho && ny >= 0 && ny < tamanho) {

          if (alturas[ny][nx] < menorAltura) {

            menorAltura = alturas[ny][nx];

            melhorX = nx;

            melhorY = ny;

          }

        }

      }

      // Parou num vale fechado (mínimo local) sem chegar ao mar

      if (melhorX === cx && melhorY === cy) break;

      cx = melhorX;

      cy = melhorY;

    }

 

    if (chegouNaAgua && caminho.length >= 4) {

      for (const [rx, ry] of caminho) {

        if (alturas[ry][rx] >= 0.34) {

          rios.add(`${rx},${ry}`);

        }

      }

      riosCriados++;

    }

  }

 

  return rios;

}

 

function gerarMundoComBiomasERios(tamanho, seed = Math.floor(Math.random() * 100000)) {

  if (!Array.isArray(matriz) || tamanho <= 0) return;

 

  const escalaBase = Math.max(3, Math.round(tamanho / 3));

  const alturas = Array.from({ length: tamanho }, () => Array(tamanho).fill(0));

  const umidades = Array.from({ length: tamanho }, () => Array(tamanho).fill(0));

 

  for (let y = 0; y < tamanho; y++) {

    for (let x = 0; x < tamanho; x++) {

      alturas[y][x] = fbm2D(x, y, seed, escalaBase, 3);

      umidades[y][x] = fbm2D(x, y, seed + 55555, escalaBase + 2, 2);

    }

  }

 

  const qtdRios = Math.max(1, Math.min(6, Math.floor(tamanho / 6)));

  const rios = gerarRios(alturas, tamanho, qtdRios);

 

  for (let y = 0; y < tamanho; y++) {

    for (let x = 0; x < tamanho; x++) {

      const chave = `${x},${y}`;

      let umidadeFinal = umidades[y][x];

 

      // Aumenta umidade perto de rios

      if (rios.has(chave)) {

        matriz[y][x].cor = BIOMAS.RIO.cor;

        matriz[y][x].bioma = BIOMAS.RIO.nome;

        continue;

      }

 

      const bioma = definirBioma(alturas[y][x], umidadeFinal);

      matriz[y][x].cor = bioma.cor;

      matriz[y][x].bioma = bioma.nome;

    }

  }

}

 

//VOLTA AO CODIGO NORMAL

function getRandomIntInclusive(min, max) {

min = Math.ceil(min);

max = Math.floor(max);

return Math.floor(Math.random() * (max - min + 1)) + min;

}

 

function gerarCorVerde(){

    return "#60f55b";

}

 

function gerarCorAleatoria() {

  const hue = Math.floor(Math.random() * 360);

  const saturacao = Math.floor(Math.random() * 25) + 65; // 65% - 89%

  const luminosidade = Math.floor(Math.random() * 20) + 42; // 42% - 61%

  return `hsl(${hue}, ${saturacao}%, ${luminosidade}%)`;

}

 

function criarMatriz(tamanho) {

  const novaMatriz = [];

  for (let y = 0; y < tamanho; y++) {

    const linha = [];

    for (let x = 0; x < tamanho; x++) {

      linha.push({

        x,

        y,

        cor: gerarCorAleatoria()

      });

    }

    novaMatriz.push(linha);

  }

  return novaMatriz;

}

 

function personalizarMatriz(quantidade = null) {

  if (!Array.isArray(matriz) || tamanhoMatriz <= 0) return;

 

  const totalCelulas = tamanhoMatriz * tamanhoMatriz;

  // Se não informar quantidade, sorteia ~20% dos blocos (no mínimo 1)

  const alvo =

    quantidade !== null

      ? Math.min(Math.max(0, Number(quantidade)), totalCelulas)

      : Math.max(1, Math.round(totalCelulas * 0.2));

 

  const sorteados = new Set();

 

  while (sorteados.size < alvo) {

    const dado = getRandomIntInclusive(0, totalCelulas - 1);

    sorteados.add(dado);

  }

 

  for (const indice of sorteados) {

    const y = Math.floor(indice / tamanhoMatriz);

    const x = indice % tamanhoMatriz;

    matriz[y][x].cor = "#ffffff";

  }

}

 

function iniciarPrograma(novoTamanho, seedInformada = elInputSeed.value) {

  const valor = Number(novoTamanho);

  if (!Number.isInteger(valor) || valor < 1 || valor > 100) {

    alert("Digite um número inteiro entre 1 e 100.");

    return;

  }

 

  const seedAtiva = resolverSeed(seedInformada);

  elInputSeed.value = seedAtiva === 0 ? "0" : String(seedAtiva);

 

  tamanhoMatriz = valor;

  matriz = criarMatriz(tamanhoMatriz);

  gerarMundoComBiomasERios(tamanhoMatriz, seedAtiva);

 

  playerX = Math.floor(tamanhoMatriz / 2);

  playerY = Math.floor(tamanhoMatriz / 2);

 

  if (elInfoSeed) {

    elInfoSeed.textContent = `Seed: ${seedAtiva}`;

  }

 

  renderizar5x5();

}

 

function renderizar5x5() {

  elGrid.innerHTML = "";

  elInfoPosicao.textContent = `Posição: (${playerX}, ${playerY})`;

  elInfoMatriz.textContent = `Matriz: ${tamanhoMatriz} × ${tamanhoMatriz}`;

 

  for (let vy = 0; vy < TAMANHO_VISIVEL; vy++) {

    for (let vx = 0; vx < TAMANHO_VISIVEL; vx++) {

      // Coordenada correspondente na matriz completa para que (playerX, playerY) fique em (2, 2)

      const mx = playerX + (vx - CENTRO_VISIVEL);

      const my = playerY + (vy - CENTRO_VISIVEL);

 

      const dentroDoLimite =

        mx >= 0 && mx < tamanhoMatriz && my >= 0 && my < tamanhoMatriz;

 

      const bloco = document.createElement("div");

      bloco.classList.add("bloco");

 

      if (dentroDoLimite) {

        const celula = matriz[my][mx];

        bloco.style.backgroundColor = celula.cor;

 

        const spanCoord = document.createElement("span");

        spanCoord.classList.add("coord");

        spanCoord.textContent = `${mx},${my}`;

        bloco.appendChild(spanCoord);

      } else {

        bloco.classList.add("fora-limite");

        bloco.style.backgroundColor = COR_LIMITE;

 

        const spanCoord = document.createElement("span");

        spanCoord.classList.add("coord");

        spanCoord.textContent = "LIM";

        bloco.appendChild(spanCoord);

      }

 

      // Bonequinho sempre no centro da grade 5x5

      if (vx === CENTRO_VISIVEL && vy === CENTRO_VISIVEL) {

        const bonequinho = document.createElement("span");

        bonequinho.classList.add("bonequinho");

        bonequinho.textContent = "🧍";

        bonequinho.setAttribute("aria-label", "Bonequinho");

        bloco.appendChild(bonequinho);

      }

 

      elGrid.appendChild(bloco);

    }

  }

}

 

function moverJogador(dx, dy) {

  const proximoX = playerX + dx;

  const proximoY = playerY + dy;

 

  // Bloqueia ultrapassar os limites da matriz

  if (

    proximoX < 0 ||

    proximoX >= tamanhoMatriz ||

    proximoY < 0 ||

    proximoY >= tamanhoMatriz

  ) {

    return;

  }

 

  playerX = proximoX;

  playerY = proximoY;

  renderizar5x5();

}

 

window.addEventListener("keydown", (event) => {

  switch (event.key) {

    case "ArrowUp":

      event.preventDefault();

      moverJogador(0, -1);

      break;

    case "ArrowDown":

      event.preventDefault();

      moverJogador(0, 1);

      break;

    case "ArrowLeft":

      event.preventDefault();

      moverJogador(-1, 0);

      break;

    case "ArrowRight":

      event.preventDefault();

      moverJogador(1, 0);

      break;

  }

});

 

elFormTamanho.addEventListener("submit", (event) => {

  event.preventDefault();

  iniciarPrograma(elInputTamanho.value, elInputSeed.value);

  elInputTamanho.blur();

  elInputSeed.blur();

});

 

// Inicia automaticamente ao carregar a página

iniciarPrograma(elInputTamanho.value);

 

/*

Mais continentes ou mais ilhas: mude o limiar 0.34 em definirBioma (0.42 cria mais oceano e ilhas; 0.25 cria mais terra firme).

 

Mapas menores (ex.: 12×12 ou 15×15): escalaBase = Math.max(3, Math.round(tamanho / 3)) já reduz a escala do ruído para que biomas e rios caibam em matrizes pequenas sem virar uma cor só.

 

Testar a mesma seed várias vezes: passe um número fixo em gerarMundoComBiomasERios(tamanhoMatriz, 42) e altere apenas os limiares de bioma ou quantidadeRios.

 

smoothstep(t)O que faz: recebe um valor t (geralmente entre 0 e 1,

representando a posição fracionária dentro de uma célula da grade de ruído)

e aplica a curva $3t^2 - 2t^3$.Por que existe: uma interpolação linear simples

 cria quinas ou mudanças bruscas de inclinação nas bordas de cada célula.

 O smoothstep deixa a transição suave perto de 0 e de 1, evitando aspecto de grade

 ou "degraus".2. hash2D(x, y, seed = 12345)O que faz: transforma duas coordenadas

 inteiras (x, y) e uma semente (seed) em um número decimal previsível entre 0 e 1.

 Por que existe: substitui o Math.random() solto por uma função determinística e espacial.

  Se você passar os mesmos (x, y, seed), sempre recebe o mesmo valor; se mudar seed,

   o padrão muda por completo. O uso de Math.imul e deslocamentos de bits (>>>, ^)

   mistura bem os números em aritmética de 32 bits.3. ruidoSuave2D(x, y, scale, seed)

   O que faz: calcula um valor contínuo para coordenadas reais (x, y) em uma escala

   definida por scale.Como funciona:Divide x e y por scale para definir o tamanho de

    cada bloco da grade de ruído.Encontra os 4 cantos inteiros (x0, x1, y0, y1) ao redor

do ponto.Sorteia o valor de cada canto com hash2D e seed.Interpola primeiro na horizontal

(nx0 e nx1) usando tx suavizado por smoothstep, e depois na vertical usando ty.4.

fbm2D(x, y, seed, baseScale = 6, octaves = 3)O que faz: soma várias camadas ("oitavas")

  de ruidoSuave2D em escalas progressivamente menores (detalhes mais finos) e

  pesos decrescentes (amplitude *= 0.5).Por que existe: uma única camada de ruído

   parece lisa demais. Combinar escalas maiores (formas gerais de relevo)

    com escalas menores (variações locais) cria uma textura mais natural e

  divide o resultado por pesoTotal para manter a faixa normalizada entre

  0 e 1.5. definirBioma(elevacao, umidade)O que faz: converte dois números

  de 0 a 1 (elevacao e umidade) em um objeto de BIOMAS (com nome e cor).

  Regras aplicadas:Primeiro testa extremos de elevação: abaixo de 0.34 vira OCEANO;

    entre 0.34 e 0.39 vira PRAIA; acima de 0.78 vira NEVE;

    entre 0.68 e 0.78 vira MONTANHA.Na faixa intermediária de terra,

     usa umidade: baixa (< 0.33) vira DESERTO, média (< 0.62) vira PLANICIE

   e alta vira FLORESTA.6. gerarRios(alturas, tamanho, quantidadeRios = 3)

   O que faz: cria um Set com coordenadas "x,y" que representam trechos de rio.

  Como funciona:Coleta células internas com altitude maior que 0.64 e ordena das

    mais altas para as mais baixas como possíveis nascentes.A partir de cada nascente

    escolhida, caminha passo a passo olhando os 8 vizinhos ao redor (dirs) e escolhendo o

    de menor altitude (menorAltura).Interrompe o caminho se chegar ao oceano (alturas < 0.34),

     encontrar outro rio já traçado, cair num loop/visitado ou atingir um vale sem saída

     (mínimo local).Se o caminho chegou à água e teve pelo menos 4 passos em terra,

     registra as coordenadas no Set rios.7. gerarMundoComBiomasERios(tamanho, seed = ...)

     O que faz: é a função orquestradora que preenche toda a matriz com cores e biomas.

     Como funciona:Calcula escalaBase proporcional ao tamanho da matriz e preenche duas

     grades 2D (alturas e umidades) usando fbm2D (com seeds diferentes para elevação e

     umidade não ficarem idênticas).Chama gerarRios com uma quantidade de rios proporcional

     ao tamanho do mapa.Percorre cada célula (x, y) da matriz: se estiver no Set rios,

     pinta com a cor de RIO; caso contrário, define o bioma por definirBioma e salva cor

     e bioma na célula.

*/