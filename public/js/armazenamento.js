/**
 * armazenamento.js — Painel de armazenamento da casa/armazém onde o jogador está.
 *
 * Aparece quando o jogador está em cima de uma construção que guarda itens:
 *   • casa e outras construções PRÓPRIAS: o conteúdo fica no cliente do dono;
 *   • armazém: o conteúdo fica no servidor e QUALQUER jogador pode guardar e retirar.
 * Clicar num item do armazenamento o leva para o inventário; clicar num item do
 * inventário o leva para o armazenamento (o slot inteiro é movido).
 */

import { CONSTRUCOES, ITENS } from "./config.js";
import { inventarioJogador, obterArmazenamento, desenharSlots, definirAoClicarSlot } from "./inventario.js";
import { obterBlocoAtual, obterMeuId, obterConstrucoes } from "./jogo.js";
import { slotsDaConstrucao, ehSoColeta, temMelhoria } from "./regras.js";
import { obterRefinaria, espacoParaItem, processar } from "./refinaria.js";
import { estaAguardando, solicitarAoServidor } from "./construcoes.js";
import { normalizarEspacoTemporario } from "./producao.js";
import { mostrarToast } from "./ui.js";

const elAba = document.getElementById("abaArmazenamento");
const elTitulo = document.getElementById("armazenamentoTitulo");
const elSlots = document.getElementById("armazenamento");
const elExtensoes = document.getElementById("extensoes");

/** Move o slot `indice` de `origem` para `destino`, avisando se não coube. */
function transferir(origem, destino, indice) {
  if (estaAguardando()) return;
  if (origem.transferirSlot(indice, destino) === 0) {
    mostrarToast("📭 Sem espaço no destino.");
  }
}

/* ------------------------- Armazém (compartilhado) ------------------------- */

/** Clicou num item do inventário: o servidor guarda no armazém e o cliente tira do inventário. */
function guardarNoArmazem(indice, idRemoto = undefined) {
  if (estaAguardando()) return;
  const slot = inventarioJogador.slots[indice];
  if (!slot) return;
  const { item, qtd } = slot;
  if (ITENS[item].naoEmpilha) return mostrarToast("✉️ Cartas não podem ser guardadas em armazéns.");
  solicitarAoServidor({ tipo: "guardar", item, qtd, ...(idRemoto !== undefined && { armazem: idRemoto }) }, (resp) => {
    inventarioJogador.remover(item, resp.qtd);
    if (resp.qtd < qtd) mostrarToast("📭 Só coube parte dos itens no armazém.");
  });
}

/** Clicou num espaço do armazém: o servidor entrega o espaço inteiro e o cliente o guarda no inventário. */
function retirarDoArmazem(construcao, indice, remoto = false) {
  if (estaAguardando()) return;
  const slot = construcao.slots[indice];
  if (!slot) return;
  if (!inventarioJogador.cabe(slot.item, slot.qtd)) return mostrarToast("🎒 Inventário sem espaço.");
  solicitarAoServidor({ tipo: "retirar", indice, ...(remoto && { armazem: construcao.id }) }, (resp) => {
    inventarioJogador.adicionar(resp.item, resp.qtd);
  });
}

/** Mostra o armazém do bloco (de qualquer dono). */
function mostrarArmazem(construcao) {
  const def = CONSTRUCOES[construcao.tipo];
  const capacidade = slotsDaConstrucao(construcao);
  const dono = construcao.donoId === obterMeuId() ? "(seu)" : `de ${construcao.donoNome}`;
  const cofre = temMelhoria(construcao, "cofre");

  elAba.hidden = false;
  elTitulo.textContent =
    `${cofre ? "🔐" : def.icone} ${cofre ? "Cofre" : "Armazenamento"} — ${def.nome} ${dono} (nível ${construcao.nivel}) · ` +
    `${construcao.slots.length}/${capacidade} espaços · ${cofre ? "só o dono usa" : "todos podem usar"}`;

  elSlots.classList.remove("refinaria");
  desenharSlots(elSlots, { capacidade, slots: construcao.slots }, (indice) => retirarDoArmazem(construcao, indice));
  definirAoClicarSlot(guardarNoArmazem);
}

/* ------------------------------- Refinaria ------------------------------- */

const ROTULOS_REFINARIA = {
  combustivel: "🔥 Combustível",
  entrada: "🍳 Para cozinhar",
  saida: "✅ Resultado"
};

/** Clicou num item do inventário: vai para o espaço certo da refinaria e processa. */
function colocarNaRefinaria(refinaria, indice) {
  if (estaAguardando()) return;
  const slot = inventarioJogador.slots[indice];
  if (!slot) return;

  const espaco = espacoParaItem(slot.item);
  if (!espaco) return mostrarToast("🚫 A refinaria não aceita este item.");

  if (inventarioJogador.transferirSlot(indice, refinaria[espaco]) === 0) {
    return mostrarToast("📭 O espaço está ocupado por outro item (ou cheio).");
  }
  processar(refinaria);
}

/** Clicou num espaço da refinaria: o item volta ao inventário (e ela processa o que restar). */
function retirarDaRefinaria(refinaria, espaco) {
  if (estaAguardando()) return;
  if (refinaria[espaco].transferirSlot(0, inventarioJogador) === 0) mostrarToast("📭 Sem espaço no inventário.");
  processar(refinaria);
}

/** Desenha os 3 espaços e a barra de potência da refinaria. */
function desenharRefinaria(refinaria) {
  const grupos = Object.keys(ROTULOS_REFINARIA).map((espaco) => {
    const grupo = document.createElement("div");
    grupo.classList.add("refinaria-grupo");

    const rotulo = document.createElement("span");
    rotulo.classList.add("refinaria-rotulo");
    rotulo.textContent = ROTULOS_REFINARIA[espaco];

    const slots = document.createElement("div");
    slots.classList.add("inventario");
    desenharSlots(slots, refinaria[espaco], () => retirarDaRefinaria(refinaria, espaco));

    grupo.append(rotulo, slots);
    return grupo;
  });

  const potencia = document.createElement("p");
  potencia.classList.add("refinaria-potencia");
  potencia.textContent = `⚡ Potência: ${refinaria.potencia}`;

  elSlots.classList.add("refinaria");
  elSlots.replaceChildren(...grupos, potencia);
}

/* ----------------------- Extensão inteligente (armazém no inventário) ----------------------- */

/** Armazéns do jogador com a "Extensão inteligente" ligada. */
function armazensDaExtensao() {
  return obterConstrucoes(obterMeuId()).filter((c) => c.slots && temMelhoria(c, "extensao") && c.extensaoAtiva && !c.danificada);
}

/** Clicou num item do inventário longe de qualquer armazenamento: guarda no primeiro armazém da extensão com espaço. */
function guardarNaExtensao(indice) {
  const slot = inventarioJogador.slots[indice];
  if (slot && ITENS[slot.item].naoEmpilha) return mostrarToast("✉️ Cartas não podem ser guardadas em armazéns.");
  const alvo = armazensDaExtensao().find((c) =>
    c.slots.length < slotsDaConstrucao(c) || c.slots.some((s) => s.item === slot?.item && s.qtd < 20));
  if (!alvo) return mostrarToast("📭 Os armazéns da extensão estão cheios.");
  guardarNoArmazem(indice, alvo.id);
}

/** Desenha, abaixo do inventário, o conteúdo de cada armazém com a extensão ligada. */
function desenharExtensoes() {
  const armazens = armazensDaExtensao();
  elExtensoes.hidden = armazens.length === 0;

  const blocos = armazens.map((armazem) => {
    const titulo = document.createElement("p");
    titulo.classList.add("aba-contexto");
    titulo.textContent =
      `📡 Armazém (${armazem.x}, ${armazem.y}) · ${armazem.slots.length}/${slotsDaConstrucao(armazem)} espaços · ` +
      "clique num item para pegá-lo; clique num item do inventário para guardar";
    const slots = document.createElement("div");
    slots.classList.add("inventario");
    desenharSlots(slots, { capacidade: slotsDaConstrucao(armazem), slots: armazem.slots }, (indice) => retirarDoArmazem(armazem, indice, true));
    const bloco = document.createElement("div");
    bloco.append(titulo, slots);
    return bloco;
  });
  elExtensoes.replaceChildren(...blocos);
}

/** Mostra ou esconde o painel conforme o bloco atual e redesenha os espaços. */
export function atualizarArmazenamento() {
  const bloco = obterBlocoAtual();
  const construcao = bloco?.construcao;
  const ehMinha = construcao && construcao.donoId === obterMeuId();
  desenharExtensoes();
  const temExtensao = armazensDaExtensao().length > 0;

  const ehCofreAlheio = construcao && temMelhoria(construcao, "cofre") && !ehMinha;
  if (ehCofreAlheio) {
    elAba.hidden = true;
    return definirAoClicarSlot(temExtensao ? guardarNaExtensao : null);
  }

  if (construcao?.danificada) { // terremoto: nenhum armazenamento ou mecânica funciona até o conserto
    elAba.hidden = true;
    return definirAoClicarSlot(temExtensao ? guardarNaExtensao : null);
  }

  if (construcao?.slots && CONSTRUCOES[construcao.tipo].compartilhado) {
    return mostrarArmazem(construcao);
  }

  const refinaria = ehMinha ? obterRefinaria(construcao.id) : null;
  if (refinaria) {
    elAba.hidden = false;
    elTitulo.textContent = `${CONSTRUCOES.refinaria.icone} Refinaria`;
    desenharRefinaria(refinaria);
    definirAoClicarSlot((indice) => colocarNaRefinaria(refinaria, indice));
    return;
  }

  const inventario = ehMinha ? obterArmazenamento(construcao.id) : null;
  if (inventario) normalizarEspacoTemporario(construcao, inventario); // pedreira: some o espaço da poeira coletada

  if (!inventario) {
    elAba.hidden = true;
    definirAoClicarSlot(temExtensao ? guardarNaExtensao : null);
    return;
  }

  const def = CONSTRUCOES[construcao.tipo];
  elAba.hidden = false;
  elTitulo.textContent =
<<<<<<< HEAD
    `${def.icone} ${ehSoColeta(construcao) ? "Coleta" : "Armazenamento"} — ${def.nome} (nível ${construcao.nivel}) · ` +
=======
    `${def.icone} ${def.soColeta ? "Coleta" : "Armazenamento"} — ${def.nome} (nível ${construcao.nivel}) · ` +
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
    `${inventario.slots.length}/${inventario.capacidade} espaços`;

  elSlots.classList.remove("refinaria");
  desenharSlots(elSlots, inventario, (indice) => transferir(inventario, inventarioJogador, indice));
  // Construções "só de coleta" (fazenda, acampamento): o jogador não guarda itens nelas
<<<<<<< HEAD
  definirAoClicarSlot(ehSoColeta(construcao) ? null : (indice) => transferir(inventarioJogador, inventario, indice));
=======
  definirAoClicarSlot(def.soColeta ? null : (indice) => transferir(inventarioJogador, inventario, indice));
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
}
