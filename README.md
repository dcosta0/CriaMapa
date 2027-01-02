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
<<<<<<< HEAD
- **Fazenda:** custa 4 madeiras + 4 carnes + 2 frutas (habilidade Agricultor, junto com a plantação); sem melhorias; só em planície, floresta ou praia. 4 espaços **só de coleta**; a cada 8s gera 1 carne, 1–2 frutas, 1–2 madeiras ou 1 🐴 cavalo (24,75% cada) ou, no 1% restante, 1–2 peixes.
=======
- **Fazenda:** custa 4 madeiras + 4 carnes + 2 frutas (habilidade Agricultor, junto com a plantação); sem melhorias; só em planície, floresta ou praia. 4 espaços **só de coleta**; a cada 8s gera 1 carne, 1–2 frutas ou 1–2 madeiras (33% cada) ou, no 1% restante, 1–2 peixes.
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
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
<<<<<<< HEAD
- **Oficina 🔧:** custa 2 ferros + 5 pedras + 1 picareta (sem habilidade; aparece já na casa nível 1). Nível 1 (3 pontos): repete as ações de fabricar da casa nível 1, com material do inventário. Melhorar para o nível 2 (2 carvões + 5 pedras, 6 pontos) libera `RECEITAS_OFICINA`: 🐎 montaria (1 cavalo + 4 frutas), ⚙️ engrenagem (2 ferros cozidos), 🔒 cadeado (2 ferros cozidos + 1 pedra rara) e 📶 wi-fi (1 pedra rara + 5 cobres cozidos).
- **Casa nível 1:** também fabrica 1 madeira por 3 cactos. Monumento e templo passam a ser feitos na casa nível 3 (ainda exigem as habilidades).
- **Exploradores:** ao quebrar pedra sorteiam como o jogador (ação da picareta × `picaretadas`); em árvore de deserto coletam cacto (`EXPLORADORES.cacto`). Cavalos e baleias não mudam.
- **Sala "teste":** se o código da sala for `teste` (maiúsculas/minúsculas tanto faz), todos têm recursos ilimitados (os custos são ignorados e nada é gasto) e todas as habilidades concluídas. É só no cliente: `definirModoTeste` (inventario.js) e `concluirTodas` (habilidades.js).
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
- **Bazar 🏪:** liberado pela habilidade **Andarilho**; custa 4 madeiras, 4 cactos e 4 gelos; sem melhoria (4 pontos ao construir). Fabrica com materiais do **inventário** (`RECEITAS_BAZAR`, config.js): 🌻 girassol, 🌷 tulipa, 🌹 rosa e 🌼 margarida (1 fruta cada), 🎁 presente (1 tinta + 1 madeira; decoração, diferente do presente da árvore natalina) e 🧭 bússola (2 ferros cozidos, 1 por jogador).
- **Decorações:** itens com `decoracao: true`. Qualquer jogador pode pôr uma em **qualquer bloco** (inclusive a árvore natalina), até `MAX_DECORACOES_POR_BLOCO` (4); aparecem como emojis no canto inferior esquerdo do bloco, todos veem e qualquer um pode coletar (inclusive as dos outros). Servidor: `decorar` / `coletar_decoracao` → `decoracao_atualizada`; quem entra recebe `decoracoes` no `entrou`.
- **Bússola 🧭:** com ela no inventário, o topo do mapa mostra sempre a coordenada da sua casa.
- **Inventário (botão direito):** manda 1 unidade do slot para outro espaço — um slot do mesmo item que não esteja cheio ou, se não houver, um espaço vazio.
<<<<<<< HEAD
- **Nascimento aleatório:** host e convidados (e a casa) nascem num bloco aleatório que não seja rio nem oceano (`encontrarBlocoDeNascimento`, server.js).
- **Pontos ×10:** todos os pontos de construções/habilidades foram multiplicados por 10 (Feliz Natal = 50), menos os itens vendidos no aterro.
- **Melhorias independentes** (`melhorias` em cada construção, config.js): compradas à parte, dão pontos, valem enquanto a construção existir; destruída (por você ou atacada) volta sem melhorias. Armazém: Cofre (só o dono usa), Extensão inteligente (o armazém aparece sob o inventário; liga/desliga na aba de ações), Proteção contra roubos. Porto: adicionar pescaria (1–3 peixes/15 s, 2 espaços só de coleta). Refinaria: potência premium (dobra madeira e carvão). Pedreira: melhorar produção, melhorar armazenamento (8 espaços), descarte inteligente (montaria leva a poeira ao aterro a cada 1 min). Fazenda: 3 níveis de produção e destino inteligente (casa ou armazém). Aterro: reciclagem (pedra/joia rara 10, ferro/cobre 5, vidro 3). Plantação: rotação (madeira, cacto ou fruta).
- **Montarias:** `transporte.js` (animação e entrega; `TRANSPORTE.intervaloSeg` em config.js). Servidor: `saque_iniciar` autoriza o saque (proteção comprada durante o ataque não o afeta), `extensao`, `armazem_deposito`, `construcao_melhorada`.
- **Correio 📮:** liberado pela habilidade **Andarilho**; custa 1 serviço + 1 montaria + 3 madeiras (50 pontos, sem melhoria). Tem 4 espaços só de coleta. Em pé no seu correio, a ação **Escrever carta** abre um painel (só existe nessa situação) para escolher o destinatário e escrever até 300 caracteres. A carta chega à **casa** do outro jogador; botão direito numa carta (na casa ou no inventário) abre a leitura, com **Fechar** (ou Esc). Se a casa estiver cheia, a carta volta ao remetente e fica no correio dele (se não couber, no inventário). Cartas guardam a mensagem no próprio espaço (`naoEmpilha`), não podem ir para armazéns e o correio não é alvo de saque. Servidor: `carta_enviar` → `carta_recebida`; `carta_devolver` → `carta_devolvida`. Cliente: `correio.js`.
- **Floresta úmida 🌲:** dentro da faixa de floresta, umidade ≥ `LIMIARES.florestaUmida` (0,76) vira bioma `FLORESTA_UMIDA` (conteúdo `arvore_umida`, com as mesmas ações de coleta da árvore; exploradores também colhem). A célula guarda `elevacao`, `umidade` e `rio` para os eventos poderem refazer o bioma (`aplicarUmidade`, mundo.js).
- **Eventos naturais:** o host marca "Eventos naturais" ao criar a sala e escolhe o intervalo (padrão 120–200 s; limites em `EVENTOS_NATURAIS.limiteSeg`). A cada tempo aleatório nesse intervalo o servidor sorteia se algo acontece (`EVENTOS_NATURAIS.chance`, 70%) e qual evento, numa área aleatória: 🌧️ **chuva** (3×3, +umidade) e ⛈️ **tempestade** (6×6, mais umidade) refazem os biomas sem mudar o conteúdo dos blocos; 🌋 **terremoto** (3×3) danifica construções de jogadores (menos a casa): nenhuma ação, armazenamento, produção ou mecânica funciona até o dono usar **Consertar** (custo de 1–3 madeiras e 1–3 pedras, sorteado no terremoto); 🔥 **queimada** (3×3) apaga o conteúdo e as decorações dos blocos, menos as construções. Servidor: `evento_natural`, `consertar` → `construcao_consertada`; quem entra depois recebe o histórico de chuvas (`eventos`) e os blocos queimados (`alteracoes`). Para testes: variáveis `EVENTO_FORCADO` (tipo) e `EVENTO_CHANCE`.
- **Moinho 🌬️:** 10 madeiras + 2 ferros cozidos + 2 cobres cozidos (liberado pela habilidade **Agricultor**); vale 30 pontos + 20 por cada plantação ou fazenda (de qualquer jogador) a até 1 bloco (3×3). Nível 2 (1 engrenagem + 10 pedras) olha até 2 blocos (5×5). Pode ficar em cima de um rio, onde já nasce no nível 2. Pontos calculados em `pontosDaConstrucao(construcao, todas)` (regras.js).
- **Tipo de geração do mundo:** ao criar a sala há uma caixa de opções. **Ruído de valor fractal — fBm (normal)** é o sistema atual (elevação + umidade por ruído suave com seed, rios e oceano); **Totalmente aleatório** sorteia o bioma de cada bloco sozinho, sem padrão nenhum (mesma seed = mesmo mapa; chuva/tempestade não alteram esses blocos). Só vale para quem cria a sala; quem entra depois usa o tipo da sala. Config: `TIPOS_DE_GERACAO` (config.js); `gerarMundo(tamanho, seed, tipo)` (mundo.js); campo `geracao` em `entrar`/`entrou`.
- **Planície com manchas de bioma:** terceiro tipo de geração. O mundo todo começa planície; são sorteadas (1 a cada ~70 blocos) áreas de núcleo 2×2 ou 3×3 de outro bioma (menos rio) que se espalham em 1 ou 2 anéis ao redor (até 7×7), com chance menor a cada anel para a borda ficar suave e irregular. Manchas podem se sobrepor (a sorteada depois sobrescreve). Função `gerarMundoManchas` (mundo.js); blocos `fixo` (chuva/tempestade não mudam o bioma).
- **Territórios (diagrama de Voronoi):** quarto tipo de geração. Sorteia pontos-semente (1 a cada ~30 blocos, mínimo 2), cada um com um bioma (menos rio); cada bloco pertence ao território da semente mais próxima, com ruído de ±15% na distância para as fronteiras ficarem irregulares. Função `gerarMundoVoronoi` (mundo.js); blocos `fixo`.
- **Torre 🗼 e muros 🧱:** custa **4 pedras** (item fabricado na casa), desbloqueada na habilidade **Construtor**; pode ser colocada em qualquer lugar **menos no oceano** (no rio também). **Só o dono anda nela.** Em pé numa torre sua, a aba de ações lista **uma opção por torre sua em linha reta** (mesmo X ou mesmo Y): "Construir muros até a torre em (x, y)", com a quantidade de muros e o custo (**2 pedras por bloco de distância entre as duas**, sem contar os blocos das torres). Nenhum jogador passa por um muro, nem o dono. Não é possível construir se houver **oceano, construção (de qualquer jogador ou sem dono), outro muro ou um jogador parado** no caminho (nesses casos a opção nem aparece). **Destruir uma torre remove os muros ligados a ela** (as pedras não voltam). Torres valem 20 pontos e não têm melhorias. Config: `CONSTRUCOES.torre` e `MUROS` (config.js); regras: `opcoesDeMuro` (regras.js); servidor: `construir_muros` → `muros_adicionados` / `muros_removidos` (e `entrou.muros`).
- **Mercado de desafios 🎯:** todo jogador **começa com um** no inventário (sem receita; coloque em qualquer bloco "nada"; não dá pontos ao construir; volta ao inventário se destruído). Há **3 desafios por vez, iguais para todos** da sala: cada um pede de 1 a 5 itens diferentes (1 a 20 unidades de cada) e dá **pontos** (valor dos itens × `pontosPorValor`) **+ 1 a 3 itens de volta** (1 a 5 de cada). Quem entrega (em pé no próprio mercado) ganha os pontos e o desafio é trocado por outro para todos; se alguém concluir antes, o pedido é negado. Acampamentos não podem saquear nem atacar o mercado (`semSaque`/`semAtaque`). Config: `MERCADO_DESAFIOS` (config.js); servidor: `desafio_entregar` → `desafios_atualizados`.
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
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
<<<<<<< HEAD
    correio.js       cartas (escrever, receber, devolver e ler)
    transporte.js    montarias (descarte inteligente e destino inteligente)
=======
>>>>>>> 16ceac2bbc663a80158cffe48b25a871a36ee972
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
