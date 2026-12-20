# Mapper — jogo online

Jogo em HTML/JS/CSS com mapas gerados por seed e salas multiplayer via WebSocket.

## Como rodar

```bash
npm install
npm start
```

Abra `http://localhost:3000`. Amigos na mesma rede Wi-Fi acessam pelo endereço
"Na mesma rede" que o servidor mostra no terminal.

## Regras do jogo

- **Sala:** código novo = você vira **host** e define seed e tamanho; código existente = **guest**.
  Se o host sai, a sala fecha. Se um guest sai, as construções dele somem junto.
- **Neste bloco:** cada bloco tem `nada`, `árvore`, `animais` ou `pedra` (definido pela seed) ou uma construção.
- **Casa:** cada jogador nasce num bloco próprio, e é nele que fica a casa (não pode ser destruída).
  A casa tem armazenamento próprio e fabrica ferramentas.
- **Ações de coleta:** só funcionam em blocos com algo (árvore, animais, pedra). Exceções: gelo na neve
  e areia na praia/deserto. Algumas exigem ferramenta no inventário (machado, picareta, vara de pesca, lança).
- **Construções:** só em blocos `nada` (e fora da água). Podem ser melhoradas (mais espaços) ou destruídas
  (voltam ao inventário no nível básico). Materiais saem do inventário e do armazenamento da casa.
- **Árvore de habilidades:** libera novas receitas (campo `desbloqueia`).

## Estrutura

```
server.js            servidor HTTP + WebSocket (salas, host/guest, movimento, CONSTRUÇÕES)
public/
  index.html
  css/style.css
  js/
    main.js          liga tudo (rede, jogo, abas)
    config.js        dados: biomas, itens, conteúdos, construções e receitas (usado também pelo servidor)
    mundo.js         geração do mapa (ruído, biomas, rios, conteúdo) — usado também pelo servidor
    rede.js          cliente WebSocket
    jogo.js          estado da partida, construções e grade 5x5
    inventario.js    classe Inventario (jogador e armazenamentos)
    armazenamento.js painel de armazenamento da casa/baú
    construcoes.js   fabricar, construir, melhorar e destruir (cliente)
    acoes.js         painel de ações do bloco atual (lista ACOES)
    habilidades.js   árvore de missões (grafo, lista ARVORE)
    ui.js            barra da sala, lista de jogadores, avisos
    util.js          funções genéricas
```

## Onde mexer

- Novas ações de coleta: `ACOES` em `acoes.js`.
- Novas ferramentas/construções: `RECEITAS_ITENS` e `CONSTRUCOES` em `config.js`
  (e uma missão com `desbloqueia` em `ARVORE`, `habilidades.js`).
- Construções de todos os jogadores, para mecânicas futuras: `sala.construcoes` (servidor, por dono) e
  `obterConstrucoes()` (`jogo.js`, cliente).
