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

await teste("menu em tela cheia: atalho J registrado, abre, alterna e volta ao tamanho de antes", async () => {
  await iniciar();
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
});

await teste("menu em tela cheia: categorias no alto só com os tipos que têm páginas, e filtro pela categoria", async () => {
  await iniciar();
  for (const t of ["quest", "quest", "person", "shop"]) await N.criarTipo(t);
  const app = new JournalApp();
  let html = await app._renderHTML();
  ok(!html.includes("jm-codex-topo") && html.includes('class="jm-codex-btn"'), "janela comum: sem o topo, com o botão que abre o menu");
  app.modoMenu = true;
  html = await app._renderHTML();
  ok(html.includes("jm-codex-topo") && html.includes("jm-codex-raiz") && !html.includes('class="jm-codex-btn"'), "menu: com o topo, sem o botão de abrir");
  const cats = [...html.matchAll(/data-action="menuGrupo" data-grupo="(\w+)"/g)].map((m) => m[1]);
  igual(cats, ["todos", "quest", "person", "shop"], "categorias na ordem do menu, só as que têm páginas");
  ok(/data-grupo="quest"><i[^>]*><\/i><span>Missões<\/span><small>2<\/small>/.test(html), "a categoria mostra quantas páginas tem");
  for (const id of ["__linha", "__jornais", "__regras"]) ok(html.includes(`class="jm-codex-cat " data-action="abrirEspecial" data-id="${id}"`), `painel ${id} no alto`);
  ok(!html.includes('data-id="__nexus"'), "Nexus desligado não aparece");

  JournalApp._menuGrupo.call(app, null, { dataset: { grupo: "quest" } });
  ok(app.grupo === "quest" && app.listaAberta === true, "a categoria filtra a lista e abre a gaveta (na janela estreita)");
  html = await app._renderHTML();
  ok(/jm-codex-cat ativo" data-action="menuGrupo" data-grupo="quest"/.test(html), "a categoria escolhida fica marcada");
});

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
