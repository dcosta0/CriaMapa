/**
 * acoes.js — Painel de ações do bloco onde o jogador está.
 *
 * Cada ação é um botão. Todas as ações do bloco aparecem, mas as que o jogador ainda
 * não consegue fazer ficam apagadas, com o motivo (falta ferramenta ou material);
 * clicar nelas só mostra esse motivo.
 *
 * Seções do painel:
 *   • Coleta     — ações da lista ACOES (dependem do bioma e do "Neste bloco")
 *   • Construir  — em blocos "nada": construções liberadas na árvore de habilidades
 *   • Fabricar   — na casa do jogador: ferramentas liberadas na árvore
 *   • Estrutura  — em construção própria: melhorar e destruir
 *
 * Organização do arquivo:
 *   1. Lista de ações de coleta   3. Botões e seções
 *   2. Coleta (regras e execução) 4. Painel completo
 */

import { ITENS, CONSTRUCOES, RECEITAS_ITENS, BIOMAS, BIOMAS_SEM_CONSTRUCAO } from "./config.js";
import { sortearInteiro } from "./util.js";
import { inventarioJogador } from "./inventario.js";
import { obterBlocoAtual, obterMeuId, descreverNesteBloco } from "./jogo.js";
import { receitaLiberada } from "./habilidades.js";
import {
  estaAguardando, formatarItens, planoDeConstrucao, construir, melhorar, destruir, fabricar,
  motivoBloqueioConstruir, motivoBloqueioMelhorar, motivoBloqueioDestruir, motivoBloqueioFabricar
} from "./construcoes.js";
import { mostrarToast } from "./ui.js";

const elContexto = document.getElementById("acoesContexto");
const elLista = document.getElementById("listaAcoes");
const elLog = document.getElementById("acoesLog");

/* ======================== 1. LISTA DE AÇÕES DE COLETA ======================== */

/**
 * Cada ação de coleta:
 *   id, nome, icone, descricao
 *   conteudos        "Neste bloco" exigido (arvore, animais, pedra) — ações só funcionam
 *                    em blocos que tenham algo, nunca em "nada"
 *   qualquerConteudo true = não depende do "Neste bloco" (só gelo e areia)
 *   biomas           (opcional) chaves de bioma onde a ação existe
 *   requer           (opcional) item que precisa estar no inventário do jogador
 *   gera             { item, min, max } — item (ver ITENS) e faixa de quantidade sorteada
 */
const ACOES = [
  { id: "colher_frutas", nome: "Colher frutas", icone: "🍎",
    descricao: "Procura frutas na árvore.",
    conteudos: ["arvore"], biomas: ["PLANICIE", "FLORESTA"],
    gera: { item: "fruta", min: 1, max: 2 } },

  { id: "juntar_gravetos", nome: "Juntar gravetos", icone: "🌿",
    descricao: "Recolhe galhos caídos perto da árvore.",
    conteudos: ["arvore"], biomas: ["PLANICIE", "FLORESTA", "MONTANHA", "NEVE"],
    gera: { item: "madeira", min: 1, max: 1 } },

  { id: "cortar_arvore", nome: "Cortar árvore", icone: "🪓",
    descricao: "Derruba a árvore para pegar madeira.",
    conteudos: ["arvore"], biomas: ["PLANICIE", "FLORESTA", "MONTANHA", "NEVE"],
    requer: "machado",
    gera: { item: "madeira", min: 2, max: 4 } },

  { id: "colher_cacto", nome: "Colher cacto", icone: "🌵",
    descricao: "Corta um cacto com cuidado.",
    conteudos: ["arvore"], biomas: ["DESERTO"],
    gera: { item: "cacto", min: 1, max: 2 } },

  { id: "minerar_pedra", nome: "Quebrar pedra", icone: "⛏️",
    descricao: "Quebra a pedra deste bloco.",
    conteudos: ["pedra"],
    requer: "picareta",
    gera: { item: "pedra", min: 1, max: 3 } },

  { id: "pescar", nome: "Pescar", icone: "🎣",
    descricao: "Pesca os animais da água.",
    conteudos: ["animais"], biomas: ["RIO", "OCEANO", "PRAIA"],
    requer: "vara_pesca",
    gera: { item: "peixe", min: 1, max: 2 } },

  { id: "cacar", nome: "Caçar", icone: "🏹",
    descricao: "Caça os animais deste bloco.",
    conteudos: ["animais"], biomas: ["DESERTO", "PLANICIE", "FLORESTA", "MONTANHA", "NEVE"],
    requer: "lanca",
    gera: { item: "carne", min: 1, max: 2 } },

  // Exceções: funcionam mesmo em blocos "nada"
  { id: "quebrar_gelo", nome: "Quebrar gelo", icone: "🧊",
    descricao: "Lasca blocos de gelo da neve.",
    qualquerConteudo: true, biomas: ["NEVE"],
    gera: { item: "gelo", min: 1, max: 2 } },

  { id: "coletar_areia", nome: "Coletar areia", icone: "🏖️",
    descricao: "Enche as mãos de areia.",
    qualquerConteudo: true, biomas: ["PRAIA", "DESERTO"],
    gera: { item: "areia", min: 2, max: 4 } }
];

/** Função chamada depois de cada coleta bem-sucedida: ({ acao, item, qtd }) => void */
let aoExecutar = () => {};

/** Registra quem deve ser avisado quando o jogador executar uma ação de coleta. */
export function inicializarAcoes(callback) {
  aoExecutar = callback;
}

/* ===================== 2. COLETA (REGRAS E EXECUÇÃO) ===================== */

/** A ação de coleta existe neste bloco? (bioma certo e "Neste bloco" compatível) */
function acaoCombinaComBloco(acao, bloco) {
  if (acao.biomas && !acao.biomas.includes(bloco.bioma)) return false;
  if (acao.qualquerConteudo) return true;

  const conteudoEfetivo = bloco.construcao ? "construcao" : bloco.conteudo;
  return acao.conteudos.includes(conteudoEfetivo);
}

/** Executa a coleta: sorteia o ganho, guarda no inventário e avisa os outros módulos. */
function executarAcao(acao) {
  const { item, min, max } = acao.gera;
  const sorteado = sortearInteiro(min, max);
  const sobra = inventarioJogador.adicionar(item, sorteado);
  const coletado = sorteado - sobra;

  if (coletado <= 0) {
    elLog.textContent = "Inventário cheio! Nada coube.";
    mostrarToast("🎒 Inventário cheio!");
    return;
  }

  const info = ITENS[item];
  elLog.textContent =
    `${acao.icone} ${acao.nome}: +${coletado} ${info.icone} ${info.nome}` +
    (sobra > 0 ? ` (${sobra} não couberam)` : "");

  aoExecutar({ acao, item, qtd: coletado });
}

/** Botão de uma ação de coleta; fica apagado se faltar a ferramenta exigida. */
function criarBotaoDeColeta(acao, aguardando) {
  const info = ITENS[acao.gera.item];
  const faixa = acao.gera.min === acao.gera.max ? `${acao.gera.min}` : `${acao.gera.min}–${acao.gera.max}`;

  let detalhe = `Rende: ${info.icone} ${faixa} ${info.nome}`;
  let motivo = aguardando ? "Aguardando o servidor…" : null;

  if (acao.requer) {
    const ferramenta = ITENS[acao.requer];
    detalhe += ` · Requer: ${ferramenta.icone} ${ferramenta.nome}`;
    if (!motivo && inventarioJogador.contar(acao.requer) === 0) {
      motivo = `Requer ${ferramenta.icone} ${ferramenta.nome} no inventário.`;
    }
  }

  return criarBotao({
    icone: acao.icone, nome: acao.nome, descricao: acao.descricao, detalhe, motivo,
    aoClicar: () => executarAcao(acao)
  });
}

/* ========================== 3. BOTÕES E SEÇÕES ========================== */

/**
 * Cria um botão de ação. Com `motivo`, o botão fica apagado e clicar só mostra o motivo.
 * `detalhe`: linha com o custo/rendimento.
 */
function criarBotao({ icone, nome, descricao, detalhe, motivo, aoClicar }) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.classList.add("acao");

  const elIcone = document.createElement("span");
  elIcone.classList.add("acao-icone");
  elIcone.textContent = icone;

  const texto = document.createElement("span");
  texto.classList.add("acao-texto");

  const elNome = document.createElement("span");
  elNome.classList.add("acao-nome");
  elNome.textContent = nome;

  const elDescricao = document.createElement("span");
  elDescricao.classList.add("acao-desc");
  elDescricao.textContent = descricao;

  const elDetalhe = document.createElement("span");
  elDetalhe.classList.add("acao-rende");
  elDetalhe.textContent = detalhe;

  texto.append(elNome, elDescricao, elDetalhe);

  if (motivo) {
    botao.classList.add("bloqueada");
    botao.setAttribute("aria-disabled", "true");
    const elMotivo = document.createElement("span");
    elMotivo.classList.add("acao-falta");
    elMotivo.textContent = motivo;
    texto.appendChild(elMotivo);
  }

  botao.append(elIcone, texto);
  botao.addEventListener("click", () => {
    if (motivo) return mostrarToast(`🔒 ${motivo}`);
    aoClicar();
  });
  return botao;
}

/** Seção com título e uma grade de botões. */
function criarSecao(titulo, botoes) {
  const secao = document.createElement("div");
  secao.classList.add("secao-acoes");

  const elTitulo = document.createElement("h3");
  elTitulo.classList.add("secao-titulo");
  elTitulo.textContent = titulo;

  const grade = document.createElement("div");
  grade.classList.add("lista-acoes");
  grade.append(...botoes);

  secao.append(elTitulo, grade);
  return secao;
}

/** Parágrafo de aviso dentro do painel. */
function criarNota(texto) {
  const nota = document.createElement("p");
  nota.classList.add("vazio");
  nota.textContent = texto;
  return nota;
}

/** Botões para construir as construções liberadas (em blocos "nada"). */
function criarBotoesDeConstruir(bloco, aguardando) {
  return Object.entries(CONSTRUCOES)
    .filter(([tipo]) => tipo !== "casa" && receitaLiberada(tipo))
    .map(([tipo, def]) => {
      const plano = planoDeConstrucao(tipo, bloco);
      const detalhe = plano.usaItemGuardado
        ? `Usa: ${formatarItens(plano.custo)} (guardado)`
        : `Custo: ${formatarItens(plano.custo)}`;

      return criarBotao({
        icone: def.icone, nome: `Construir ${def.nome}`, descricao: def.descricao, detalhe,
        motivo: aguardando ? "Aguardando o servidor…" : motivoBloqueioConstruir(tipo, bloco),
        aoClicar: () => construir(tipo)
      });
    });
}

/** Botões para fabricar as ferramentas liberadas (só na casa do jogador). */
function criarBotoesDeFabricar(bloco, aguardando) {
  return Object.entries(RECEITAS_ITENS)
    .filter(([id]) => receitaLiberada(id))
    .map(([id, receita]) => {
      const item = ITENS[receita.item];
      return criarBotao({
        icone: item.icone, nome: `Fabricar ${item.nome}`, descricao: receita.descricao,
        detalhe: `Custo: ${formatarItens(receita.custo)}`,
        motivo: aguardando ? "Aguardando o servidor…" : motivoBloqueioFabricar(id, bloco),
        aoClicar: () => fabricar(id)
      });
    });
}

/** Botões de melhorar (e destruir, se permitido) a construção própria do bloco. */
function criarBotoesDeEstrutura(bloco, aguardando) {
  const construcao = bloco.construcao;
  const def = CONSTRUCOES[construcao.tipo];
  const proximo = def.niveis[construcao.nivel];
  const botoes = [];

  botoes.push(criarBotao({
    icone: "⬆️",
    nome: proximo ? `Melhorar para o nível ${construcao.nivel + 1}` : "Melhorar",
    descricao: proximo
      ? `Armazenamento: ${def.niveis[construcao.nivel - 1].slots} → ${proximo.slots} espaços.`
      : "Já está no nível máximo.",
    detalhe: proximo ? `Custo: ${formatarItens(proximo.custo)}` : `Nível ${construcao.nivel} (máximo)`,
    motivo: aguardando ? "Aguardando o servidor…" : motivoBloqueioMelhorar(bloco),
    aoClicar: melhorar
  }));

  if (def.destruivel) {
    botoes.push(criarBotao({
      icone: "💥", nome: `Destruir ${def.nome}`,
      descricao: "A construção volta ao inventário no nível básico (sem melhorias).",
      detalhe: `Devolve 1 ${ITENS[def.item].icone} ${ITENS[def.item].nome} (o armazenamento precisa estar vazio)`,
      motivo: aguardando ? "Aguardando o servidor…" : motivoBloqueioDestruir(bloco),
      aoClicar: destruir
    }));
  }

  return botoes;
}

/* ============================= 4. PAINEL COMPLETO ============================= */

/** Redesenha o painel de ações para o bloco onde o jogador está agora. */
export function atualizarAcoes() {
  const bloco = obterBlocoAtual();
  elLista.replaceChildren();

  if (!bloco) {
    elContexto.textContent = "Entre em uma sala para ver as ações do bloco.";
    elLog.textContent = "";
    return;
  }

  elContexto.textContent =
    `Bloco atual: ${BIOMAS[bloco.bioma].nome} (${bloco.x}, ${bloco.y}) · ` +
    `Neste bloco: ${descreverNesteBloco(bloco)}`;

  const aguardando = estaAguardando();
  const construcao = bloco.construcao;
  const ehMinha = construcao?.donoId === obterMeuId();
  const elementos = [];

  // Coleta (não depende de construção, exceto pelas regras de conteúdo)
  const coleta = ACOES
    .filter((acao) => acaoCombinaComBloco(acao, bloco))
    .map((acao) => criarBotaoDeColeta(acao, aguardando));
  if (coleta.length) elementos.push(criarSecao("Coleta", coleta));

  if (construcao && !ehMinha) {
    elementos.push(criarNota(
      `${CONSTRUCOES[construcao.tipo].nome} de ${construcao.donoNome}: só o dono pode usar.`
    ));
  } else if (construcao) {
    if (construcao.tipo === "casa") {
      const botoesDeFabricar = criarBotoesDeFabricar(bloco, aguardando);
      if (botoesDeFabricar.length) elementos.push(criarSecao("Fabricar", botoesDeFabricar));
    }
    elementos.push(criarSecao("Estrutura", criarBotoesDeEstrutura(bloco, aguardando)));
  } else if (bloco.conteudo === "nada") {
    if (BIOMAS_SEM_CONSTRUCAO.includes(bloco.bioma)) {
      elementos.push(criarNota("Não é possível construir na água."));
    } else {
      const construcoes = criarBotoesDeConstruir(bloco, aguardando);
      elementos.push(construcoes.length
        ? criarSecao("Construir", construcoes)
        : criarNota("Nenhuma construção liberada ainda. Avance na árvore de habilidades."));
    }
  }

  if (elementos.length === 0) {
    elementos.push(criarNota("Não há nada para fazer neste bloco."));
  }
  elLista.append(...elementos);
}
