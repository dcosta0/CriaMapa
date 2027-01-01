/**
 * ui.js — Interface do topo da página (formulário da sala), lista de jogadores e avisos.
 *
 * Este módulo só mexe na tela; as decisões (entrar, sair, validar) ficam no main.js.
 */

const $ = (id) => document.getElementById(id);

const el = {
  form: $("formSala"),
  inputNome: $("inputNome"),
  inputSala: $("inputSala"),
  inputSeed: $("inputSeed"),
  inputTamanho: $("inputTamanho"),
  inputGeracao: $("inputGeracao"),
  inputDuracao: $("inputDuracao"),
  inputEventos: $("inputEventos"),
  inputEventosMin: $("inputEventosMin"),
  inputEventosMax: $("inputEventosMax"),
  camposEventos: $("camposEventos"),
  placar: $("placarFinal"),
  placarTitulo: $("placarTitulo"),
  placarLista: $("placarLista"),
  btnEntrar: $("btnEntrar"),
  painelSala: $("painelSala"),
  badgePapel: $("badgePapel"),
  infoSala: $("infoSala"),
  btnSair: $("btnSair"),
  msgLobby: $("msgLobby"),
  dicaLobby: $("dicaLobby"),
  listaJogadores: $("listaJogadores"),
  toast: $("toast")
};

const TEXTO_BOTAO_ENTRAR = "Entrar / criar sala";

/* =============================== FORMULÁRIO =============================== */

// Lembra o nome do jogador entre visitas (se o navegador permitir)
try {
  el.inputNome.value = localStorage.getItem("mapper:nome") || "";
} catch { /* sem localStorage: segue sem lembrar */ }

/** Chama `callback(dados)` quando o jogador envia o formulário de entrada. */
export function ouvirFormulario(callback) {
  // Os campos de intervalo dos eventos naturais só aparecem com a opção marcada
  const mostrarCampos = () => { el.camposEventos.hidden = !el.inputEventos.checked; };
  el.inputEventos.addEventListener("change", mostrarCampos);
  mostrarCampos();

  el.form.addEventListener("submit", (evento) => {
    evento.preventDefault();
    const dados = {
      nome: el.inputNome.value.trim(),
      sala: el.inputSala.value.trim(),
      seed: el.inputSeed.value,
      tamanho: el.inputTamanho.value,
      geracao: el.inputGeracao.value,
      duracao: el.inputDuracao.value,
      eventosAtivos: el.inputEventos.checked,
      eventosMin: el.inputEventosMin.value,
      eventosMax: el.inputEventosMax.value
    };
    try {
      localStorage.setItem("mapper:nome", dados.nome);
    } catch { /* ignora */ }
    callback(dados);
  });
}

/** Chama `callback()` quando o jogador clica em "Sair da partida". */
export function ouvirSair(callback) {
  el.btnSair.addEventListener("click", callback);
}

/** Liga/desliga o estado "conectando" do botão de entrar. */
export function definirConectando(conectando) {
  el.btnEntrar.disabled = conectando;
  el.btnEntrar.textContent = conectando ? "Conectando…" : TEXTO_BOTAO_ENTRAR;
}

/** Mostra uma mensagem abaixo do formulário. `tipo`: "info" ou "erro". */
export function mostrarMensagem(texto, tipo = "info") {
  el.msgLobby.textContent = texto;
  el.msgLobby.className = `msg-lobby ${tipo}`;
}

/* ============================ ESTADOS DA BARRA ============================ */

/**
 * Dentro da sala: esconde o formulário (botões de criar desativados) e mostra
 * só o selo HOST/GUEST, os dados da sala e o botão "Sair da partida".
 */
export function mostrarSalaAtiva({ papel, sala, seed, tamanho, duracaoMin, geracao }) {
  esconderPlacarFinal();
  el.btnEntrar.disabled = true;
  el.form.hidden = true;
  el.dicaLobby.hidden = true;
  el.painelSala.hidden = false;

  el.badgePapel.textContent = papel === "host" ? "HOST" : "GUEST";
  el.badgePapel.className = `badge ${papel}`;
  el.infoSala.textContent = `Sala ${sala} · Seed ${seed} · Mapa ${tamanho}×${tamanho} · ${duracaoMin} min`;

  // Guarda os dados reais da sala no formulário (úteis ao sair e recriar o mundo)
  el.inputSala.value = sala;
  el.inputSeed.value = seed;
  el.inputTamanho.value = tamanho;
  if (geracao) el.inputGeracao.value = geracao;
  if (duracaoMin) el.inputDuracao.value = duracaoMin;

  mostrarMensagem("");
}

/** Fora da sala: volta a mostrar o formulário, com uma mensagem opcional. */
export function mostrarLobby(texto = "", tipo = "info") {
  el.painelSala.hidden = true;
  el.form.hidden = false;
  el.dicaLobby.hidden = false;
  definirConectando(false);
  mostrarMensagem(texto, tipo);
  el.listaJogadores.replaceChildren();
}

/* ============================ LISTA DE JOGADORES ============================ */

/** Redesenha a lista de jogadores da sala (cor, nome, host e "você"). */
export function atualizarListaJogadores(jogadores, meuId, hostId, pontos = new Map()) {
  const itens = jogadores.map((jogador) => {
    const item = document.createElement("li");
    item.classList.add("chip-jogador");

    const bolinha = document.createElement("span");
    bolinha.classList.add("chip-cor");
    bolinha.style.backgroundColor = jogador.cor;

    const etiquetas = [];
    if (jogador.id === hostId) etiquetas.push("host");
    if (jogador.id === meuId) etiquetas.push("você");

    const texto = document.createElement("span");
    const nome = etiquetas.length ? `${jogador.nome} (${etiquetas.join(", ")})` : jogador.nome;
    texto.textContent = `${nome} · ${pontos.get(jogador.id) ?? 0} pts`;

    item.append(bolinha, texto);
    return item;
  });

  el.listaJogadores.replaceChildren(...itens);
}

/* ============================== PLACAR FINAL ============================== */

/**
 * Mostra o placar no topo da tela de criar partida.
 * `placar`: [{ nome, cor, pontos }] do maior para o menor; `vencedores`: ids com mais pontos.
 */
export function mostrarPlacarFinal(placar, vencedores) {
  const itens = placar.map((linha, i) => {
    const item = document.createElement("li");
    if (vencedores.includes(linha.id)) item.classList.add("vencedor");
    const bolinha = document.createElement("span");
    bolinha.classList.add("chip-cor");
    bolinha.style.backgroundColor = linha.cor;
    const texto = document.createElement("span");
    texto.textContent = `${i + 1}º ${linha.nome} — ${linha.pontos} pts` + (vencedores.includes(linha.id) ? " 🏆" : "");
    item.append(bolinha, texto);
    return item;
  });

  const nomes = placar.filter((l) => vencedores.includes(l.id)).map((l) => l.nome);
  el.placarTitulo.textContent = nomes.length
    ? `🏁 Fim de jogo — ${nomes.length > 1 ? "empate: " : "vencedor: "}${nomes.join(", ")}`
    : "🏁 Fim de jogo — ninguém pontuou";
  el.placarLista.replaceChildren(...itens);
  el.placar.hidden = false;
}

export function esconderPlacarFinal() {
  el.placar.hidden = true;
}

/* ================================== AVISOS ================================== */

let temporizadorToast = null;

/** Mostra um aviso rápido na parte de baixo da tela. */
export function mostrarToast(texto) {
  el.toast.textContent = texto;
  el.toast.classList.add("visivel");
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => el.toast.classList.remove("visivel"), 2600);
}
