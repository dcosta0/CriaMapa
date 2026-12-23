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

import { ITENS, CONSTRUCOES, RECEITAS_ITENS, BIOMAS, ACOES_COLETA, PESCA_OCEANO } from "./config.js";
import { acaoCombinaComBloco, sortearRaro, chanceDeDestruir } from "./regras.js";
import { sortearInteiro } from "./util.js";
import { inventarioJogador } from "./inventario.js";
import { obterBlocoAtual, obterMeuId, descreverNesteBloco, avaliarColocacao, temOceanoPertoDeMim } from "./jogo.js";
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

/** Guarda `qtd` de `item` no inventário; devolve quanto coube. */
function guardar(item, qtd) {
  return qtd - inventarioJogador.adicionar(item, qtd);
}

/** Aplica o ganho da coleta no inventário e avisa os outros módulos. `destruido`: o objeto do bloco sumiu. */
function aplicarColeta(acao, destruido = false) {
  const { item, min, max } = acao.gera;
  const sorteado = sortearInteiro(min, max);
  const coletado = guardar(item, sorteado);
  const sobra = sorteado - coletado;

  if (coletado <= 0) {
    elLog.textContent = "Inventário cheio! Nada coube.";
    mostrarToast("🎒 Inventário cheio!");
  } else {
    const ganhos = [`+${coletado} ${ITENS[item].icone} ${ITENS[item].nome}`];

    // Itens que sempre vêm junto (ex.: pele ao caçar)
    for (const extra of acao.extras ?? []) {
      const qtd = guardar(extra.item, sortearInteiro(extra.min, extra.max));
      if (qtd > 0) ganhos.push(`+${qtd} ${ITENS[extra.item].icone} ${ITENS[extra.item].nome}`);
    }
    elLog.textContent = `${acao.icone} ${acao.nome}: ${ganhos.join(", ")}` + (sobra > 0 ? ` (${sobra} não couberam)` : "");
  }

  // Surpresas (não anunciadas na interface): raridades e bônus
  if (acao.raro && Math.random() < acao.raro) {
    const raro = sortearRaro();
    if (guardar(raro, 1)) mostrarToast(`✨ Você encontrou ${ITENS[raro].icone} ${ITENS[raro].nome}!`);
  }
  for (const bonus of acao.bonus ?? []) {
    if (Math.random() >= bonus.chance) continue;
    const qtd = guardar(bonus.item, sortearInteiro(bonus.min, bonus.max));
    if (qtd > 0) mostrarToast(`✨ Você encontrou ${qtd} ${ITENS[bonus.item].icone} ${ITENS[bonus.item].nome}!`);
  }

  if (destruido) {
    mostrarToast(`💨 O objeto deste bloco se esgotou e sumiu.`);
  }
  if (coletado > 0 || destruido) aoExecutar({ acao, item, qtd: coletado, destruido });
}

/* ------------------------- Pesca no oceano (sem servidor) ------------------------- */

let pescaLiberadaEm = 0; // instante (ms) em que dá para tentar pescar de novo
let temporizadorPesca = null;

/** Segundos que faltam para poder pescar de novo (0 = já pode). */
function esperaDaPesca() {
  return Math.max(0, Math.ceil((pescaLiberadaEm - Date.now()) / 1000));
}

/** Tenta pescar: a chance de dar certo é baixa e, depois de cada tentativa, há uma espera. */
function pescarNoOceano() {
  if (esperaDaPesca() > 0) return;
  pescaLiberadaEm = Date.now() + PESCA_OCEANO.esperaSeg * 1000;
  clearTimeout(temporizadorPesca);
  temporizadorPesca = setTimeout(atualizarAcoes, PESCA_OCEANO.esperaSeg * 1000 + 50);

  if (Math.random() < PESCA_OCEANO.chanceSucesso) {
    aplicarColeta(PESCA_OCEANO);
  } else {
    elLog.textContent = `${PESCA_OCEANO.icone} Nada mordeu a isca desta vez.`;
  }
  atualizarAcoes();
}

/** Botão de pescar no oceano (aparece quando há oceano a 1 bloco de distância). */
function criarBotaoDePescaOceano() {
  const info = ITENS[PESCA_OCEANO.gera.item];
  const ferramenta = ITENS[PESCA_OCEANO.requer];
  const espera = esperaDaPesca();

  let motivo = null;
  if (inventarioJogador.contar(PESCA_OCEANO.requer) === 0) {
    motivo = `Requer ${ferramenta.icone} ${ferramenta.nome} no inventário.`;
  } else if (espera > 0) {
    motivo = `Aguarde ${espera}s para tentar de novo.`;
  }

  return criarBotao({
    icone: PESCA_OCEANO.icone, nome: PESCA_OCEANO.nome, descricao: PESCA_OCEANO.descricao,
    detalhe: `Rende: ${info.icone} ${PESCA_OCEANO.gera.min}–${PESCA_OCEANO.gera.max} ${info.nome} · ` +
      `${Math.round(PESCA_OCEANO.chanceSucesso * 100)}% de chance · Requer: ${ferramenta.icone} ${ferramenta.nome}`,
    motivo,
    aoClicar: pescarNoOceano
  });
}

/** Zera a espera da pesca (ao entrar/sair de uma partida). */
export function reiniciarPesca() {
  pescaLiberadaEm = 0;
  clearTimeout(temporizadorPesca);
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
function criarBotaoDeColeta(acao, aguardando, bioma) {
  const info = ITENS[acao.gera.item];
  const faixa = acao.gera.min === acao.gera.max ? `${acao.gera.min}` : `${acao.gera.min}–${acao.gera.max}`;

  let detalhe = `Rende: ${info.icone} ${faixa} ${info.nome}`;
  for (const extra of acao.extras ?? []) {
    const f = extra.min === extra.max ? `${extra.min}` : `${extra.min}–${extra.max}`;
    detalhe += `, ${ITENS[extra.item].icone} ${f} ${ITENS[extra.item].nome}`;
  }
  const chanceEsgotar = chanceDeDestruir(acao, bioma);
  if (chanceEsgotar) detalhe += ` · ${Math.round(chanceEsgotar * 100)}% de esgotar o bloco`;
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
 * Atalhos: cada botão criado para o painel também entra nesta lista, e a lista vira a
 * barra de atalhos ao lado do mapa (só o emoji, mesma ação).
 */
let atalhosDoBloco = [];
const elAtalhos = document.getElementById("atalhos");

function renderizarAtalhos() {
  const botoes = atalhosDoBloco.map(({ icone, nome, motivo, aoClicar }) => {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.classList.add("atalho");
    botao.textContent = icone;
    botao.setAttribute("aria-label", nome); // só para leitores de tela; nada aparece escrito
    if (motivo) {
      botao.classList.add("bloqueada");
      botao.setAttribute("aria-disabled", "true");
    }
    botao.addEventListener("click", () => (motivo ? mostrarToast(`🔒 ${motivo}`) : aoClicar()));
    return botao;
  });
  elAtalhos.replaceChildren(...botoes);
  elAtalhos.hidden = botoes.length === 0;
}

/**
 * Cria um botão de ação. Com `motivo`, o botão fica apagado e clicar só mostra o motivo.
 * `detalhe`: linha com o custo/rendimento.
 */
function criarBotao({ icone, nome, descricao, detalhe, motivo, aoClicar, iconeAtalho = icone }) {
  atalhosDoBloco.push({ icone: iconeAtalho, nome, motivo, aoClicar });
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
    .filter(([tipo, def]) => tipo !== "casa" && !def.somenteNatural && (receitaLiberada(tipo) || inventarioJogador.contar(def.item) > 0))
    .filter(([tipo]) => avaliarColocacao(tipo) === null)
    .map(([tipo, def]) => {
      const emPedra =
        (def.nivelEmPedra ? ` · em pedra começa no nível ${def.nivelEmPedra}` : "") +
        Object.entries(def.nivelEmBioma ?? {}).map(([b, n]) => ` · em ${BIOMAS[b].nome.toLowerCase()} começa no nível ${n}`).join("");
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
    if (proximo.chanceRara) partes.push(`item raro ${Math.round(atual.chanceRara * 100)}% → ${Math.round(proximo.chanceRara * 100)}%`);
  }
  if (construcao.tipo === "casa") {
    const novas = receitasDoNivelDaCasa(construcao.nivel + 1).map((id) => ITENS[RECEITAS_ITENS[id].item].nome);
    if (novas.length) partes.push(`Libera: ${novas.join(", ")}`);
  }
  return partes.join(" · ");
}

/** Texto "8 🍖 Carne" para uma parte da troca. */
function formatarParteDaTroca({ item, qtd }) {
  return `${qtd} ${ITENS[item].icone} ${ITENS[item].nome}`;
}

/** As trocas do mercador (qualquer jogador pode usar; cada troca tem um número limitado de usos). */
function criarSecaoDoMercador(construcao, aguardando) {
  const botoes = construcao.trocas.map((troca, indice) => {
    const falta = inventarioJogador.contar(troca.da.item) < troca.da.qtd;

    let motivo = null;
    if (aguardando) motivo = "Aguardando o servidor…";
    else if (troca.restantes <= 0) motivo = "Esta troca se esgotou.";
    else if (falta) motivo = `Faltam ${troca.da.qtd - inventarioJogador.contar(troca.da.item)} ${ITENS[troca.da.item].icone} ${ITENS[troca.da.item].nome}.`;

    return criarBotao({
      icone: "🔁", iconeAtalho: `${ITENS[troca.da.item].icone}→${ITENS[troca.recebe.item].icone}`,
      nome: `Dar ${formatarParteDaTroca(troca.da)}`, descricao: `Receber ${formatarParteDaTroca(troca.recebe)}`,
      detalhe: `Restam ${troca.restantes} trocas (para todos os jogadores)`,
      motivo,
      aoClicar: () => {
        if (!inventarioJogador.cabe(troca.recebe.item, troca.recebe.qtd)) {
          return mostrarToast("🎒 Inventário sem espaço para receber.");
        }

        solicitarAoServidor({ tipo: "trocar", indice }, (resp) => {
          inventarioJogador.remover(resp.da.item, resp.da.qtd);
          const sobra = inventarioJogador.adicionar(resp.recebe.item, resp.recebe.qtd);
          mostrarToast(`🔁 Troca feita: ${formatarParteDaTroca(resp.da)} → ${formatarParteDaTroca(resp.recebe)}` + (sobra ? ` (${sobra} não couberam)` : ""));
        });
      }
    });
  });
  return criarSecao("🧙 Mercador", botoes);
}

/** Itens guardados em uma estrutura natural: qualquer jogador pode pegar. */
function criarSecaoDeTesouro(construcao, aguardando) {
  const def = CONSTRUCOES[construcao.tipo];
  const botoes = construcao.slots.map((slot, indice) => {
    if (!slot) return null;
    const info = ITENS[slot.item];
    return criarBotao({
      icone: info.icone, nome: `Pegar ${slot.qtd} ${info.nome}`, descricao: `Está guardado neste ${def.nome.toLowerCase()} antigo.`,
      detalhe: "Qualquer jogador pode pegar.",
      motivo: aguardando
        ? "Aguardando o servidor…"
        : inventarioJogador.cabe(slot.item, slot.qtd) ? null : "Inventário sem espaço para isso.",
      aoClicar: () => solicitarAoServidor({ tipo: "pegar_natural", indice }, (resp) => {
        inventarioJogador.adicionar(resp.item, resp.qtd);
        mostrarToast(`🎁 Você pegou ${resp.qtd} ${ITENS[resp.item].icone} ${ITENS[resp.item].nome}.`);
      })
    });
  }).filter(Boolean);

  return botoes.length
    ? criarSecao(`${def.icone} ${def.nome} antigo (sem dono)`, botoes)
    : criarNota(`${def.nome} antigo: já foi saqueado.`);
}

/** Botões de melhorar (e destruir, se permitido) a construção própria do bloco. */
function criarBotoesDeEstrutura(bloco, aguardando) {
  const construcao = bloco.construcao;
  const def = CONSTRUCOES[construcao.tipo];
  const proximo = def.niveis[construcao.nivel];
  const botoes = [];

  if (!def.semMelhoria) botoes.push(criarBotao({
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
        (def.niveis[0].slots || def.refinaria ? " (precisa estar vazia de itens)" : ""),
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
  atalhosDoBloco = [];

  if (!bloco) {
    renderizarAtalhos();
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
    .map((acao) => criarBotaoDeColeta(acao, aguardando, bloco.bioma));
  if (temOceanoPertoDeMim(PESCA_OCEANO.raio)) coleta.push(criarBotaoDePescaOceano());
  if (coleta.length) elementos.push(criarSecao("Coleta", coleta));

  if (construcao?.natural) {
    elementos.push(construcao.trocas ? criarSecaoDoMercador(construcao, aguardando) : criarSecaoDeTesouro(construcao, aguardando));
  } else if (construcao && !ehMinha) {
    const compartilhado = CONSTRUCOES[construcao.tipo].compartilhado;
    elementos.push(criarNota(
      compartilhado
        ? `${CONSTRUCOES[construcao.tipo].nome} de ${construcao.donoNome}: todos podem guardar e retirar itens; só o dono melhora ou destrói.`
        : `${CONSTRUCOES[construcao.tipo].nome} de ${construcao.donoNome}: só o dono pode usar.`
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
  renderizarAtalhos();
}
