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

import {
  ITENS, CONSTRUCOES, RECEITAS_ITENS, BIOMAS, ACOES_COLETA, PESCA_OCEANO, SAQUE, GUERREIROS, EXPLORADORES,
  RECEITAS_BAZAR, RECEITAS_OFICINA, MAX_DECORACOES_POR_BLOCO, MAX_POR_SLOT, MUROS
} from "./config.js";
import { acaoCombinaComBloco, sortearRaro, chanceDeDestruir, temMelhoria, opcoesDeMuro } from "./regras.js";
import { sortearInteiro } from "./util.js";
import { inventarioJogador, obterArmazenamento } from "./inventario.js";
import {
  obterBlocoAtual, obterMeuId, obterConstrucoes, obterMinhaCasa, obterDecoracoes, descreverNesteBloco, avaliarColocacao, temOceanoPertoDeMim, obterConstrucaoPorId, obterDesafios, leitorDoMundo
} from "./jogo.js";
import { receitaLiberada, missaoNatalDisponivel, registrarArvoreDecorada } from "./habilidades.js";
import {
  estaAguardando, formatarItens, melhorar, destruir, fabricar, colocar, solicitarAoServidor,
  receitaDisponivel, receitasDoNivelDaCasa, criarServico, motivoBloqueioServico,
<<<<<<< HEAD
  motivoBloqueioColocar, motivoBloqueioMelhorar, motivoBloqueioDestruir, motivoBloqueioFabricar,
  comprarMelhoria, motivoBloqueioMelhoria, alternarExtensao, motivoBloqueioConserto, consertarConstrucaoDoBloco
} from "./construcoes.js";
import { abrirEscrita, atualizarPainelDeCarta } from "./correio.js";
import { definirDestino, descreverDestino, descreverViagem } from "./transporte.js";
=======
  motivoBloqueioColocar, motivoBloqueioMelhorar, motivoBloqueioDestruir, motivoBloqueioFabricar
} from "./construcoes.js";
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
import { alvosPossiveis, distanciaAte, iniciarMissao, saqueEmAndamento, descreverMissao, MISSOES } from "./saque.js";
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

function renderizarAtalhos(jogoAtivo) {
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

  // Sem ações: um atalho vazio que não faz nada mantém a barra do mesmo tamanho (o layout não fica pulando)
  if (botoes.length === 0 && jogoAtivo) {
    const vazio = document.createElement("button");
    vazio.type = "button";
    vazio.classList.add("atalho", "vazio");
    vazio.setAttribute("aria-hidden", "true");
    vazio.tabIndex = -1;
    botoes.push(vazio);
  }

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
function criarBotoesDeFabricar(bloco, aguardando, soNivel1DaCasa = false) {
  return Object.entries(RECEITAS_ITENS)
    // Na oficina só valem as receitas que a casa nível 1 já faz (e que a árvore de habilidades liberou)
    .filter(([id, receita]) => soNivel1DaCasa ? receitaLiberada(id) && (receita.nivelCasa ?? 1) === 1 : receitaDisponivel(id))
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

/** Árvore natalina: cada jogador pega UM presente (item aleatório, 1 a 5 unidades). */
function criarSecaoDaArvoreNatalina(construcao, aguardando) {
  if (construcao.pegaram?.includes(obterMeuId())) return criarNota("🎄 Árvore natalina: você já pegou o seu presente.");

  const botao = criarBotao({
    icone: "🎁", nome: "Pegar presente",
    descricao: "Um item aleatório, de 1 a 5 unidades.",
    detalhe: "Cada jogador pode pegar um presente por árvore.",
    motivo: aguardando
      ? "Aguardando o servidor…"
      : inventarioJogador.slots.length >= inventarioJogador.capacidade ? "Libere um espaço no inventário." : null,
    aoClicar: () => solicitarAoServidor({ tipo: "pegar_presente" }, (resp) => {
      inventarioJogador.adicionar(resp.item, resp.qtd);
      mostrarToast(`🎁 Você ganhou ${resp.qtd} ${ITENS[resp.item].icone} ${ITENS[resp.item].nome}!`);
    })
  });
  return criarSecao("🎄 Árvore natalina", [botao]);
}

/* ============================ BAZAR E DECORAÇÕES ============================ */

/** Motivo de uma receita do bazar não poder ser fabricada agora (ou null). O material sai só do inventário. */
function motivoBloqueioBazar(id, aguardando) {
<<<<<<< HEAD
  return motivoBloqueioReceita(RECEITAS_BAZAR[id], aguardando);
}

/** Motivo de uma receita de construção "só com inventário" (bazar, oficina) não poder ser fabricada (ou null). */
function motivoBloqueioReceita(receita, aguardando) {
  if (aguardando) return "Aguardando o servidor…";
  if (receita.unico && inventarioJogador.contarReal(receita.item) > 0) return "Você já possui este item.";
=======
  const receita = RECEITAS_BAZAR[id];
  if (aguardando) return "Aguardando o servidor…";
  if (receita.unico && inventarioJogador.contar(receita.item) > 0) return "Você já possui este item.";
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  const falta = faltaNoInventario(receita.custo);
  if (falta) return falta;
  // Depois de pagar o custo, o item novo precisa caber (o custo pode liberar espaço)
  const copia = inventarioJogador.slots.map((s) => ({ ...s }));
  const sobra = Object.entries(receita.custo).every(([item, qtd]) => {
    let resto = qtd;
    for (let i = copia.length - 1; i >= 0 && resto > 0; i--) {
      if (copia[i].item !== item) continue;
      const tira = Math.min(copia[i].qtd, resto);
      copia[i].qtd -= tira;
      resto -= tira;
    }
    return resto === 0;
  });
  const ocupados = copia.filter((s) => s.qtd > 0).length;
  const temPilha = copia.some((s) => s.item === receita.item && s.qtd > 0 && s.qtd < MAX_POR_SLOT);
  if (sobra && !temPilha && ocupados >= inventarioJogador.capacidade) return "Libere um espaço no inventário.";
  return null;
}

/** Fabrica 1 item do bazar pagando o custo com o inventário. */
function fabricarNoBazar(id) {
<<<<<<< HEAD
  fabricarDaReceita(RECEITAS_BAZAR[id]);
}

/** Fabrica 1 item de uma receita (bazar ou oficina) pagando o custo com o inventário. */
function fabricarDaReceita(receita) {
  if (motivoBloqueioReceita(receita, false)) return;
=======
  const receita = RECEITAS_BAZAR[id];
  if (motivoBloqueioBazar(id, false)) return;
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  pagarMissao(receita.custo);
  inventarioJogador.adicionar(receita.item, 1);
  mostrarToast(`🔨 ${ITENS[receita.item].nome} fabricado!`);
}

/** Torre: uma ação por torre sua alcançável em linha reta (muros entre as duas). */
function criarSecaoDaTorre(torre, aguardando) {
  const minhas = obterConstrucoes(obterMeuId()).filter((c) => c.tipo === "torre");
  const opcoes = opcoesDeMuro(torre, minhas, leitorDoMundo());
  if (!opcoes.length) {
    return criarSecao("🗼 Torre", [criarNota("Nenhuma outra torre sua em linha reta com o caminho livre (sem oceano, construções ou muros no meio, e com pelo menos 1 bloco entre elas).")]);
  }
  const botoes = opcoes.map((op) => criarBotao({
    icone: MUROS.icone, nome: `Construir muros até a torre em (${op.alvo.x}, ${op.alvo.y})`,
    descricao: `${op.qtd} ${op.qtd === 1 ? "muro" : "muros"} (${op.distancia} blocos de distância)`,
    detalhe: `Custo: ${formatarItens(op.custo)}`,
    motivo: aguardando ? "Aguardando o servidor…" : faltaNoInventario(op.custo),
    aoClicar: () => {
      if (faltaNoInventario(op.custo)) return;
      solicitarAoServidor({ tipo: "construir_muros", alvo: op.alvo.id }, (resp) => {
        pagarMissao(resp.custo ?? op.custo);
        mostrarToast(`🧱 ${resp.qtd ?? op.qtd} muros construídos até a torre em (${op.alvo.x}, ${op.alvo.y}).`);
      });
    }
  }));
  return criarSecao("🗼 Torre", botoes);
}

/** Mercado de desafios: uma ação por desafio (os mesmos para todos os jogadores). */
function criarSecaoDoMercadoDeDesafios(aguardando) {
  const botoes = obterDesafios().map((desafio, i) => criarBotao({
    icone: "🎯", nome: `Desafio ${i + 1}: +${desafio.pontos} pontos`,
    descricao: `Entregue: ${formatarItens(Object.fromEntries(desafio.pedidos.map((p) => [p.item, p.qtd])))}`,
    detalhe: `Recebe: ${desafio.pontos} pontos + ${formatarItens(Object.fromEntries(desafio.recompensa.map((p) => [p.item, p.qtd])))}`,
    motivo: aguardando ? "Aguardando o servidor…" : faltaNoInventario(Object.fromEntries(desafio.pedidos.map((p) => [p.item, p.qtd]))),
    aoClicar: () => entregarDesafio(desafio)
  }));
  return criarSecao("🎯 Mercado de desafios", botoes);
}

/** Entrega os itens de um desafio: o servidor paga os pontos; aqui saem os itens pedidos e entra a recompensa. */
function entregarDesafio(desafio) {
  const custo = Object.fromEntries(desafio.pedidos.map((p) => [p.item, p.qtd]));
  if (faltaNoInventario(custo)) return;
  solicitarAoServidor({ tipo: "desafio_entregar", id: desafio.id }, (resp) => {
    pagarMissao(custo);
    const sobras = [];
    for (const { item, qtd } of resp.recompensa ?? desafio.recompensa) {
      const resto = inventarioJogador.adicionar(item, qtd);
      if (resto > 0) sobras.push([item, resto]);
    }
    // o que não coube no inventário vai para a casa
    const casa = obterMinhaCasa();
    const armazem = casa && obterArmazenamento(casa.id);
    const perdidos = sobras.filter(([item, resto]) => !armazem || armazem.adicionar(item, resto) > 0);
    mostrarToast(`🎯 Desafio concluído! +${resp.pontos} pontos e ${formatarItens(Object.fromEntries(desafio.recompensa.map((p) => [p.item, p.qtd])))}` +
      (sobras.length ? " (o que não coube no inventário foi para a casa)" : "") +
      (perdidos.length ? " — parte da recompensa se perdeu por falta de espaço!" : ""));
  });
}

/** Ação do correio: abre o painel de escrita de cartas (que só existe em pé no próprio correio). */
function criarSecaoDoCorreio() {
  return criarSecao("📮 Correio", [criarBotao({
    icone: "✉️", nome: "Escrever carta",
    descricao: "Escreva uma mensagem e entregue na casa de outro jogador.",
    detalhe: "Se a casa dele estiver cheia, a carta volta para o seu correio.",
    motivo: null,
    aoClicar: () => abrirEscrita()
  })]);
}

=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
/** Ações do bazar do jogador: fabricar decorações e itens úteis. */
function criarSecaoDoBazar(aguardando) {
  const botoes = Object.entries(RECEITAS_BAZAR).map(([id, receita]) => {
    const item = ITENS[receita.item];
    return criarBotao({
      icone: item.icone, nome: `Fabricar ${item.nome}`,
      descricao: receita.descricao,
      detalhe: `${receita.tipo === "decoracao" ? "Decoração" : "Item útil"} · Custo: ${formatarItens(receita.custo)}`,
      motivo: motivoBloqueioBazar(id, aguardando),
      aoClicar: () => fabricarNoBazar(id)
    });
  });
  return criarSecao("🏪 Bazar", botoes);
}

<<<<<<< HEAD
/**
 * Ações da oficina: no nível 1, as mesmas receitas da casa nível 1; no nível 2, também as de
 * RECEITAS_OFICINA. O material sai só do inventário (a oficina não guarda itens).
 */
function criarSecoesDaOficina(construcao, bloco, aguardando) {
  const secoes = [criarSecao("🔧 Oficina", criarBotoesDeFabricar(bloco, aguardando, true))];
  if (construcao.nivel >= 2) {
    secoes.push(criarSecao("🔧 Oficina nível 2", Object.values(RECEITAS_OFICINA).map((receita) => {
      const item = ITENS[receita.item];
      return criarBotao({
        icone: item.icone, nome: `Fabricar ${item.nome}`, descricao: receita.descricao,
        detalhe: `Custo: ${formatarItens(receita.custo)}`,
        motivo: motivoBloqueioReceita(receita, aguardando),
        aoClicar: () => fabricarDaReceita(receita)
      });
    })));
  } else {
    secoes.push(criarNota("Melhore a oficina para o nível 2 para fabricar montaria, engrenagem, cadeado e wi-fi."));
  }
  return secoes;
}

=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
/** Decorações em qualquer bloco: colocar as do inventário e coletar as que já estão no bloco. */
function criarSecoesDeDecoracao(bloco, aguardando) {
  const secoes = [];
  const naBloco = obterDecoracoes(bloco.x, bloco.y);

  const doInventario = [...new Set(inventarioJogador.slots.map((s) => s.item))].filter((item) => ITENS[item].decoracao);
  if (doInventario.length) {
    secoes.push(criarSecao("Decorar", doInventario.map((item) => criarBotao({
      icone: ITENS[item].icone, iconeAtalho: `📍${ITENS[item].icone}`,
      nome: `Decorar com ${ITENS[item].nome}`,
      descricao: "Aparece no canto do bloco para todos os jogadores. Só enfeita.",
      detalhe: `Usa 1 ${ITENS[item].icone} ${ITENS[item].nome} do inventário · ${naBloco.length}/${MAX_DECORACOES_POR_BLOCO} neste bloco`,
      motivo: aguardando ? "Aguardando o servidor…"
        : naBloco.length >= MAX_DECORACOES_POR_BLOCO ? `Este bloco já tem ${MAX_DECORACOES_POR_BLOCO} decorações.` : null,
      aoClicar: () => {
        const natal = bloco.construcao?.tipo === "arvore_natalina" && item === "presente" && missaoNatalDisponivel();
        solicitarAoServidor({ tipo: "decorar", item, ...(natal && { missaoNatal: true }) }, (resp) => {
          inventarioJogador.remover(item, 1);
          if (resp.felizNatal) registrarArvoreDecorada(); // conclui "Feliz Natal" (+5 pontos pagos pelo servidor)
        });
      }
    }))));
  }

  if (naBloco.length) {
    secoes.push(criarSecao("Decorações neste bloco", naBloco.map((item, indice) => criarBotao({
      icone: ITENS[item].icone, iconeAtalho: `🧺${ITENS[item].icone}`,
      nome: `Coletar ${ITENS[item].nome}`,
      descricao: "Qualquer jogador pode coletar as decorações do bloco, mesmo as dos outros.",
      detalhe: "Volta para o seu inventário",
      motivo: aguardando ? "Aguardando o servidor…"
        : !inventarioJogador.cabe(item, 1) ? "Libere um espaço no inventário." : null,
      aoClicar: () => solicitarAoServidor({ tipo: "coletar_decoracao", indice, item }, () => {
        inventarioJogador.adicionar(item, 1);
      })
    }))));
  }
  return secoes;
}

/** Botões de melhorar (e destruir, se permitido) a construção própria do bloco. */
function criarBotoesDeEstrutura(bloco, aguardando) {
  const construcao = bloco.construcao;
  const def = CONSTRUCOES[construcao.tipo];
  const proximo = def.niveis[construcao.nivel];
  const botoes = [];

  // Subir de nível (só quando a construção tem mais de um nível)
  if (!def.semMelhoria && def.niveis.length > 1) botoes.push(criarBotao({
    icone: "⬆️",
    nome: proximo ? `${def.nomeNivel ?? "Melhorar"} (nível ${construcao.nivel + 1})` : (def.nomeNivel ?? "Melhorar"),
    descricao: descreverMelhoria(construcao, def),
    detalhe: proximo ? `Custo: ${formatarItens(proximo.custo)}` : `Nível ${construcao.nivel} (máximo)`,
    motivo: aguardando ? "Aguardando o servidor…" : motivoBloqueioMelhorar(bloco),
    aoClicar: melhorar
  }));

  if (def.destruivel) {
    botoes.push(criarBotao({
      icone: "💥", nome: `Destruir ${def.nome}`,
      descricao: "A construção volta ao inventário sem melhorias e seus pontos são perdidos.",
      detalhe: `Devolve 1 ${ITENS[def.item].icone} ${ITENS[def.item].nome}` +
        (def.niveis[0].slots || def.refinaria || def.melhorias?.some((m) => m.slots) ? " (precisa estar vazia de itens)" : ""),
      motivo: aguardando ? "Aguardando o servidor…" : motivoBloqueioDestruir(bloco),
      aoClicar: destruir
    }));
  }

  return botoes;
}

<<<<<<< HEAD
/**
 * Melhorias INDEPENDENTES da construção (CONSTRUCOES.<tipo>.melhorias): cada uma é comprada uma vez e dá pontos.
 * Também traz os controles das já compradas (ligar/desligar a extensão do armazém, trocar o destino da fazenda).
 */
function criarBotoesDeMelhorias(bloco, aguardando) {
  const construcao = bloco.construcao;
  const def = CONSTRUCOES[construcao.tipo];
  const botoes = [];

  for (const melhoria of def.melhorias ?? []) {
    const comprada = temMelhoria(construcao, melhoria.id);
    const bloqueio = aguardando ? "Aguardando o servidor…" : motivoBloqueioMelhoria(bloco, melhoria);

    botoes.push(criarBotao({
      icone: melhoria.icone, nome: comprada ? `${melhoria.nome} ✔` : melhoria.nome,
      descricao: melhoria.descricao + ` (+${melhoria.pontos} pontos)`,
      detalhe: comprada ? "Já adicionada" : `Custo: ${formatarItens(melhoria.custo)}`,
      motivo: comprada ? "Já adicionada." : bloqueio,
      aoClicar: () => {
        if (!melhoria.destino) return comprarMelhoria(melhoria); // "Destino inteligente" pergunta o destino antes de cobrar
        menuDeDestino = { fazenda: construcao.id, melhoria };
        atualizarAcoes();
      }
    }));

    if (comprada && melhoria.id === "extensao") {
      const ligada = !!construcao.extensaoAtiva;
      botoes.push(criarBotao({
        icone: ligada ? "🔌" : "📡", nome: ligada ? "Desligar extensão inteligente" : "Ligar extensão inteligente",
        descricao: ligada ? "O conteúdo deste armazém aparece no seu inventário." : "O conteúdo deste armazém não aparece no inventário.",
        detalhe: `Agora: ${ligada ? "ligada" : "desligada"}`,
        motivo: aguardando ? "Aguardando o servidor…" : null,
        aoClicar: () => alternarExtensao(!ligada)
      }));
    }
    if (comprada && melhoria.destino) {
      botoes.push(criarBotao({
        icone: "🧭", nome: "Trocar destino",
        descricao: "Escolha para onde a montaria leva os itens da fazenda.",
        detalhe: `Destino atual: ${descreverDestino(construcao.id)}`,
        motivo: null,
        aoClicar: () => { menuDeDestino = { fazenda: construcao.id, melhoria: null }; atualizarAcoes(); }
      }));
    }
  }
  return botoes;
}

=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
/* ======================= ACAMPAMENTO E SUAS MISSÕES ======================= */

/** Menu de alvos aberto: { acampamento: id, tipo: "saqueadores" | "guerreiros" } (null = menu normal). */
let menuDeAlvos = null;

<<<<<<< HEAD
/** Menu de destino da fazenda aberto: { fazenda: id, melhoria } (melhoria null = só trocar o destino). */
let menuDeDestino = null;

/** Fecha os menus de alvos e de destino (ao sair da partida). */
export function cancelarModoSaque() {
  menuDeAlvos = null;
  menuDeDestino = null;
=======
/** Fecha o menu de alvos (ao sair da partida). */
export function cancelarModoSaque() {
  menuDeAlvos = null;
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
}

/** O que falta no inventário do jogador para pagar `custo` (texto) ou null se dá para pagar. */
function faltaNoInventario(custo) {
  const falta = Object.entries(custo)
    .map(([item, qtd]) => ({ item, qtd: qtd - inventarioJogador.contar(item) }))
    .filter((f) => f.qtd > 0);
  if (falta.length === 0) return null;
  return `Faltam: ${falta.map((f) => `${f.qtd} ${ITENS[f.item].icone} ${ITENS[f.item].nome}`).join(", ")}`;
}

/** Cobra o custo de uma missão do inventário do jogador. */
function pagarMissao(custo) {
  for (const [item, qtd] of Object.entries(custo)) inventarioJogador.remover(item, qtd);
}

/** Motivo de uma missão não poder sair agora (ou null). */
function motivoDaMissao(tipo, acampamento, aguardando) {
  if (aguardando) return "Aguardando o servidor…";
  if (saqueEmAndamento(acampamento.id)) return "Os bonecos do acampamento ainda estão em missão.";
  return faltaNoInventario(MISSOES[tipo].custo);
}

/** Ações do acampamento do jogador: criar serviço (2 opções) e as 3 missões. */
function criarSecoesDoAcampamento(acampamento, bloco, aguardando) {
  const def = CONSTRUCOES.acampamento;
  const servico = ITENS.servico;

  const opcoes = def.acampamento.servicos.map(({ custo }) => {
    const primeiro = ITENS[Object.keys(custo)[0]];
    return criarBotao({
      icone: servico.icone, iconeAtalho: `${primeiro.icone}→${servico.icone}`,
      nome: `Criar serviço (${formatarItens(custo)})`,
      descricao: "Serviços pagam as missões do acampamento.",
      detalhe: `Custo: ${formatarItens(custo)} · rende 1 ${servico.icone} ${servico.nome}`,
      motivo: aguardando ? "Aguardando o servidor…" : motivoBloqueioServico(custo, bloco),
      aoClicar: () => criarServico(custo)
    });
  });

  const abrirMenu = (tipo) => () => { menuDeAlvos = { acampamento: acampamento.id, tipo }; atualizarAcoes(); };

  const saqueadores = criarBotao({
    icone: MISSOES.saqueadores.icone, nome: "Saqueadores",
    descricao: "Envie saqueadores para roubar itens de construções de outros jogadores.",
    detalhe: `Custo: ${formatarItens(SAQUE.custo)} · ${Math.round(SAQUE.chanceSucesso * 100)}% de sucesso · até ${SAQUE.maxUnidades} itens aleatórios`,
    motivo: motivoDaMissao("saqueadores", acampamento, aguardando),
    aoClicar: abrirMenu("saqueadores")
  });

  const guerreiros = criarBotao({
    icone: MISSOES.guerreiros.icone, nome: "Guerreiros",
    descricao: "Envie guerreiros para destruir uma construção de outro jogador (os itens dela se perdem).",
    detalhe: `Custo: ${formatarItens(GUERREIROS.custo)} · ${Math.round(GUERREIROS.chanceSucesso * 100)}% de sucesso`,
    motivo: motivoDaMissao("guerreiros", acampamento, aguardando),
    aoClicar: abrirMenu("guerreiros")
  });

  const exploradores = criarBotao({
    icone: MISSOES.exploradores.icone, nome: "Exploradores",
    descricao: "Eles percorrem os arredores do acampamento (3x3 até 6x6), coletam e removem pedras, árvores e animais.",
    detalhe: `Custo: ${formatarItens(EXPLORADORES.custo)} · voltam ao juntar ${EXPLORADORES.limiteUnidades} itens`,
    motivo: motivoDaMissao("exploradores", acampamento, aguardando),
    aoClicar: () => {
      pagarMissao(EXPLORADORES.custo);
      iniciarMissao("exploradores", acampamento);
      mostrarToast(`${MISSOES.exploradores.icone} Os exploradores partiram!`);
    }
  });

  const secoes = [criarSecao("Serviço", opcoes), criarSecao("Missões", [saqueadores, guerreiros, exploradores])];
  const andamento = descreverMissao(acampamento.id);
  if (andamento) secoes.push(criarNota(andamento));
  return secoes;
}

<<<<<<< HEAD
/**
 * Menu de destino da "Destino inteligente": cancelar, a própria casa ou um armazém do jogador.
 * Se `melhoria` existe, escolher o destino também COMPRA a melhoria (cancelar não gasta nada).
 */
function criarSecaoDeDestino(fazenda, melhoria, aguardando) {
  const escolher = (destino) => () => {
    menuDeDestino = null;
    if (melhoria) comprarMelhoria(melhoria, () => definirDestino(fazenda.id, destino));
    else { definirDestino(fazenda.id, destino); mostrarToast(`🐎 Destino: ${descreverDestino(fazenda.id)}.`); }
    atualizarAcoes();
  };

  const cancelar = criarBotao({
    icone: "✖️", nome: "Cancelar", descricao: melhoria ? "Não compra a melhoria." : "Mantém o destino atual.",
    detalhe: "Nada é gasto.", motivo: null,
    aoClicar: () => { menuDeDestino = null; atualizarAcoes(); }
  });

  const casa = obterMinhaCasa();
  const bloqueio = melhoria && !aguardando ? motivoBloqueioMelhoria({ construcao: fazenda }, melhoria) : (aguardando ? "Aguardando o servidor…" : null);
  const opcoes = [];
  if (casa) {
    opcoes.push(criarBotao({
      icone: CONSTRUCOES.casa.icone, iconeAtalho: `🐎${CONSTRUCOES.casa.icone}`, nome: "Enviar para a casa",
      descricao: `Bloco (${casa.x}, ${casa.y})`, detalhe: melhoria ? `Custo: ${formatarItens(melhoria.custo)}` : "Sem custo",
      motivo: bloqueio, aoClicar: escolher({ tipo: "casa" })
    }));
  }
  for (const armazem of obterConstrucoes(obterMeuId()).filter((c) => c.tipo === "bau")) {
    opcoes.push(criarBotao({
      icone: CONSTRUCOES.bau.icone, iconeAtalho: `🐎${CONSTRUCOES.bau.icone}`, nome: `Enviar para o armazém (${armazem.x}, ${armazem.y})`,
      descricao: "Um armazém seu.", detalhe: melhoria ? `Custo: ${formatarItens(melhoria.custo)}` : "Sem custo",
      motivo: bloqueio, aoClicar: escolher({ tipo: "armazem", id: armazem.id })
    }));
  }
  return [criarSecao("Destino inteligente — escolha o destino", [cancelar, ...opcoes])];
}

=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
/** Menu de alvos: só "Cancelar" e uma ação para cada construção que a missão pode atingir. */
function criarSecaoDeAlvos(acampamento, tipo, aguardando) {
  const { nome, icone, custo } = MISSOES[tipo];
  const verbo = tipo === "guerreiros" ? "Atacar" : "Saquear";

  const cancelar = criarBotao({
    icone: "✖️", nome: "Cancelar", descricao: "Volta às ações do acampamento.", detalhe: "Nada é gasto.",
    motivo: null,
    aoClicar: () => { menuDeAlvos = null; atualizarAcoes(); }
  });

  const alvos = alvosPossiveis(tipo).map((alvo) => {
    const def = CONSTRUCOES[alvo.tipo];
    const distancia = distanciaAte(acampamento, alvo);
    return criarBotao({
      icone: def.icone, iconeAtalho: `${icone}${def.icone}`, nome: `${verbo} ${def.nome} de ${alvo.donoNome}`,
      descricao: `Bloco (${alvo.x}, ${alvo.y}) · ${distancia} ${distancia === 1 ? "bloco" : "blocos"} de distância`,
      detalhe: `Custa ${formatarItens(custo)} · ida e volta: ${distancia * 2 * SAQUE.segPorBloco}s`,
      motivo: aguardando ? "Aguardando o servidor…" : faltaNoInventario(custo),
      aoClicar: () => {
        menuDeAlvos = null;
        if (!obterConstrucaoPorId(alvo.id)) { mostrarToast("⚠️ Esta construção não existe mais."); return atualizarAcoes(); }
<<<<<<< HEAD
        // O servidor confere (inclusive a "Proteção contra roubos") e autoriza a missão antes de partir
        solicitarAoServidor({ tipo: "saque_iniciar", acampamento: acampamento.id, alvo: alvo.id, missao: tipo }, () => {
          pagarMissao(custo);
          iniciarMissao(tipo, acampamento, alvo);
          mostrarToast(`${icone} ${nome} partiram!`);
        });
=======
        pagarMissao(custo);
        iniciarMissao(tipo, acampamento, alvo);
        mostrarToast(`${icone} ${nome} partiram!`);
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
      }
    });
  });

  const elementos = [criarSecao(`${nome} — escolha o alvo`, [cancelar, ...alvos])];
  if (alvos.length === 0) {
    elementos.push(criarNota(tipo === "guerreiros"
      ? "Nenhum alvo: não há construções de outros jogadores que possam ser destruídas."
      : "Nenhum alvo: não há construções de outros jogadores com itens para saquear."));
  }
  return elementos;
}

/* ============================= 4. PAINEL COMPLETO ============================= */

/** Redesenha o painel de ações para o bloco onde o jogador está agora. */
export function atualizarAcoes() {
  const bloco = obterBlocoAtual();
  atualizarPainelDeCarta(bloco);
  elLista.replaceChildren();
  atalhosDoBloco = [];

  if (!bloco) {
    renderizarAtalhos(false);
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

  // Menu de alvos aberto: mostra só ele (cancelar + alvos)
  if (menuDeAlvos !== null && construcao?.id !== menuDeAlvos.acampamento) menuDeAlvos = null;
  if (menuDeAlvos !== null) {
    elLista.append(...criarSecaoDeAlvos(construcao, menuDeAlvos.tipo, aguardando));
    renderizarAtalhos(true);
    return;
  }

<<<<<<< HEAD
  // Menu de destino da fazenda aberto: mostra só ele
  if (menuDeDestino !== null && construcao?.id !== menuDeDestino.fazenda) menuDeDestino = null;
  if (menuDeDestino !== null) {
    elLista.append(...criarSecaoDeDestino(construcao, menuDeDestino.melhoria, aguardando));
    renderizarAtalhos(true);
    return;
  }

=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  // Coleta (não depende de construção, exceto pelas regras de conteúdo)
  // (a árvore natalina não tem nenhuma outra ação: nem gelo, nem pesca)
  const semColeta = construcao?.tipo === "arvore_natalina";
  const coleta = semColeta ? [] : ACOES_COLETA
    .filter((acao) => acaoCombinaComBloco(acao, bloco, !!construcao))
    .map((acao) => criarBotaoDeColeta(acao, aguardando, bloco.bioma));
  if (!semColeta && temOceanoPertoDeMim(PESCA_OCEANO.raio)) coleta.push(criarBotaoDePescaOceano());
  if (coleta.length) elementos.push(criarSecao("Coleta", coleta));

  if (construcao?.natural) {
    elementos.push(
      construcao.tipo === "arvore_natalina" ? criarSecaoDaArvoreNatalina(construcao, aguardando)
        : construcao.trocas ? criarSecaoDoMercador(construcao, aguardando)
        : criarSecaoDeTesouro(construcao, aguardando)
    );
<<<<<<< HEAD
  } else if (construcao?.danificada) {
    // Terremoto: nada funciona na construção até o dono consertá-la
    const nome = CONSTRUCOES[construcao.tipo].nome;
    if (ehMinha) {
      elementos.push(criarNota(`🌋 Seu(sua) ${nome} foi danificado(a) por um terremoto: nenhuma ação, armazenamento ou mecânica funciona até o conserto.`));
      elementos.push(criarSecao("Conserto", [criarBotao({
        icone: "🔧", nome: "Consertar",
        descricao: `Repara ${nome}.`,
        detalhe: `Custo: ${formatarItens(construcao.conserto)}`,
        motivo: aguardando ? "Aguardando o servidor…" : motivoBloqueioConserto(bloco),
        aoClicar: () => consertarConstrucaoDoBloco()
      })]));
    } else {
      elementos.push(criarNota(`🌋 ${nome} de ${construcao.donoNome} foi danificado(a) por um terremoto: só o dono pode consertar, e nada funciona até lá.`));
    }
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  } else if (construcao && !ehMinha) {
    const compartilhado = CONSTRUCOES[construcao.tipo].compartilhado;
    elementos.push(criarNota(
      compartilhado && temMelhoria(construcao, "cofre")
        ? `Cofre de ${construcao.donoNome}: só o dono pode usar.`
        : compartilhado
        ? `${CONSTRUCOES[construcao.tipo].nome} de ${construcao.donoNome}: todos podem guardar e retirar itens; só o dono melhora ou destrói.`
        : `${CONSTRUCOES[construcao.tipo].nome} de ${construcao.donoNome}: só o dono pode usar.`
    ));
  } else if (construcao) {
    if (construcao.tipo === "casa") {
      const botoesDeFabricar = criarBotoesDeFabricar(bloco, aguardando);
      if (botoesDeFabricar.length) elementos.push(criarSecao("Fabricar", botoesDeFabricar));
    }
    if (construcao.tipo === "acampamento") elementos.push(...criarSecoesDoAcampamento(construcao, bloco, aguardando));
    if (construcao.tipo === "bazar") elementos.push(criarSecaoDoBazar(aguardando));
    if (construcao.tipo === "torre") elementos.push(criarSecaoDaTorre(construcao, aguardando));
    if (construcao.tipo === "correio") elementos.push(criarSecaoDoCorreio());
    if (construcao.tipo === "mercado_desafios") elementos.push(criarSecaoDoMercadoDeDesafios(aguardando));
    if (construcao.tipo === "oficina") elementos.push(...criarSecoesDaOficina(construcao, bloco, aguardando));
    const viagem = descreverViagem(construcao.id);
    if (viagem) elementos.push(criarNota(viagem));
    if (temMelhoria(construcao, "destino")) elementos.push(criarNota(`🐎 Destino da fazenda: ${descreverDestino(construcao.id)}.`));
    const melhorias = criarBotoesDeMelhorias(bloco, aguardando);
    if (melhorias.length) elementos.push(criarSecao("Melhorias", melhorias));
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
    elementos.push(criarSecao("Estrutura", criarBotoesDeEstrutura(bloco, aguardando)));
  } else {
    const colocar = criarBotoesDeColocar(aguardando);
    if (colocar.length) elementos.push(criarSecao("Colocar", colocar));
  }

  // Decorações valem em qualquer bloco (inclusive na árvore natalina)
  elementos.push(...criarSecoesDeDecoracao(bloco, aguardando));

  if (elementos.length === 0) {
    elementos.push(criarNota("Não há nada para fazer neste bloco."));
  }
  elLista.append(...elementos);
  renderizarAtalhos(true);
}
