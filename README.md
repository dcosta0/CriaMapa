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

- **Sala:** código novo = você vira **host** e define seed, tamanho e **duração (1–60 min)**; código existente = **guest**
  (usa o mundo e a duração do host). Se o host sai, a sala fecha. Se um guest sai, as construções dele somem junto.
- **Tempo e pontos:** o relógio começa quando o mundo é criado. Ao acabar, todos voltam à tela inicial com o **placar**
  no topo (vencedor = mais pontos). Cada construção vale pontos conforme o nível (`pontos` em `CONSTRUCOES`,
  config.js); melhorar (inclusive a casa) aumenta; destruir remove os pontos dela.
- **Neste bloco:** cada bloco tem `nada`, `árvore`, `animais` ou `pedra` (definido pela seed) ou uma construção.
- **Esgotar objetos:** coletar de árvore/pedra/animais tem chance (`chanceDestruir`, em `ACOES_COLETA`) de o objeto sumir
  do bloco (para todos). Quebrar pedra com picareta tem 5% de render pedra rara ou joia rara.
- **Casa:** nasce no bloco do jogador (indestrutível), com armazenamento e fabricação. Melhorar a casa libera receitas
  novas (`nivelCasa` em `RECEITAS_ITENS`).
- **Construções:** são fabricadas na casa (viram item no inventário) e depois **colocadas** no bloco. Em `nada`
  (pedreira também em `pedra`, começando no nível 2). Tipos: armazém, pedreira (gera pedra), plantação (gera frutas;
  em planície começa no nível 2), porto, monumento e templo (só pontos).
- **Refinaria:** 3 espaços (combustível madeira/carvão, item a cozinhar, resultado) e barra de potência
  (madeira +1, carvão +4; cozinhar gasta 2, instantâneo). Receitas em `REFINARIA` (config.js).
- **Pesca:** perto do oceano (raio de 1 bloco) dá para pescar com a vara: 20% de chance, 1–3 peixes, 3s de espera.
- **Velocidade:** 0,8s por passo (0,6s com sapato, 1s no oceano). Aplicada pelo servidor, sem aviso ao jogador.
- **Blocos especiais (sem dono):** raros, gerados com o mundo. Monumento e templo guardam 4 espaços de itens que
  qualquer jogador pode pegar; o mercador tem 3 trocas justas (tabela `VALOR_TROCA`), cada uma com 5 usos no total.
  Ninguém pode construir, melhorar ou destruir esses blocos.
- **Oceano:** só se entra no oceano a partir de um **porto** (construído ao lado do oceano, exige a habilidade Navegação).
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
    armazenamento.js painel de armazenamento da casa/armazém
    regras.js        regras puras compartilhadas cliente/servidor (colocação, oceano, pontos)
    refinaria.js     estado e regras da refinaria
    producao.js      produção automática (pedreira e plantação)
    construcoes.js   fabricar, colocar, melhorar e destruir (cliente)
    acoes.js         painel de ações do bloco atual
    habilidades.js   árvore de missões (grafo, lista ARVORE)
    ui.js            barra da sala, lista de jogadores, avisos
    util.js          funções genéricas
```

## Onde mexer

- Novas ações de coleta: `ACOES_COLETA` em `config.js`.
- Novas ferramentas/construções: `RECEITAS_ITENS` e `CONSTRUCOES` em `config.js`
  (e uma missão com `desbloqueia` em `ARVORE`, `habilidades.js`).
- Construções de todos os jogadores, para mecânicas futuras: `sala.construcoes` (servidor, por dono) e
  `obterConstrucoes()` (`jogo.js`, cliente).
