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
- **Pedreira:** a cada ciclo, 10% de poeira; nos 90% restantes sai pedra, carvão, cobre, ferro, pedra rara ou joia rara
  (tabela em `CONSTRUCOES.pedreira.producao`). Se os 2 espaços estiverem cheios, a poeira abre um espaço temporário.
- **Aterro sanitário:** 8 espaços; a cada 30s destrói tudo o que guarda e dá 2 pontos por unidade (gelo e areia: 0).
- **Fazenda:** custa 4 madeiras + 4 carnes + 2 frutas (habilidade Agricultor, junto com a plantação); sem melhorias; só em planície, floresta ou praia. 4 espaços **só de coleta**; a cada 8s gera 1 carne, 1–2 frutas ou 1–2 madeiras (33% cada) ou, no 1% restante, 1–2 peixes.
- **Acampamento:** 15 madeiras + 3 carvões (habilidade **Caçador**: visitar 5 blocos de animais diferentes; ela também libera lança e sapato); sem melhorias. Cria o item **serviço** de duas formas (2 refeições ou 20 frutas) e tem 10 espaços **só de coleta**, onde chega o que as missões trazem. Um acampamento faz uma missão por vez e não pode ser destruído durante ela. Todas as missões são animadas no mapa (1 bloco por segundo, `SAQUE.segPorBloco`).
- **Saqueadores (🥷):** custam 1 serviço. O painel mostra só *Cancelar* e uma ação por construção de **outros jogadores** que guarde itens (armazém, pedreira, plantação, fazenda, aterro, acampamento; nunca casas nem refinarias). O servidor sorteia o sucesso (75%) **na chegada**; se der certo, levam até 8 unidades aleatórias, entregues no acampamento quando voltam.
- **Guerreiros (🤺):** custam 3 serviços + 1 lança + 1 picareta (`GUERREIROS`). Mesmo menu de alvos, mas podem atacar **qualquer** construção de outro jogador (menos casas e blocos naturais, e nada em bioma de oceano). Com 60% de chance (sorteada na chegada) a construção é **destruída**: os itens dela se perdem e o dono perde os pontos dela.
- **Exploradores (🧗):** custam 1 serviço + 1 picareta + 1 machado (`EXPLORADORES`). Percorrem os blocos em volta do acampamento (3x3, depois 4x4, 5x5 e 6x6; nas áreas pares o bloco extra fica à direita e abaixo) e **removem do mapa** o que der para coletar: pedra (2 golpes de picareta, mesmos ganhos e chances do jogador), árvore (4–8 madeiras **ou** 4–10 frutas) e animais (2–4 carnes + 2–4 peles). Árvore só onde dá para cortar e animais só onde dá para caçar (cacto e peixes não). Construções, monumentos e templos não são afetados. Ao juntar 30 itens ou mais param na hora e voltam.
  Regras em `config.js`; lógica em `saque.js`, `tratarSaque`/`tratarAtaque`/`tratarExplorar` (server.js) e `regras.js`.
- **Atalhos:** sem ações no bloco, aparece um atalho vazio (não faz nada) para o layout não ficar mudando.
- **Movimento:** setas ou W A S D.
  Sem melhorias.
- **Armazém:** o conteúdo fica no servidor e qualquer jogador pode guardar e retirar itens; só o dono melhora ou destrói
  (e só vazio).
- **Atalhos:** à direita do mapa, um botão (só o emoji) para cada ação do bloco atual, igual ao painel de baixo.
- **Inventário:** 8 espaços (`SLOTS_INVENTARIO`).
- **Refinaria:** 3 espaços (combustível madeira/carvão, item a cozinhar, resultado) e barra de potência
  (madeira +1, carvão +4; cozinhar gasta 2, instantâneo). Receitas em `REFINARIA` (config.js).
- **Pesca:** perto do oceano (raio de 1 bloco) dá para pescar com a vara: 20% de chance, 1–3 peixes, 3s de espera.
- **Velocidade:** 0,8s por passo (0,6s com sapato, 1s no oceano). Aplicada pelo servidor, sem aviso ao jogador.
- **Blocos especiais (sem dono):** raros, gerados com o mundo. Monumento e templo guardam 4 espaços de itens que
  qualquer jogador pode pegar; o mercador tem 3 trocas justas (tabela `VALOR_TROCA`), cada uma com 5 usos no total.
  Ninguém pode construir, melhorar ou destruir esses blocos.
- **Árvore natalina 🎄:** se um bloco especial nascer na **neve**, ele vira uma árvore natalina (no lugar de monumento, templo ou mercador). Só tem a ação *Pegar presente*: um item aleatório de 1 a 5 unidades, **um por jogador** (`PRESENTE_NATALINO`, config.js). Não pode ser construída nem derrubada e não tem outras ações (nem gelo), mas **recebe decorações**. Habilidade **Feliz Natal** (depois de Alpinista): decorar uma árvore natalina com um 🎁 presente do bazar dá **5 pontos** (uma vez por jogador; o servidor paga).
- **Bazar 🏪:** liberado pela habilidade **Andarilho**; custa 4 madeiras, 4 cactos e 4 gelos; sem melhoria (4 pontos ao construir). Fabrica com materiais do **inventário** (`RECEITAS_BAZAR`, config.js): 🌻 girassol, 🌷 tulipa, 🌹 rosa e 🌼 margarida (1 fruta cada), 🎁 presente (1 tinta + 1 madeira; decoração, diferente do presente da árvore natalina) e 🧭 bússola (2 ferros cozidos, 1 por jogador).
- **Decorações:** itens com `decoracao: true`. Qualquer jogador pode pôr uma em **qualquer bloco** (inclusive a árvore natalina), até `MAX_DECORACOES_POR_BLOCO` (4); aparecem como emojis no canto inferior esquerdo do bloco, todos veem e qualquer um pode coletar (inclusive as dos outros). Servidor: `decorar` / `coletar_decoracao` → `decoracao_atualizada`; quem entra recebe `decoracoes` no `entrou`.
- **Bússola 🧭:** com ela no inventário, o topo do mapa mostra sempre a coordenada da sua casa.
- **Inventário (botão direito):** manda 1 unidade do slot para outro espaço — um slot do mesmo item que não esteja cheio ou, se não houver, um espaço vazio.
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
    saque.js         saqueadores do acampamento (animação, roubo e entrega)
    producao.js      produção automática (pedreira, plantação e fazenda)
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
