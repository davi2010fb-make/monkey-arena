# Monkey Arena 🐒

Protótipo inicial de um jogo 3D multiplayer para navegador.

## O que já está no protótipo
- Lobby com criação de sala por código e entrada em sala.
- Limite de 10 jogadores e distribuição automática em equipes azul/vermelha.
- Personagem macaco 3D estilizado e engraçado.
- Personalização por peças (pelagem, roupa e acessório) e skins completas.
- Arena 3D low-poly gerada por código.
- Movimento WASD, câmera com mouse, chat e placar.
- Mecânica arcade de "tag" com esferas de tinta (não é simulação realista de armas).

## Requisitos
- Node.js 18 ou superior.
- Navegador moderno com WebGL.

## Como executar no Windows
1. Extraia o ZIP.
2. Abra a pasta `monkey-arena`.
3. Na barra de endereço do Explorador, digite `cmd` e aperte Enter.
4. Execute:
   ```bash
   npm install
   npm start
   ```
5. Abra `http://localhost:3000`.

Para testar com amigos na mesma rede, compartilhe o endereço local do PC servidor, por exemplo `http://192.168.0.10:3000`.
Para jogar pela internet, será necessário hospedar o servidor Node.js em um serviço que aceite aplicações persistentes e WebSocket.

## Controles
- WASD ou setas: mover.
- Mouse: olhar (clique na arena para capturar o mouse).
- Clique: lançar tinta / tentar marcar adversário próximo.
- Enter: abrir/fechar chat.

## Limitações conhecidas desta primeira versão
- É um protótipo inicial: não tem colisão avançada, animações completas, persistência de cosméticos, seleção de modos/mapas, nem reconexão.
- O teste de marcação é simplificado e validado no servidor por distância; a próxima etapa é implementar projéteis e colisões de forma consistente.
- Os jogadores entram no lobby e a sala é criada em memória. Reiniciar o servidor apaga as salas.
- Os recursos visuais são formas 3D procedurais, sem modelos externos.

## Próximas etapas sugeridas
1. Corrigir e validar a sincronização de posições e estado da partida.
2. Implementar colisão de cenário e projéteis arcade.
3. Adicionar seleção de mapas e modos.
4. Adicionar tela de resultado, animações e emotes.
5. Preparar hospedagem pública.
