/**
 * saque.js — Missões do acampamento (cliente): saqueadores, guerreiros e exploradores.
 *
 * Todas são animadas no mapa e andam 1 bloco por `SAQUE.segPorBloco` segundos:
 *
 *   SAQUEADORES  IDA até o alvo → CHEGADA (o servidor sorteia 75% e tira até 8 unidades do alvo)
 *                → VOLTA → o que foi roubado vai para a coleta do acampamento.
 *   GUERREIROS   igual, mas com 60% de chance eles DESTROEM o alvo (nada é roubado).
 *   EXPLORADORES IDA passando por todos os blocos em volta (3x3, 4x4, 5x5, 6x6): em cada bloco com
 *                pedra, árvore ou animais o servidor remove o objeto e eles coletam; ao chegar
 *                a 30 unidades param na hora e fazem a VOLTA; o saque vai para a coleta.
 *
 * Cada acampamento tem no máximo uma missão por vez. Aqui também fica o lado do DONO do alvo de
 * um saque: o servidor pede ("saque_pedido") e o cliente dele tira os itens do armazenamento local.
 */

import { SAQUE, GUERREIROS, EXPLORADORES, ITENS, CONSTRUCOES } from "./config.js";
import {
<<<<<<< HEAD
  podeSerSaqueada, podeSerAtacada, estaProtegida, sortearUnidadesDoSaque, sortearGanhosDoExplorador, etapasDeExploracao
} from "./regras.js";
import { montarCaminho, listarViagens } from "./transporte.js";
=======
  podeSerSaqueada, podeSerAtacada, sortearUnidadesDoSaque, sortearGanhosDoExplorador, etapasDeExploracao
} from "./regras.js";
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
import {
  obterConstrucoes, obterConstrucaoPorId, obterConstrucaoNaPosicao, obterCelula, obterTamanhoMapa,
  obterMeuId, renderizarGrade, definirProvedorDeSaqueadores
} from "./jogo.js";
import { obterArmazenamento } from "./inventario.js";
import { mostrarToast } from "./ui.js";

/** Dados de cada tipo de missão (ícone do boneco e o que ela custa). */
export const MISSOES = {
  saqueadores:  { nome: "Saqueadores",  icone: "🥷", custo: SAQUE.custo },
  guerreiros:   { nome: "Guerreiros",   icone: "🤺", custo: GUERREIROS.custo },
  exploradores: { nome: "Exploradores", icone: "🧗", custo: EXPLORADORES.custo }
};

const ESPERA_BLOCO_MS = 4000; // quanto os exploradores esperam o servidor responder sobre um bloco

const missoes = new Map(); // id do acampamento → missão
let enviar = () => {};
let aoAtualizar = () => {};
let relogio = null;

/**
 * @param {(msg: object) => void} opcoes.enviar  envia uma mensagem ao servidor
 * @param {() => void} opcoes.aoAtualizar        redesenha os painéis quando uma fase muda
 */
export function inicializarSaque({ enviar: aoEnviar, aoAtualizar: callback }) {
  enviar = aoEnviar;
  aoAtualizar = callback;
  definirProvedorDeSaqueadores(listarBonecos);
}

/* ================================ CONSULTAS ================================ */

/** Alvos possíveis de uma missão ("saqueadores" ou "guerreiros"): construções de OUTROS jogadores. */
export function alvosPossiveis(tipo) {
  const meuId = obterMeuId();
  return obterConstrucoes().filter((c) => {
<<<<<<< HEAD
    if (c.donoId === meuId || estaProtegida(c)) return false; // "Proteção contra roubos" tira a construção do menu
=======
    if (c.donoId === meuId) return false;
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
    return tipo === "guerreiros" ? podeSerAtacada(c, obterCelula(c.x, c.y)?.bioma) : podeSerSaqueada(c);
  });
}

/** Distância (em blocos) que a missão anda até o alvo: horizontal + vertical. */
export function distanciaAte(origem, alvo) {
  return Math.abs(alvo.x - origem.x) + Math.abs(alvo.y - origem.y);
}

export function saqueEmAndamento(idAcampamento) {
  return missoes.has(idAcampamento);
}

/** Texto curto com o que a missão do acampamento está fazendo (ou null). */
export function descreverMissao(idAcampamento) {
  const missao = missoes.get(idAcampamento);
  if (!missao) return null;
  const { nome, icone } = MISSOES[missao.tipo];

  if (missao.tipo === "exploradores") {
    const total = unidades(missao.ganhos);
    return missao.fase === "ida"
      ? `${icone} ${nome} explorando os arredores… (${total}/${EXPLORADORES.limiteUnidades} itens)`
      : `${icone} ${nome} voltando ao acampamento com ${total} itens.`;
  }

  const alvo = `${CONSTRUCOES[missao.alvo.tipo].nome} de ${missao.alvo.donoNome} (${missao.alvo.x}, ${missao.alvo.y})`;
  if (missao.fase === "ida") return `${icone} ${nome} a caminho de: ${alvo}.`;
  if (missao.fase === "chegada") return `${icone} ${nome} agindo em: ${alvo}…`;
  return `${icone} ${nome} voltando ao acampamento${missao.resultado?.sucesso && missao.tipo === "saqueadores" ? " com o saque" : ""}.`;
}

/** Bonecos a desenhar no mapa: [{ x, y, icone }]. */
function listarBonecos() {
<<<<<<< HEAD
  const montarias = listarViagens(); // montarias das melhorias de transporte também aparecem no mapa
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
  return [...missoes.values()].map((m) => {
    const carregando = m.fase === "volta" && (
      m.tipo === "exploradores" ? unidades(m.ganhos) > 0 : m.tipo === "saqueadores" && unidades(m.resultado?.itens) > 0
    );
    return { ...m.caminho[m.passo], icone: MISSOES[m.tipo].icone + (carregando ? "💰" : "") };
<<<<<<< HEAD
  }).concat(montarias);
=======
  });
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
}

function unidades(itens) {
  return Object.values(itens ?? {}).reduce((soma, qtd) => soma + qtd, 0);
}

/* ================================== TRAJETO ================================== */

<<<<<<< HEAD
=======
/** Blocos de `de` até `ate`: anda na horizontal e depois na vertical (o primeiro bloco é `de`). */
function montarCaminho(de, ate) {
  const caminho = [{ x: de.x, y: de.y }];
  let { x, y } = de;
  while (x !== ate.x) { x += Math.sign(ate.x - x); caminho.push({ x, y }); }
  while (y !== ate.y) { y += Math.sign(ate.y - y); caminho.push({ x, y }); }
  return caminho;
}

>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
/**
 * Percurso dos exploradores: sai do acampamento e passa pelos blocos de cada etapa
 * (3x3, 4x4, 5x5, 6x6), sempre indo ao bloco mais próximo que falta na etapa.
 * Devolve { caminho, visitas } onde visitas[i] = índice do caminho em que há um bloco a visitar.
 */
function montarPercursoDeExploracao(acampamento) {
  const caminho = [{ x: acampamento.x, y: acampamento.y }];
  const visitas = new Map(); // índice no caminho → bloco

  for (const etapa of etapasDeExploracao(acampamento, obterTamanhoMapa())) {
    const faltam = [...etapa];
    while (faltam.length) {
      const atual = caminho[caminho.length - 1];
      let melhor = 0;
      faltam.forEach((bloco, i) => {
        if (distanciaAte(atual, bloco) < distanciaAte(atual, faltam[melhor])) melhor = i;
      });
      const [proximo] = faltam.splice(melhor, 1);
      caminho.push(...montarCaminho(atual, proximo).slice(1));
      visitas.set(caminho.length - 1, proximo);
    }
  }
  return { caminho, visitas };
}

/* ================================== MISSÃO ================================== */

/**
 * Começa uma missão do `acampamento` (construção). Para saqueadores e guerreiros, `alvo` é a construção
 * escolhida; exploradores não têm alvo. O custo é cobrado por quem chama.
 */
export function iniciarMissao(tipo, acampamento, alvo = null) {
  if (missoes.has(acampamento.id)) return;

  const missao = {
    tipo,
    acampamento: acampamento.id,
    origem: { x: acampamento.x, y: acampamento.y },
    passo: 0,            // índice do caminho onde estão
    fase: "ida",         // ida → (chegada) → volta
    andadoMs: 0,         // tempo andando (pausado enquanto esperam o servidor)
    ultimoTick: Date.now(),
    resultado: null
  };

  if (tipo === "exploradores") {
    Object.assign(missao, montarPercursoDeExploracao(acampamento), {
      ganhos: {}, aguardandoBloco: null, visitado: new Set()
    });
  } else {
    missao.alvo = { id: alvo.id, x: alvo.x, y: alvo.y, tipo: alvo.tipo, donoNome: alvo.donoNome };
    missao.caminho = montarCaminho(acampamento, alvo);
  }

  missoes.set(acampamento.id, missao);
  if (!relogio) relogio = setInterval(andar, 100);
  renderizarGrade();
  aoAtualizar();
}

/** Passo do relógio: faz as missões andarem e troca de fase quando chegam. */
function andar() {
  let redesenhar = false;
  let atualizar = false;
  const agora = Date.now();

  for (const missao of [...missoes.values()]) {
    if (!obterConstrucaoPorId(missao.acampamento)) { missoes.delete(missao.acampamento); redesenhar = true; continue; }

    const dt = agora - missao.ultimoTick;
    missao.ultimoTick = agora;

    // Exploradores esperando o servidor responder sobre um bloco
    if (missao.aguardandoBloco) {
      const { x, y, desde } = missao.aguardandoBloco;
      if (agora - desde > ESPERA_BLOCO_MS) receberExploracao({ acampamento: missao.acampamento, x, y, conteudo: null }); // servidor não respondeu
      continue;
    }
    // Saqueadores/guerreiros esperando o resultado no alvo
    if (missao.fase === "chegada") {
      if (missao.resultado) { comecarVolta(missao, montarCaminho(missao.alvo, missao.origem)); atualizar = true; }
      continue;
    }

    if (missao.fase === "ida" && missao.caminho.length === 1) comecarVolta(missao, missao.caminho); // nada para explorar

    missao.andadoMs += dt;
    const passoMs = SAQUE.segPorBloco * 1000;
    while (missao.passo < missao.caminho.length - 1 && missao.andadoMs >= (missao.passo + 1) * passoMs) {
      missao.passo++;
      redesenhar = true;
      if (chegouEmUmBloco(missao)) { atualizar = true; break; } // mudou de fase ou parou para esperar o servidor
    }
    if (missao.aguardandoBloco) missao.andadoMs = missao.passo * passoMs;

    if (missao.fase === "volta" && missao.passo === missao.caminho.length - 1) {
      concluir(missao);
      atualizar = true;
      redesenhar = true;
    }
  }

  if (missoes.size === 0) { clearInterval(relogio); relogio = null; }
  if (redesenhar) renderizarGrade();
  if (atualizar) aoAtualizar();
}

/** Acabou de dar um passo: trata o que acontece no novo bloco. Devolve true se mudou a fase. */
function chegouEmUmBloco(missao) {
  const ultimo = missao.caminho.length - 1;
  const aqui = missao.caminho[missao.passo];

  if (missao.fase === "ida" && missao.tipo === "exploradores") {
    const bloco = missao.visitas.get(missao.passo);
    if (bloco && !missao.visitado.has(`${bloco.x},${bloco.y}`)) {
      missao.visitado.add(`${bloco.x},${bloco.y}`);
      const celula = obterCelula(bloco.x, bloco.y);
      // Só pergunta ao servidor se parece haver algo para coletar aqui (o servidor confere)
      if (celula && celula.conteudo !== "nada" && !obterConstrucaoNaPosicao(bloco.x, bloco.y)) {
        enviar({ tipo: "explorar", acampamento: missao.acampamento, x: bloco.x, y: bloco.y });
        missao.aguardandoBloco = { x: bloco.x, y: bloco.y, desde: Date.now() };
        return true;
      }
    }
    if (missao.passo === ultimo) comecarVolta(missao, montarCaminho(aqui, missao.origem)); // percorreu tudo
    return missao.passo === ultimo;
  }

  if (missao.fase === "ida" && missao.passo === ultimo) {
    missao.fase = "chegada";
    enviar({ tipo: "saque", acampamento: missao.acampamento, alvo: missao.alvo.id, missao: missao.tipo });
    return true;
  }
  return false;
}

/** Começa a voltar ao acampamento pelo `caminho` dado (que já começa onde eles estão). */
function comecarVolta(missao, caminho) {
  missao.fase = "volta";
  missao.caminho = caminho;
  missao.passo = 0;
  missao.andadoMs = 0;
  missao.ultimoTick = Date.now();
  renderizarGrade();
}

/** Chegou "explorar_resultado": o servidor diz o que havia no bloco (e já o removeu do mapa). */
export function receberExploracao(msg) {
  const missao = missoes.get(msg.acampamento);
  const espera = missao?.aguardandoBloco;
  if (!espera || espera.x !== msg.x || espera.y !== msg.y) return;
  missao.aguardandoBloco = null;
  missao.ultimoTick = Date.now();

  if (msg.conteudo) {
    const celula = obterCelula(msg.x, msg.y);
    for (const [item, qtd] of Object.entries(sortearGanhosDoExplorador(msg.conteudo, celula?.bioma))) {
      missao.ganhos[item] = (missao.ganhos[item] || 0) + qtd;
    }
  }

  // Ao chegar ao limite de itens, param NA HORA e voltam (senão seguem o percurso)
  const aqui = missao.caminho[missao.passo];
  if (unidades(missao.ganhos) >= EXPLORADORES.limiteUnidades || missao.passo === missao.caminho.length - 1) {
    comecarVolta(missao, montarCaminho(aqui, missao.origem));
  } else {
    missao.andadoMs = missao.passo * SAQUE.segPorBloco * 1000;
  }
  aoAtualizar();
}

/** Chegou "saque_resultado" do servidor (saqueadores ou guerreiros). */
export function receberResultado(msg) {
  const missao = missoes.get(msg.acampamento);
  if (missao && !missao.resultado) missao.resultado = { sucesso: !!msg.sucesso, itens: msg.itens ?? {} };
}

/** Voltaram ao acampamento: entrega o que trouxeram na coleta do acampamento e avisa. */
function concluir(missao) {
  missoes.delete(missao.acampamento);
  const { nome, icone } = MISSOES[missao.tipo];

  if (missao.tipo === "guerreiros") {
    const alvo = `${CONSTRUCOES[missao.alvo.tipo].nome} de ${missao.alvo.donoNome}`;
    return mostrarToast(missao.resultado?.sucesso
      ? `${icone} Vitória! Os guerreiros destruíram: ${alvo}.`
      : `${icone} Os guerreiros fracassaram e voltaram sem destruir nada.`);
  }

  const itens = missao.tipo === "exploradores" ? missao.ganhos : (missao.resultado?.sucesso ? missao.resultado.itens : null);
  if (!itens) return mostrarToast(`${icone} Os ${nome.toLowerCase()} fracassaram e voltaram de mãos vazias.`);

  const lista = Object.entries(itens);
  if (lista.length === 0) return mostrarToast(`${icone} Os ${nome.toLowerCase()} voltaram, mas não havia nada para levar.`);

  const armazenamento = obterArmazenamento(missao.acampamento);
  let perdidos = 0;
  for (const [item, qtd] of lista) perdidos += armazenamento ? armazenamento.adicionar(item, qtd) : qtd;

  const texto = lista.map(([item, qtd]) => `${qtd} ${ITENS[item].icone} ${ITENS[item].nome}`).join(", ");
  mostrarToast(`${icone} ${nome} voltaram com: ${texto}. Colete no acampamento!` + (perdidos ? ` (${perdidos} não couberam)` : ""));
}

/** Cancela tudo (ao entrar ou sair de uma partida). */
export function reiniciarSaques() {
  missoes.clear();
  clearInterval(relogio);
  relogio = null;
}

/* ===================== LADO DO DONO DO ALVO ===================== */

/** O servidor pediu: tire até `max` unidades aleatórias do armazenamento local e responda. */
export function atenderPedido(msg) {
  const armazenamento = obterArmazenamento(msg.construcao);
  const max = Math.min(Number(msg.max) || 0, SAQUE.maxUnidades);
  const itens = armazenamento ? sortearUnidadesDoSaque(armazenamento.slots, max) : {};

  let total = 0;
  for (const [item, qtd] of Object.entries(itens)) {
    armazenamento.remover(item, qtd);
    total += qtd;
  }

  enviar({ tipo: "saque_entrega", saqueId: msg.saqueId, itens });
  if (total > 0) {
    const construcao = obterConstrucaoPorId(msg.construcao);
    const nome = construcao ? CONSTRUCOES[construcao.tipo].nome : "construção";
    mostrarToast(`🥷 Saqueadores levaram ${total} itens da sua ${nome}!`);
  }
}
