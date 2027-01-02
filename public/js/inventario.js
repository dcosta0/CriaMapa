/**
 * inventario.js — Inventários do jogo.
 *
 * `Inventario` é uma lista de slots [{ item: "madeira", qtd: 7 }, ...]. Cada slot guarda
 * de 1 a MAX_POR_SLOT itens iguais. Existe um inventário do jogador (`inventarioJogador`)
 * e um armazenamento para cada construção dele que guarde coisas (casa, armazém),
 * indexado pelo id da construção.
 *
 * Qualquer alteração em qualquer inventário redesenha o inventário do jogador e avisa
 * os ouvintes registrados com `ouvirMudancas` (ex.: painel de ações e de armazenamento).
 */

import { ITENS, SLOTS_INVENTARIO, MAX_POR_SLOT } from "./config.js";

/** Quantos itens iguais cabem num espaço (cartas ocupam um espaço cada, pois guardam a mensagem). */
function tamanhoDaPilha(item) {
  return ITENS[item]?.naoEmpilha ? 1 : MAX_POR_SLOT;
}

/** Função que abre a leitura de uma carta (definida pelo correio.js). */
let leitorDeCartas = null;
export function definirLeitorDeCartas(funcao) {
  leitorDeCartas = funcao;
}

const elInventario = document.getElementById("inventario");

/* ============================== NOTIFICAÇÕES ============================== */

const ouvintes = new Set();

/** Registra uma função chamada sempre que algum inventário mudar. */
export function ouvirMudancas(funcao) {
  ouvintes.add(funcao);
}

function notificarMudanca() {
  renderizarInventario();
  ouvintes.forEach((funcao) => funcao());
}

/** Quanto de cada item o inventário "tem" no modo teste (sala chamada "teste"). */
const QUANTIDADE_ILIMITADA = 9999;

/* ================================== CLASSE ================================== */

export class Inventario {
  constructor(capacidade) {
    this.capacidade = capacidade; // quantidade de espaços (slots)
    this.slots = [];              // só os slots ocupados
    this.ilimitado = false;       // modo "teste": contar() devolve sempre bastante e remover() não gasta nada
  }

  /** Quantidade que está de fato nos slots (ignora o modo ilimitado). */
  contarReal(item) {
    return this.slots.filter((s) => s.item === item).reduce((total, s) => total + s.qtd, 0);
  }

  /** Total de um item somando todos os slots (no modo teste, sempre QUANTIDADE_ILIMITADA). */
  contar(item) {
    return this.ilimitado ? QUANTIDADE_ILIMITADA : this.contarReal(item);
  }

  estaVazio() {
    return this.slots.length === 0;
  }

  /** Diz se `quantidade` do item caberia (sem alterar nada). */
  cabe(item, quantidade) {
    const naoCheios = this.slots
      .filter((s) => s.item === item)
      .reduce((total, s) => total + (tamanhoDaPilha(item) - s.qtd), 0);
    const livres = (this.capacidade - this.slots.length) * tamanhoDaPilha(item);
    return naoCheios + livres >= quantidade;
  }

  /**
   * Adiciona itens: primeiro completa os slots do mesmo item (até MAX_POR_SLOT) e
   * depois abre slots novos enquanto houver espaço.
   * @returns {number} quantos itens NÃO couberam (0 = tudo guardado)
   */
  adicionar(item, quantidade, carta = null) {
    let restante = quantidade;
    const pilha = tamanhoDaPilha(item);

    for (const slot of this.slots) {
      if (restante <= 0) break;
      if (slot.item === item && slot.qtd < pilha) {
        const cabe = Math.min(pilha - slot.qtd, restante);
        slot.qtd += cabe;
        restante -= cabe;
      }
    }

    while (restante > 0 && this.slots.length < this.capacidade) {
      const qtd = Math.min(pilha, restante);
      this.slots.push(carta ? { item, qtd, carta } : { item, qtd });
      restante -= qtd;
    }

    notificarMudanca();
    return restante;
  }

  /**
   * Retira `quantidade` do item (dos últimos slots para os primeiros).
   * Só retira se houver o suficiente; devolve true/false.
   */
  remover(item, quantidade) {
    if (this.ilimitado) return true; // modo teste: nada é gasto
    if (this.contar(item) < quantidade) return false;

    let restante = quantidade;
    for (let i = this.slots.length - 1; i >= 0 && restante > 0; i--) {
      const slot = this.slots[i];
      if (slot.item !== item) continue;
      const retirar = Math.min(slot.qtd, restante);
      slot.qtd -= retirar;
      restante -= retirar;
      if (slot.qtd === 0) this.slots.splice(i, 1);
    }

    notificarMudanca();
    return true;
  }

  /**
   * Botão direito num slot: manda UMA unidade do item para outro espaço — um slot do mesmo
   * item que ainda não esteja cheio ou, se não houver, um espaço vazio. Se nenhum serve, não faz nada.
   * Devolve true se moveu.
   */
  enviarUmaUnidade(indice) {
    const origem = this.slots[indice];
    if (!origem) return false;

<<<<<<< HEAD
    let destino = this.slots.find((s, i) => i !== indice && s.item === origem.item && s.qtd < tamanhoDaPilha(origem.item));
=======
    let destino = this.slots.find((s, i) => i !== indice && s.item === origem.item && s.qtd < MAX_POR_SLOT);
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
    if (!destino) {
      // Espaço vazio: só vale a pena se sobrar algo no slot de origem (senão seria o mesmo slot de novo)
      if (origem.qtd <= 1 || this.slots.length >= this.capacidade) return false;
      destino = { item: origem.item, qtd: 0 };
      this.slots.push(destino);
    }

    origem.qtd--;
    destino.qtd++;
    if (origem.qtd === 0) this.slots.splice(indice, 1);

    notificarMudanca();
    return true;
  }

  /** Aumenta a quantidade de espaços (nunca diminui). */
  ampliar(novaCapacidade) {
    this.capacidade = Math.max(this.capacidade, novaCapacidade);
    notificarMudanca();
  }

  /** Move o slot inteiro de índice `indice` para outro inventário. Devolve quantos itens couberam lá. */
  transferirSlot(indice, destino) {
    const slot = this.slots[indice];
    if (!slot) return 0;

    const sobra = destino.adicionar(slot.item, slot.qtd, slot.carta ?? null);
    const movida = slot.qtd - sobra;
    slot.qtd = sobra;
    if (slot.qtd === 0) this.slots.splice(indice, 1);

    notificarMudanca();
    return movida;
  }
}

/* ======================== INVENTÁRIOS DO JOGADOR ======================== */

export const inventarioJogador = new Inventario(SLOTS_INVENTARIO);

/** Liga/desliga o modo teste (recursos ilimitados) no inventário do jogador. */
export function definirModoTeste(ligado) {
  inventarioJogador.ilimitado = ligado;
  notificarMudanca();
}

/** id da construção → Inventario (só das construções do próprio jogador). */
const armazenamentos = new Map();

export function criarArmazenamento(idConstrucao, capacidade) {
  armazenamentos.set(idConstrucao, new Inventario(capacidade));
  notificarMudanca();
}

export function obterArmazenamento(idConstrucao) {
  return armazenamentos.get(idConstrucao) ?? null;
}

export function removerArmazenamento(idConstrucao) {
  armazenamentos.delete(idConstrucao);
  notificarMudanca();
}

/** Esvazia tudo (ao entrar ou sair de uma partida). */
export function limparInventarios() {
  inventarioJogador.slots = [];
  inventarioJogador.ilimitado = false;
  armazenamentos.clear();
  notificarMudanca();
}

/* ================================ RENDERIZAÇÃO ================================ */

/**
 * Desenha os espaços de um inventário (ocupados e vazios) dentro de `elemento`.
 * Se `aoClicar` for dado, os slots ocupados ficam clicáveis e chamam `aoClicar(indice)`;
 * `aoClicarDireito(indice)` é o mesmo para o botão direito.
 */
export function desenharSlots(elemento, inventario, aoClicar = null, aoClicarDireito = null) {
  const elementos = [];

  for (let i = 0; i < inventario.capacidade; i++) {
    const slot = inventario.slots[i];
    const elSlot = document.createElement("div");
    elSlot.classList.add("slot");

    if (slot) {
      const info = ITENS[slot.item];
      elSlot.classList.add("cheio");
      elSlot.title = slot.carta ? `Carta de ${slot.carta.de} — botão direito para ler` : `${info.nome} × ${slot.qtd}`;
      elSlot.textContent = info.icone;

      if (!info.naoEmpilha) {
        const elQtd = document.createElement("span");
        elQtd.classList.add("qtd");
        elQtd.textContent = slot.qtd;
        elSlot.appendChild(elQtd);
      }

      if (aoClicar) {
        elSlot.classList.add("clicavel");
        elSlot.addEventListener("click", () => aoClicar(i));
      }
<<<<<<< HEAD
      if (slot.carta || aoClicarDireito) {
        elSlot.addEventListener("contextmenu", (evento) => {
          evento.preventDefault(); // não abre o menu do navegador
          if (slot.carta) leitorDeCartas?.(slot.carta); // botão direito numa carta: ler a mensagem
          else aoClicarDireito(i);
=======
      if (aoClicarDireito) {
        elSlot.addEventListener("contextmenu", (evento) => {
          evento.preventDefault(); // não abre o menu do navegador
          aoClicarDireito(i);
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
        });
      }
    }

    elementos.push(elSlot);
  }

  elemento.replaceChildren(...elementos);
}

/** Função chamada ao clicar num slot do inventário do jogador (usada para guardar itens). */
let aoClicarSlot = null;

export function definirAoClicarSlot(funcao) {
  aoClicarSlot = funcao;
  renderizarInventario();
}

/** Desenha o inventário do jogador. */
export function renderizarInventario() {
  desenharSlots(elInventario, inventarioJogador, aoClicarSlot, (indice) => inventarioJogador.enviarUmaUnidade(indice));
}
