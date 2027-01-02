/**
 * habilidades.js — Árvore de habilidades (missões).
 *
 * As missões formam um GRAFO ACÍCLICO DIRIGIDO: cada nó lista seus `pais`
 * (pré-requisitos). Um nó só aparece quando TODOS os pais estão concluídos, e só
 * pode ser concluído depois de aparecer. A tela é uma linha horizontal rolável:
 * cada coluna é uma "profundidade" do grafo e ramificações ocupam linhas diferentes.
 *
 * Organização do arquivo:
 *   1. Definição da árvore (ARVORE) e do progresso (stats / concluidas)
 *   2. Layout (posição de cada nó)
 *   3. Registro de eventos do jogo (passos, visitas, ações, construções)
 *   4. Avaliação das missões e receitas liberadas
 *   5. Renderização e tooltip
 */

import { ITENS, CONSTRUCOES } from "./config.js";
import { mostrarToast } from "./ui.js";

const NS_SVG = "http://www.w3.org/2000/svg";

const elScroll = document.getElementById("arvoreScroll");
const elCanvas = document.getElementById("arvoreCanvas");
const elTooltip = document.getElementById("tooltip");

/* ================== 1. DEFINIÇÃO DA ÁRVORE E DO PROGRESSO ================== */

/**
 * Nós da árvore. IMPORTANTE: liste os pais ANTES dos filhos.
 *
 * Campos: id, titulo, descricao, pais (ids dos pré-requisitos) e meta:
 *   { tipo: "passos",  alvo }                  total de blocos andados
 *   { tipo: "acoes",   alvo }                  total de ações executadas
 *   { tipo: "coletar", item, alvo }            total coletado de um item
 *   { tipo: "biomas",  alvo }                  quantidade de biomas diferentes visitados
 *   { tipo: "visitar", bioma: "NEVE", alvo: 1 } visitar um bioma específico
 *   { tipo: "construir", alvo }                total de construções feitas
 *   { tipo: "melhorar",  alvo }                total de melhorias feitas
 *   { tipo: "derrubar",  alvo }                árvores derrubadas (esgotadas) com o machado
 *   { tipo: "animais",   alvo }                blocos de animais diferentes visitados
 *   { tipo: "natal",     alvo }                árvores natalinas decoradas com um presente
 *
 * `pontos` (opcional): pontos extras dados ao concluir (hoje só "Feliz Natal"; quem paga é o servidor).
 *
 * `desbloqueia` (opcional): ids de receitas liberadas ao concluir a missão — uma
 * chave de RECEITAS_ITENS (ferramentas) ou de CONSTRUCOES (ex.: "bau"), ver config.js.
 * Receitas que nenhuma missão cita já nascem liberadas.
 */
export const ARVORE = [
  { id: "passos10", titulo: "Primeiros passos", pais: [],
    descricao: "Ande 10 blocos pelo mapa.",
    meta: { tipo: "passos", alvo: 10 } },

  { id: "primeira_acao", titulo: "Mãos à obra", pais: ["passos10"],
    descricao: "Execute sua primeira ação em um bloco.",
    meta: { tipo: "acoes", alvo: 1 },
    desbloqueia: ["vara_pesca"] },

  { id: "lenhador", titulo: "Lenhador", pais: ["primeira_acao"],
    descricao: "Colete 10 madeiras.",
    meta: { tipo: "coletar", item: "madeira", alvo: 10 },
    desbloqueia: ["bau"] },

  { id: "agricultor", titulo: "Agricultor", pais: ["lenhador"],
    descricao: "Derrube uma árvore usando um machado.",
    meta: { tipo: "derrubar", alvo: 1 },
<<<<<<< HEAD
    desbloqueia: ["plantacao", "fazenda", "moinho"] },
=======
    desbloqueia: ["plantacao", "fazenda"] },
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972

  { id: "minerador", titulo: "Minerador", pais: ["lenhador"],
    descricao: "Colete 10 pedras.",
    meta: { tipo: "coletar", item: "pedra", alvo: 10 },
    desbloqueia: ["pedreira", "refinaria", "aterro"] },

  { id: "cacador", titulo: "Caçador", pais: ["primeira_acao"],
    descricao: "Visite 5 blocos de animais diferentes.",
    meta: { tipo: "animais", alvo: 5 },
    desbloqueia: ["lanca", "sapato", "acampamento"] },

  { id: "navegacao", titulo: "Navegação", pais: ["cacador"],
    descricao: "Pesque 15 peixes para aprender a navegar.",
    meta: { tipo: "coletar", item: "peixe", alvo: 15 },
    desbloqueia: ["porto", "arpao"] },

  { id: "construtor", titulo: "Construtor", pais: ["lenhador"],
    descricao: "Construa uma estrutura em um bloco vazio.",
    meta: { tipo: "construir", alvo: 1 },
    desbloqueia: ["torre"] },

  { id: "aprimorador", titulo: "Aprimorador", pais: ["construtor"],
    descricao: "Melhore uma construção (ou a sua casa) de nível.",
    meta: { tipo: "melhorar", alvo: 1 } },

  { id: "arquiteto", titulo: "Arquiteto", pais: ["aprimorador"],
    descricao: "Melhore construções 3 vezes.",
    meta: { tipo: "melhorar", alvo: 3 },
    desbloqueia: ["monumento", "templo"] },

  { id: "explorador", titulo: "Explorador", pais: ["passos10"],
    descricao: "Visite 4 biomas diferentes.",
    meta: { tipo: "biomas", alvo: 4 } },

  { id: "andarilho", titulo: "Andarilho", pais: ["explorador"],
    descricao: "Ande 100 blocos no total.",
    meta: { tipo: "passos", alvo: 100 },
<<<<<<< HEAD
    desbloqueia: ["bazar", "correio"] },
=======
    desbloqueia: ["bazar"] },
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972

  { id: "alpinista", titulo: "Alpinista", pais: ["explorador"],
    descricao: "Chegue a um bloco de Neve.",
    meta: { tipo: "visitar", bioma: "NEVE", alvo: 1 } },

  { id: "feliz_natal", titulo: "Feliz Natal", pais: ["alpinista"],
    descricao: "Decore uma árvore natalina com um presente (a decoração do bazar).",
<<<<<<< HEAD
    meta: { tipo: "natal", alvo: 1 }, pontos: 50 },
=======
    meta: { tipo: "natal", alvo: 1 }, pontos: 5 },
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972

  { id: "sobrevivente", titulo: "Sobrevivente", pais: ["minerador", "cacador"],
    descricao: "Execute 50 ações no total.",
    meta: { tipo: "acoes", alvo: 50 } }
];

/** Contadores que alimentam as metas. */
function novasEstatisticas() {
  return { passos: 0, acoes: 0, coletado: {}, biomas: new Set(), construcoes: 0, melhorias: 0, derrubadas: 0, animais: new Set(), natal: 0 };
}

let stats = novasEstatisticas();
const concluidas = new Set();   // ids das missões concluídas
let jaMostrados = new Set();    // ids dos nós já desenhados (para animar só os novos)

/** receita → missão que a libera (receitas sem missão já nascem liberadas) */
const MISSAO_DA_RECEITA = new Map();
for (const no of ARVORE) {
  for (const receita of no.desbloqueia ?? []) MISSAO_DA_RECEITA.set(receita, no.id);
}

/** A receita (ferramenta ou construção) já está liberada para o jogador? */
export function receitaLiberada(id) {
  const missao = MISSAO_DA_RECEITA.get(id);
  return !missao || concluidas.has(missao);
}

/** Função chamada quando uma missão é concluída (o main.js a usa para atualizar as ações). */
let aoConcluirMissao = () => {};

export function ouvirConclusaoDeMissoes(funcao) {
  aoConcluirMissao = funcao;
}

/** Nome para exibir de uma receita (item ou construção). */
function nomeDaReceita(id) {
  return (CONSTRUCOES[id] ?? ITENS[id]).nome;
}

/* ================================ 2. LAYOUT ================================ */

const COLUNA = 150;   // distância horizontal entre profundidades
const LINHA = 90;     // distância vertical entre ramificações
const MARGEM_X = 60;
const MARGEM_Y = 50;
const RAIO = 22;

/**
 * Calcula a profundidade (coluna) e a linha de cada nó, uma vez só.
 * Profundidade = 1 + maior profundidade entre os pais. O primeiro filho de um nó
 * continua na linha do pai; os demais filhos abrem linhas novas (ramificações).
 */
function calcularLayout(nos) {
  const profundidade = {};
  const linha = {};
  const paisComFilho = new Set();
  let proximaLinha = 0;

  for (const no of nos) {
    if (no.pais.length === 0) {
      profundidade[no.id] = 0;
      linha[no.id] = proximaLinha++;
      continue;
    }

    profundidade[no.id] = Math.max(...no.pais.map((p) => profundidade[p])) + 1;

    const pai = no.pais[0];
    if (!paisComFilho.has(pai)) {
      paisComFilho.add(pai);
      linha[no.id] = linha[pai];
    } else {
      linha[no.id] = proximaLinha++;
    }
  }

  return { profundidade, linha };
}

const LAYOUT = calcularLayout(ARVORE);

/** Posição (centro) do nó na tela, em pixels. */
function posicaoDoNo(no) {
  return {
    x: MARGEM_X + LAYOUT.profundidade[no.id] * COLUNA,
    y: MARGEM_Y + LAYOUT.linha[no.id] * LINHA
  };
}

/** Um nó fica visível (e concluível) quando todos os pais estão concluídos. */
function estaDesbloqueado(no) {
  return no.pais.every((id) => concluidas.has(id));
}

/* ====================== 3. REGISTRO DE EVENTOS DO JOGO ====================== */

/** Zera o progresso (ao entrar em uma nova partida) e redesenha. */
export function reiniciarHabilidades() {
  stats = novasEstatisticas();
  concluidas.clear();
  jaMostrados = new Set();
  elScroll.scrollLeft = 0;
  avaliarMissoes(false);
}

/** O jogador está em um bloco deste bioma (sem contar passo; ex.: ao nascer). */
export function registrarVisita(bioma) {
  stats.biomas.add(bioma);
  avaliarMissoes();
}

/** O jogador andou 1 bloco e chegou a um bloco deste bioma. */
export function registrarPasso(bioma) {
  stats.passos++;
  stats.biomas.add(bioma);
  avaliarMissoes();
}

/** O jogador está num bloco com animais (conta cada bloco uma vez só). */
export function registrarBlocoComAnimais(x, y) {
  stats.animais.add(`${x},${y}`);
  avaliarMissoes();
}

/** O jogador construiu uma estrutura. */
export function registrarConstrucao() {
  stats.construcoes++;
  avaliarMissoes();
}

/** O jogador derrubou uma árvore com o machado (ela sumiu do bloco). */
export function registrarDerrubada() {
  stats.derrubadas++;
  avaliarMissoes();
}

/** O jogador subiu o nível de uma construção. */
export function registrarMelhoria() {
  stats.melhorias++;
  avaliarMissoes();
}

<<<<<<< HEAD
/** Modo teste: conclui todas as missões de uma vez (libera todas as receitas). */
export function concluirTodas() {
  for (const no of ARVORE) concluidas.add(no.id);
  jaMostrados = new Set();
  renderizarArvore();
  aoConcluirMissao();
}

=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
/** A missão "Feliz Natal" está liberada e ainda não foi concluída? (o cliente avisa o servidor, que paga os pontos) */
export function missaoNatalDisponivel() {
  const no = ARVORE.find((n) => n.id === "feliz_natal");
  return estaDesbloqueado(no) && !concluidas.has(no.id);
}

/** O servidor confirmou: decorei uma árvore natalina com um presente. */
export function registrarArvoreDecorada() {
  stats.natal++;
  avaliarMissoes();
}

/** O jogador executou uma ação e coletou `qtd` do `item`. */
export function registrarAcao(item, qtd) {
  stats.acoes++;
  stats.coletado[item] = (stats.coletado[item] || 0) + qtd;
  avaliarMissoes();
}

/* ============================ 4. AVALIAÇÃO DAS MISSÕES ============================ */

/** Valor atual do progresso de uma meta. */
function valorDaMeta(meta) {
  switch (meta.tipo) {
    case "passos":  return stats.passos;
    case "acoes":   return stats.acoes;
    case "coletar": return stats.coletado[meta.item] || 0;
    case "biomas":  return stats.biomas.size;
    case "visitar": return stats.biomas.has(meta.bioma) ? 1 : 0;
    case "construir": return stats.construcoes;
    case "melhorar": return stats.melhorias;
    case "derrubar": return stats.derrubadas;
    case "animais":  return stats.animais.size;
    case "natal":    return stats.natal;
    default:        return 0;
  }
}

/**
 * Conclui as missões liberadas cuja meta foi atingida. Repete até estabilizar,
 * pois concluir uma missão pode liberar outra que já esteja cumprida.
 */
function avaliarMissoes(notificar = true) {
  let mudou;
  let algumaConcluida = false;
  do {
    mudou = false;
    for (const no of ARVORE) {
      if (concluidas.has(no.id) || !estaDesbloqueado(no)) continue;
      if (valorDaMeta(no.meta) >= no.meta.alvo) {
        concluidas.add(no.id);
        mudou = true;
        algumaConcluida = true;
        if (notificar) {
          const liberou = (no.desbloqueia ?? []).map(nomeDaReceita).join(", ");
          mostrarToast(`🏆 Missão concluída: ${no.titulo}` + (liberou ? ` · 🔓 Liberou: ${liberou}` : "") + (no.pontos ? ` · ⭐ +${no.pontos} pontos` : ""));
        }
      }
    }
  } while (mudou);

  renderizarArvore();
  if (algumaConcluida) aoConcluirMissao();
}

/* ========================= 5. RENDERIZAÇÃO E TOOLTIP ========================= */

/** Cria a linha curva que liga o pai ao filho. */
function criarLigacao(pai, filho, concluida) {
  const a = posicaoDoNo(pai);
  const b = posicaoDoNo(filho);
  const meio = (a.x + b.x) / 2;

  const caminho = document.createElementNS(NS_SVG, "path");
  caminho.setAttribute("d", `M ${a.x} ${a.y} C ${meio} ${a.y}, ${meio} ${b.y}, ${b.x} ${b.y}`);
  if (concluida) caminho.classList.add("concluida");
  return caminho;
}

/** Cria a bolinha de uma missão, com o anel de progresso e os eventos do tooltip. */
function criarBolinha(no) {
  const { x, y } = posicaoDoNo(no);
  const feito = concluidas.has(no.id);
  const percentual = Math.min(100, (valorDaMeta(no.meta) / no.meta.alvo) * 100);

  const bolinha = document.createElement("button");
  bolinha.type = "button";
  bolinha.classList.add("no");
  if (feito) bolinha.classList.add("concluida");
  if (!jaMostrados.has(no.id)) bolinha.classList.add("novo");
  bolinha.style.left = `${x - RAIO}px`;
  bolinha.style.top = `${y - RAIO}px`;
  bolinha.style.setProperty("--p", percentual);
  bolinha.setAttribute("aria-label", `${no.titulo}: ${feito ? "concluída" : "em andamento"}`);

  const marca = document.createElement("span");
  marca.textContent = feito ? "✓" : "";
  bolinha.appendChild(marca);

  bolinha.addEventListener("mouseenter", () => mostrarTooltip(no, bolinha));
  bolinha.addEventListener("focus", () => mostrarTooltip(no, bolinha));
  bolinha.addEventListener("mouseleave", esconderTooltip);
  bolinha.addEventListener("blur", esconderTooltip);
  return bolinha;
}

/** Redesenha a árvore: mostra só os nós liberados e as linhas entre eles. */
function renderizarArvore() {
  const visiveis = ARVORE.filter(estaDesbloqueado);

  const colunas = Math.max(...visiveis.map((no) => LAYOUT.profundidade[no.id]));
  const linhas = Math.max(...visiveis.map((no) => LAYOUT.linha[no.id]));
  const largura = MARGEM_X * 2 + colunas * COLUNA;
  const altura = MARGEM_Y * 2 + linhas * LINHA;

  elCanvas.style.width = `${largura}px`;
  elCanvas.style.height = `${altura}px`;

  // Linhas de ligação (atrás das bolinhas)
  const svg = document.createElementNS(NS_SVG, "svg");
  svg.classList.add("arvore-linhas");
  svg.setAttribute("width", largura);
  svg.setAttribute("height", altura);
  for (const no of visiveis) {
    for (const idPai of no.pais) {
      const pai = ARVORE.find((n) => n.id === idPai);
      svg.appendChild(criarLigacao(pai, no, concluidas.has(no.id)));
    }
  }

  const bolinhas = visiveis.map(criarBolinha);
  jaMostrados = new Set(visiveis.map((no) => no.id));

  esconderTooltip();
  elCanvas.replaceChildren(svg, ...bolinhas);
}

/** Mostra o texto da missão ao lado da bolinha (título, descrição, progresso, estado). */
function mostrarTooltip(no, alvo) {
  const feito = concluidas.has(no.id);
  const atual = Math.min(valorDaMeta(no.meta), no.meta.alvo);

  const titulo = document.createElement("strong");
  titulo.textContent = no.titulo;

  const descricao = document.createElement("div");
  descricao.textContent = no.descricao;

  const progresso = document.createElement("div");
  progresso.classList.add("tooltip-progresso");
  progresso.textContent = `Progresso: ${atual}/${no.meta.alvo}`;

  const estado = document.createElement("div");
  estado.classList.add(feito ? "status-ok" : "status-andamento");
  estado.textContent = feito ? "✅ Concluída" : "⏳ Em andamento";

  elTooltip.replaceChildren(titulo, descricao, progresso, estado);

  if (no.desbloqueia?.length) {
    const libera = document.createElement("div");
    libera.classList.add("tooltip-progresso");
    libera.textContent = `🔓 Libera: ${no.desbloqueia.map(nomeDaReceita).join(", ")}`;
    elTooltip.appendChild(libera);
  }

  if (no.pontos) {
    const bonus = document.createElement("div");
    bonus.classList.add("tooltip-progresso");
    bonus.textContent = `⭐ Dá ${no.pontos} pontos ao concluir`;
    elTooltip.appendChild(bonus);
  }

  // Posiciona acima da bolinha (ou abaixo, se faltar espaço), sem sair da tela
  elTooltip.hidden = false;
  elTooltip.style.left = "0px";
  elTooltip.style.top = "0px";
  const r = alvo.getBoundingClientRect();
  const t = elTooltip.getBoundingClientRect();

  let left = r.left + r.width / 2 - t.width / 2;
  left = Math.max(8, Math.min(left, window.innerWidth - t.width - 8));
  let top = r.top - t.height - 10;
  if (top < 8) top = r.bottom + 10;

  elTooltip.style.left = `${left}px`;
  elTooltip.style.top = `${top}px`;
}

function esconderTooltip() {
  elTooltip.hidden = true;
}

// A rolagem move as bolinhas, então o tooltip fixo ficaria no lugar errado
elScroll.addEventListener("scroll", esconderTooltip);
