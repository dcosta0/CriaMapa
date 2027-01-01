/**
 * rede.js — Conexão WebSocket com o servidor.
 *
 * Esta classe só cuida do transporte (abrir, enviar, receber, fechar).
 * Quem decide o que fazer com cada mensagem é o main.js.
 */

export class Rede {
  /**
   * @param {object} callbacks
   * @param {(msg: object) => void} callbacks.aoMensagem  chamado a cada mensagem do servidor
   * @param {(info: {abriu: boolean}) => void} callbacks.aoFechar  chamado quando o SERVIDOR/rede
   *        encerra a conexão (não é chamado quando o próprio jogador chama sair())
   */
  constructor({ aoMensagem, aoFechar }) {
    this.aoMensagem = aoMensagem;
    this.aoFechar = aoFechar;
    this.ws = null;
  }

  /** Abre a conexão e, assim que ela abrir, pede para entrar (ou criar) a sala. */
  entrar({ sala, nome, seed, tamanho, duracao, eventos, geracao }) {
    this.sair(); // garante que não há conexão antiga aberta

    const protocolo = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${protocolo}://${location.host}`);
    let abriu = false;
    this.ws = ws;

    ws.addEventListener("open", () => {
      abriu = true;
      this.enviar({ tipo: "entrar", sala, nome, seed, tamanho, duracao, eventos, geracao });
    });

    ws.addEventListener("message", (evento) => {
      if (this.ws !== ws) return;
      let msg;
      try {
        msg = JSON.parse(evento.data);
      } catch {
        return;
      }
      this.aoMensagem(msg);
    });

    ws.addEventListener("close", () => {
      // Se this.ws mudou, foi o próprio jogador que saiu: não precisa avisar
      if (this.ws !== ws) return;
      this.ws = null;
      this.aoFechar({ abriu });
    });
  }

  /** Envia um objeto JSON ao servidor (ignora se não houver conexão aberta). */
  enviar(objeto) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(objeto));
    }
  }

  /** Fecha a conexão por iniciativa do jogador. */
  sair() {
    const ws = this.ws;
    this.ws = null;
    if (ws) ws.close();
  }
}
