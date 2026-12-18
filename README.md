# Mapper — jogo online

Jogo em HTML/JS/CSS com mapas gerados por seed e salas multiplayer via WebSocket.

## Como rodar

```bash
npm install
npm start
```

Abra `http://localhost:3000`. Amigos na mesma rede Wi-Fi acessam pelo endereço
"Na mesma rede" que o servidor mostra no terminal.

## Como funciona a sala

- Digite um código de sala e clique em **Entrar / criar sala**.
- Se a sala não existe, você vira o **host** e define a seed e o tamanho do mapa.
- Se já existe, você entra como **guest** e usa o mundo do host.
- Se o host sair, a sala fecha e os guests voltam ao formulário.

## Estrutura

```
server.js            servidor HTTP + WebSocket (salas, host/guest, movimento)
public/
  index.html
  css/style.css
  js/
    main.js          liga tudo (rede, jogo, abas)
    config.js        constantes (biomas, limiares, itens, tamanhos)
    mundo.js         geração do mapa (ruído, biomas, rios)
    rede.js          cliente WebSocket
    jogo.js          estado da partida e grade 5x5
    inventario.js    slots de itens (1 a 20 por slot)
    acoes.js         ações do bloco atual (lista ACOES)
    habilidades.js   árvore de missões (grafo, lista ARVORE)
    ui.js            barra da sala, lista de jogadores, avisos
    util.js          funções genéricas
```

Para criar novas ações, edite `ACOES` em `acoes.js`; para novas missões, `ARVORE` em
`habilidades.js` (liste sempre os pais antes dos filhos).
