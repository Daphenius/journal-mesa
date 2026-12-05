/* Testes da janela em telas estreitas e no toque (6.0): gaveta da lista, botão "⋮" e "Mover para a pasta…".
 * Usa o Foundry simulado de foundry-simulado.mjs — confere o HTML montado e os dados, não o desenho na tela
 * (o layout é CSS e o toque longo é do navegador; o autor testa os dois no Foundry real).
 * Rodar na pasta do módulo:  node tests/janela.test.mjs */
import * as F from "./foundry-simulado.mjs";
F.instalar(); F.novoMundo();
await import("../scripts/journal.js");
const N = await import("../scripts/nucleo.js");
const { JournalApp } = await import("../scripts/partes/janela.js");

let passou = 0, falhou = 0;
function ok(cond, msg) { if (cond) passou++; else { falhou++; console.log("FALHOU:", msg); } }
const igual = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg} — esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);
async function teste(nome, fn) {
  const antes = falhou;
  try { await fn(); } catch (err) { falhou++; console.log("ERRO em", nome, err.stack?.split("\n").slice(0, 4).join("\n")); }
  console.log(`${falhou === antes ? "PASS" : "FAIL"} ${nome}`);
}
async function iniciar() {
  F.novoMundo();
  F.Hooks.callAll("init"); F.Hooks.callAll("i18nInit");
}
const JOG = "JOGADORJOGADOR01";
const pasta = (name, folder = null) => F.Folder.create({ name, type: "JournalEntry", folder, sorting: "m" });
const contar = (html, trecho) => html.split(trecho).length - 1;

await teste("janela estreita: botão da lista, fundo da gaveta e estado aberto/fechado no HTML", async () => {
  await iniciar();
  const { entry } = await N.criarTipo("person");
  const app = new JournalApp();
  let html = await app._renderHTML();
  ok(html.includes("jm-sem-pagina"), "sem página aberta, a raiz avisa o CSS (a lista ocupa a janela estreita)");
  ok(contar(html, 'data-action="alternarLista"') === 2, "botão da lista e fundo da gaveta chamam alternarLista");
  ok(html.includes("jm-lista-btn") && html.includes("jm-lateral-fundo"), "botão e fundo estão no HTML");
  ok(typeof JournalApp.DEFAULT_OPTIONS.actions.alternarLista === "function", "ação alternarLista registrada");
  ok(typeof JournalApp.DEFAULT_OPTIONS.actions.menuItem === "function", "ação menuItem registrada");

  JournalApp._alternarLista.call(app);
  ok(app.listaAberta === true, "alternarLista abre a gaveta");
  html = await app._renderHTML();
  ok(html.includes("jm-lista-aberta"), "gaveta aberta continua aberta quando a janela redesenha");

  app.abrirPagina(entry.id);
  ok(app.listaAberta === false, "abrir uma página fecha a gaveta");
  html = await app._renderHTML();
  ok(!html.includes("jm-lista-aberta") && !html.includes("jm-sem-pagina"), "com página aberta e gaveta fechada, sem as duas marcas");

  JournalApp._alternarLista.call(app);
  JournalApp._abrirEspecial.call(app, null, { dataset: { id: "__linha" } });
  ok(app.listaAberta === false, "abrir a Linha do tempo pelo rodapé também fecha a gaveta");
});

await teste("botão ⋮: toda página da lista tem; pastas só para o mestre", async () => {
  await iniciar();
  const p = await pasta("Cidade");
  const { entry: a } = await N.criarTipo("person", p.id);
  const { entry: b } = await N.criarTipo("place");
  for (const e of [a, b]) await e.update({ "ownership.default": 2 });
  await game.settings.set(N.MOD, "pastasAbertas", [p.id]);
  let html = await new JournalApp()._renderHTML();
  ok(contar(html, 'class="jm-mais"') === 3, `mestre: 2 páginas + 1 pasta com ⋮ (veio ${contar(html, 'class="jm-mais"')})`);
  game.user = F.mundo.users.get(JOG);
  html = await new JournalApp()._renderHTML();
  ok(contar(html, 'class="jm-mais"') === 2, `jogador: só as 2 páginas com ⋮ (veio ${contar(html, 'class="jm-mais"')})`);
});

await teste("Mover para a pasta…: lista de destinos e mudança de pasta", async () => {
  await iniciar();
  const cidade = await pasta("Cidade");
  const taverna = await pasta("Taverna", cidade.id);
  const missoes = await pasta("Missões");
  const { entry } = await N.criarTipo("person", taverna.id);
  const app = new JournalApp();

  // página: escolhe "Missões"
  F.dialogos.respostas.push(missoes.id);
  await app._escolherPasta(entry);
  ok(entry.folder?.id === missoes.id, "a página foi para a pasta escolhida");
  const cfg = F.dialogos.registro.at(-1).cfg;
  ok(cfg.content.includes("Cidade / Taverna"), "a lista mostra o caminho completo das subpastas");
  ok(cfg.content.includes(`value="${missoes.id}"`) && cfg.content.includes('value=""'), "a lista tem as pastas e a raiz");

  // página: escolhe a raiz
  F.dialogos.respostas.push("");
  await app._escolherPasta(entry);
  ok((entry.folder?.id ?? null) === null, "escolher 'Sem pasta' leva a página para a raiz");

  // cancelar não muda nada
  F.dialogos.respostas.push(null);
  await app._escolherPasta(entry);
  ok((entry.folder?.id ?? null) === null, "cancelar não move");

  // pasta: não aparece ela mesma nem as que estão dentro dela
  F.dialogos.respostas.push(missoes.id);
  await app._escolherPasta(cidade);
  const lista = F.dialogos.registro.at(-1).cfg.content;
  ok(!lista.includes(`value="${cidade.id}"`) && !lista.includes(`value="${taverna.id}"`), "uma pasta não pode ir para dentro dela mesma nem de uma subpasta sua");
  ok(cidade.folder?.id === missoes.id, "a pasta foi para dentro de Missões");
});

await teste("menu em tela cheia: desligado por padrão; o mestre liga nas configurações do mundo", async () => {
  await iniciar();
  ok(game.settings.get(N.MOD, "modoMenu") === false, "começa desligado");
  const app = N.obterJanela();
  app.rendered = false; app.modoMenu = false;
  let html = await app._renderHTML();
  ok(!html.includes('class="jm-codex-btn"'), "desligado: sem o botão que abre o menu");
  const atalho = game.keybindings._reg.get(`${N.MOD}.menuTelaCheia`);
  ok(atalho.onDown() === false, "desligado: a tecla não faz nada (fica livre para outros atalhos)");
  ok(N.alternarMenuJournal() === null && app.modoMenu === false, "desligado: a API só avisa");
  await app.abrirMenu();
  ok(app.modoMenu === false, "desligado: abrirMenu não entra no menu");
  await game.settings.set(N.MOD, "modoMenu", true);
  html = await app._renderHTML();
  ok(html.includes('class="jm-codex-btn"'), "ligado: o botão aparece nas abas");
});

await teste("menu em tela cheia: atalho J registrado, abre, alterna e volta ao tamanho de antes", async () => {
  await iniciar();
  await game.settings.set(N.MOD, "modoMenu", true);
  const atalho = game.keybindings._reg.get(`${N.MOD}.menuTelaCheia`);
  ok(atalho && atalho.editable?.[0]?.key === "KeyJ", "atalho registrado com J como padrão (o jogador troca em Configurar controles)");
  ok(atalho?.name?.startsWith("JMESA.") && atalho?.hint?.startsWith("JMESA."), "nome e dica do atalho são chaves de idioma");

  const app = N.obterJanela();
  app.rendered = false; app.modoMenu = false;
  app.position = { left: 100, top: 50, width: 1060, height: 760 };
  N.alternarMenuJournal();
  await new Promise((r) => setTimeout(r, 0));
  ok(app.modoMenu === true, "o atalho com a janela fechada abre o menu");
  igual(app.position, { left: 0, top: 0, width: window.innerWidth || 1280, height: window.innerHeight || 800 }, "o menu cobre a tela");
  igual(app._posAntes, { left: 100, top: 50, width: 1060, height: 760 }, "a posição de janela fica guardada");

  await app.sairDoMenu();
  ok(app.modoMenu === false, "o botão de voltar sai do menu");
  igual(app.position, { left: 100, top: 50, width: 1060, height: 760 }, "e a janela volta ao tamanho de antes");

  await app.abrirMenu();
  app.rendered = true;
  N.alternarMenuJournal();   // com o menu aberto, o atalho fecha
  await new Promise((r) => setTimeout(r, 0));
  ok(app.rendered === false && app.modoMenu === false, "o atalho com o menu aberto fecha");
  igual(app.position, { left: 100, top: 50, width: 1060, height: 760 }, "fechar pelo menu deixa a próxima abertura com o tamanho de janela");

  await app.abrirMenu();
  await game.settings.set(N.MOD, "modoMenu", false);
  ok(app.modoMenu === false, "o mestre desligar a opção tira quem está no menu");
});

await teste("menu em tela cheia: as sete seções no alto; Missões e História filtram a lista", async () => {
  await iniciar();
  await game.settings.set(N.MOD, "modoMenu", true);
  const m1 = (await N.criarTipo("quest")).entry; await N.criarTipo("quest");
  const npc = (await N.criarTipo("person")).entry; await N.criarTipo("place");
  const app = new JournalApp();
  let html = await app._renderHTML();
  ok(!html.includes("jm-codex-topo") && html.includes('class="jm-codex-btn"'), "janela comum: sem o topo, com o botão que abre o menu");
  app.modoMenu = true;
  html = await app._renderHTML();
  ok(html.includes("jm-codex-topo") && html.includes("jm-codex-raiz") && !html.includes('class="jm-codex-btn"'), "menu: com o topo, sem o botão de abrir");
  const nav = html.slice(html.indexOf("jm-codex-nav"), html.indexOf("jm-codex-acoes"));
  const rotulos = [...nav.matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]);
  igual(rotulos, ["Missões", "História", "Linha do tempo", "Mapas", "Conquistas", "Meu Diário", "Diário de Grupo"], "as sete seções, nesta ordem");
  ok(/data-secao="missoes"><i[^>]*><\/i><span>Missões<\/span><small>2<\/small>/.test(nav), "Missões mostra quantas missões há");
  ok(/data-secao="historia"><i[^>]*><\/i><span>História<\/span><small>2<\/small>/.test(nav), "História conta o resto");
  for (const id of ["__linha", "__mapas", "__conquistas", "__meudiario", "__grupo"]) ok(nav.includes(`data-action="abrirEspecial" data-id="${id}"`), `seção ${id} abre o painel`);
  ok(!nav.includes("__jornais") && !nav.includes("__regras"), "Jornais e Regras ficam no rodapé da lista, fora do alto");
  ok(html.includes(`data-id="${npc.id}"`) && !html.includes(`data-id="${m1.id}" draggable`), "começa em História: a lista não mostra missões");
  ok(html.includes("jm-capa") && html.includes("jm-capa-cartao"), "sem página aberta, o centro mostra a capa da seção");

  JournalApp._menuSecao.call(app, null, { dataset: { secao: "missoes" } });
  ok(app.secao === "missoes" && app.listaAberta === true, "Missões filtra a lista e abre a gaveta (na janela estreita)");
  html = await app._renderHTML();
  ok(html.includes(`data-id="${m1.id}" draggable`) && !html.includes(`data-id="${npc.id}" draggable`), "a lista agora só tem missões");
  ok(/jm-codex-cat ativo" data-action="menuSecao" data-secao="missoes"/.test(html), "a seção escolhida fica marcada");

  await app.abrirPagina(npc.id);
  app.modoMenu = true;
  html = await app._renderHTML();
  ok(/jm-codex-cat ativo" data-action="menuSecao" data-secao="historia"/.test(html), "com um NPC aberto, História fica marcada");
  ok(html.includes('data-action="moverPasta"'), "ferramentas da página: Mover para a pasta no cabeçalho");
  JournalApp._menuSecao.call(app, null, { dataset: { secao: "missoes" } });
  ok(app.ativa === null, "trocar para Missões sem missão aberta mostra a capa (a aba do NPC continua aberta)");
  ok(app.abas.includes(npc.id), "a aba do NPC não fecha");
});

await teste("menu em tela cheia: Mapas mostra as cenas (o jogador só as da navegação)", async () => {
  await iniciar();
  const { Colecao } = F;
  const cena = (id, nome, extra = {}) => ({ id, name: nome, navName: "", thumb: `t/${id}.webp`, navigation: true, active: false, isView: false, sort: 0, folder: null,
    testUserPermission: () => true, vistas: 0, async view() { this.vistas++; }, async activate() { this.active = true; }, ...extra });
  const scenes = new Colecao();
  for (const s of [cena("C1", "Taverna", { active: true }), cena("C2", "Masmorra secreta", { navigation: false }), cena("C3", "Floresta", { folder: { name: "Capítulo 1", folder: null } })]) scenes.set(s.id, s);
  game.scenes = scenes;
  const { PAGINAS } = await import("../scripts/paginas/index.js");
  let html = await PAGINAS.__mapas.html();
  ok(html.includes("Taverna") && html.includes("Masmorra secreta") && html.includes("Capítulo 1"), "mestre vê todas, agrupadas pela pasta");
  ok(html.includes('data-action="mapaAtivar"') && html.includes('data-action="mapaConfigurar"'), "mestre tem ativar e configurar");
  const app = new JournalApp();
  await PAGINAS.__mapas.acoes.mapaVer(app, null, { dataset: { id: "C3" } });
  ok(scenes.get("C3").vistas === 1, "clicar na cena chama scene.view() (nativo)");
  game.user = game.users.get(JOG);
  html = await PAGINAS.__mapas.html();
  ok(html.includes("Taverna") && html.includes("Floresta") && !html.includes("Masmorra secreta"), "jogador não vê cena fora da navegação");
  ok(!html.includes('data-action="mapaAtivar"'), "jogador não tem os controles do mestre");
  game.scenes = { current: null };
});

await teste("menu em tela cheia: Conquistas (o mestre entrega, o chat anuncia, a secreta fica escondida)", async () => {
  await iniciar();
  const { PAGINAS } = await import("../scripts/paginas/index.js");
  const C = PAGINAS.__conquistas;
  await game.settings.set(N.MOD, "conquistas", [
    { id: "a1", nome: "Primeiro sangue", descricao: "Vença o primeiro combate", img: "", secreta: false, donos: {} },
    { id: "a2", nome: "O segredo do poço", descricao: "Descubra o que há no poço", img: "", secreta: true, donos: {} }
  ]);
  let html = C.html();
  ok(html.includes('data-action="conquistaDar"') && html.includes('data-action="conquistaNova"'), "mestre cria e entrega");
  const app = new JournalApp();
  const antes = F.mundo.messages.length;
  await C.acoes.conquistaDar(app, null, { dataset: { id: "a1", user: JOG } });
  ok(!!game.settings.get(N.MOD, "conquistas")[0].donos[JOG], "a conquista foi para o jogador");
  ok(F.mundo.messages.length === antes + 1 && F.mundo.messages.at(-1).content.includes("Primeiro sangue"), "a entrega sai no chat");
  game.user = game.users.get(JOG);
  html = C.html();
  ok(html.includes("1 / 2") && html.includes("Primeiro sangue"), "jogador vê o progresso");
  ok(!html.includes("O segredo do poço") && html.includes("Conquista secreta"), "a secreta que falta aparece como Conquista secreta");
  ok(!html.includes('data-action="conquistaDar"'), "jogador não entrega conquistas");
});

await teste("menu em tela cheia: Meu Diário e Diário de Grupo (o jogador pede, o mestre cria; anotações são páginas nativas)", async () => {
  await iniciar();
  const { PAGINAS } = await import("../scripts/paginas/index.js");
  const D = await import("../scripts/paginas/diarios.js");
  ok(!(await PAGINAS.__meudiario.html()).includes("jm-anotacao"), "sem diário: só o botão de criar");
  await N.pedir("diario", { userId: JOG, tipo: "meu" });
  const meu = D.diarioDe(JOG);
  ok(!!meu, "o pedido do jogador criou o diário dele");
  ok(meu?._source.ownership?.[JOG] === 3 && (meu?._source.ownership?.default ?? 0) === 0, "só o jogador é dono (os outros não veem)");
  await N.pedir("diario", { userId: JOG, tipo: "meu" });
  ok(game.journal.filter((j) => j.flags?.[N.MOD]?.diarioDe === JOG).length === 1, "pedir de novo não cria outro");
  await N.pedir("diario", { userId: JOG, tipo: "grupo" });
  const grupo = D.diarioDoGrupo();
  ok(grupo?._source.ownership?.default === 3, "o Diário de Grupo é de todos os jogadores");
  await N.pedir("diario", { userId: JOG, tipo: "qualquer" });
  ok(game.journal.size === 2, "pedido com tipo inválido é recusado");

  game.user = game.users.get(JOG);
  await D.novaAnotacao(meu);
  const html = await PAGINAS.__meudiario.html();
  ok(html.includes("jm-anotacao") && html.includes('data-action="diarioNova"'), "a anotação aparece, com o botão de nova");
  ok(meu.pages.contents[0]?.flags?.[N.MOD]?.autor === JOG, "a anotação guarda quem escreveu");

  game.user = game.users.get("GMGMGMGMGMGMGMGM");
  const app = new JournalApp();
  app.modoMenu = true;
  const lista = await app._renderHTML();
  ok(!lista.includes(`data-id="${meu.id}" draggable`) && !lista.includes(`data-id="${grupo.id}" draggable`), "os diários ficam fora da lista de História");
});

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
