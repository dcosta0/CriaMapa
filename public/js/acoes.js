/**
 * acoes.js — Painel de ações do bloco onde o jogador está.
 *
 * Cada ação é um botão. Todas as ações do bloco aparecem, mas as que o jogador ainda
 * não consegue fazer ficam apagadas, com o motivo (falta ferramenta ou material);
 * clicar nelas só mostra esse motivo.
 *
 * Seções do painel:
 *   • Coleta     — ações de ACOES_COLETA (dependem do bioma e do "Neste bloco"); podem esgotar o objeto
 *   • Colocar    — construções fabricadas (inventário) em blocos onde o terreno permite
 *   • Fabricar   — na casa: ferramentas e construções (liberadas na árvore E pelo nível da casa)
 *   • Estrutura  — em construção própria: melhorar e destruir
 *
 * Organização do arquivo:
 *   1. Callback  2. Coleta  3. Botões e seções  4. Painel completo
 */

import { ITENS, CONSTRUCOES, RECEITAS_ITENS, BIOMAS, ACOES_COLETA } from "./config.js";
import { acaoCombinaComBloco, sortearRaro } from "./regras.js";
import { sortearInteiro } from "./util.js";
import { inventarioJogador } from "./inventario.js";
import { obterBlocoAtual, obterMeuId, descreverNesteBloco, avaliarColocacao } from "./jogo.js";
import { receitaLiberada } from "./habilidades.js";
import {
  estaAguardando, formatarItens, melhorar, destruir, fabricar, colocar, solicitarAoServidor,
  receitaDisponivel, receitasDoNivelDaCasa,
  motivoBloqueioColocar, motivoBloqueioMelhorar, motivoBloqueioDestruir, motivoBloqueioFabricar
} from "./construcoes.js";
import { mostrarToast } from "./ui.js";

const elContexto = document.getElementById("acoesContexto");
const elLista = document.getElementById("listaAcoes");
const elLog = document.getElementById("acoesLog");

/* As ações de coleta (ACOES_COLETA) ficam em config.js, junto com a chance de destruir o objeto do bloco. */

/** Função chamada depois de cada coleta bem-sucedida: ({ acao, item, qtd }) => void */
let aoExecutar = () => {};

/** Registra quem deve ser avisado quando o jogador executar uma ação de coleta. */
export function inicializarAcoes(callback) {
  aoExecutar = callback;
}

/* ===================== 2. COLETA (REGRAS E EXECUÇÃO) ===================== */

/** Aplica o ganho da coleta no inventário e avisa os outros módulos. `destruido`: o objeto do bloco sumiu. */
function aplicarColeta(acao, destruido = false) {
  const { item, min, max } = acao.gera;
  const sorteado = sortearInteiro(min, max);
  const sobra = inventarioJogador.adicionar(item, sorteado);
  const coletado = sorteado - sobra;

  if (coletado <= 0) {
    elLog.textContent = "Inventário cheio! Nada coube.";
    mostrarToast("🎒 Inventário cheio!");
  } else {
    const info = ITENS[item];
    elLog.textContent =
      `${acao.icone} ${acao.nome}: +${coletado} ${info.icone} ${info.nome}` +
      (sobra > 0 ? ` (${sobra} não couberam)` : "");
  }

  // Chance de raridade ao quebrar pedra
  if (acao.raro && Math.random() < acao.raro) {
    const raro = sortearRaro();
    if (inventarioJogador.cabe(raro, 1)) {
      inventarioJogador.adicionar(raro, 1);
      mostrarToast(`✨ Você encontrou ${ITENS[raro].icone} ${ITENS[raro].nome}!`);
    }
  }

  if (destruido) {
    mostrarToast(`💨 ${acao.destruicaoTexto ?? "O objeto deste bloco se esgotou e sumiu."}`);
  }
  if (coletado > 0) aoExecutar({ acao, item, qtd: coletado });
}

/** Executa a ação: as que dependem do objeto do bloco passam pelo servidor (ele sorteia a destruição). */
function executarAcao(acao) {
  if (acao.qualquerConteudo) return aplicarColeta(acao);
  if (!inventarioJogador.cabe(acao.gera.item, 1)) {
    elLog.textContent = "Inventário cheio! Nada coube.";
    return mostrarToast("🎒 Inventário cheio!");
  }
  solicitarAoServidor({ tipo: "coletar", acao: acao.id }, (resp) => aplicarColeta(acao, !!resp?.destruido));
}

/** Botão de uma ação de coleta; fica apagado se faltar a ferramenta exigida. */
function criarBotaoDeColeta(acao, aguardando) {
  const info = ITENS[acao.gera.item];
  const faixa = acao.gera.min === acao.gera.max ? `${acao.gera.min}` : `${acao.gera.min}–${acao.gera.max}`;

  let detalhe = `Rende: ${info.icone} ${faixa} ${info.nome}`;
  if (acao.chanceDestruir) detalhe += ` · ${Math.round(acao.chanceDestruir * 100)}% de esgotar o bloco`;
  if (acao.raro) detalhe += ` · ${Math.round(acao.raro * 100)}% de item raro`;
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

/** Botões para COLOCAR construções que o jogador pode ter (só aparecem se o terreno serve). */
function criarBotoesDeColocar(aguardando) {
  return Object.entries(CONSTRUCOES)
    .filter(([tipo, def]) => tipo !== "casa" && (receitaLiberada(tipo) || inventarioJogador.contar(def.item) > 0))
    .filter(([tipo]) => avaliarColocacao(tipo) === null)
    .map(([tipo, def]) => {
      const emPedra = def.nivelEmPedra ? ` · em pedra começa no nível ${def.nivelEmPedra}` : "";
      return criarBotao({
        icone: def.icone, nome: `Colocar ${def.nome}`, descricao: def.descricao,
        detalhe: `Usa 1 ${ITENS[def.item].icone} ${ITENS[def.item].nome} do inventário${emPedra}`,
        motivo: aguardando ? "Aguardando o servidor…" : motivoBloqueioColocar(tipo),
        aoClicar: () => colocar(tipo)
      });
    });
}

/** Botões para fabricar o que está disponível (só na casa): ferramentas e construções. */
function criarBotoesDeFabricar(bloco, aguardando) {
  return Object.entries(RECEITAS_ITENS)
    .filter(([id]) => receitaDisponivel(id))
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

/** Resumo do que a melhoria muda (pontos, armazenamento, produção, receitas da casa). */
function descreverMelhoria(construcao, def) {
  const atual = def.niveis[construcao.nivel - 1];
  const proximo = def.niveis[construcao.nivel];
  if (!proximo) return "Já está no nível máximo.";

  const partes = [`+${proximo.pontos - atual.pontos} pontos`];
  if (proximo.slots) partes.push(`armazenamento ${atual.slots} → ${proximo.slots} espaços`);
  if (proximo.intervaloSeg) {
    partes.push(`produz a cada ${atual.intervaloSeg}s → ${proximo.intervaloSeg}s`);
    partes.push(`item raro ${Math.round(atual.chanceRara * 100)}% → ${Math.round(proximo.chanceRara * 100)}%`);
  }
  if (construcao.tipo === "casa") {
    const novas = receitasDoNivelDaCasa(construcao.nivel + 1).map((id) => ITENS[RECEITAS_ITENS[id].item].nome);
    if (novas.length) partes.push(`Libera: ${novas.join(", ")}`);
  }
  return partes.join(" · ");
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
    descricao: descreverMelhoria(construcao, def),
    detalhe: proximo ? `Custo: ${formatarItens(proximo.custo)}` : `Nível ${construcao.nivel} (máximo)`,
    motivo: aguardando ? "Aguardando o servidor…" : motivoBloqueioMelhorar(bloco),
    aoClicar: melhorar
  }));

  if (def.destruivel) {
    botoes.push(criarBotao({
      icone: "💥", nome: `Destruir ${def.nome}`,
      descricao: "A construção volta ao inventário no nível básico e seus pontos são perdidos.",
      detalhe: `Devolve 1 ${ITENS[def.item].icone} ${ITENS[def.item].nome}` +
        (def.niveis[0].slots ? " (o armazenamento precisa estar vazio)" : ""),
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
  const coleta = ACOES_COLETA
    .filter((acao) => acaoCombinaComBloco(acao, bloco, !!construcao))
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
  } else {
    const colocar = criarBotoesDeColocar(aguardando);
    if (colocar.length) elementos.push(criarSecao("Colocar", colocar));
  }

  if (elementos.length === 0) {
    elementos.push(criarNota("Não há nada para fazer neste bloco."));
  }
  elLista.append(...elementos);
}
