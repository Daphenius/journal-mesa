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

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
