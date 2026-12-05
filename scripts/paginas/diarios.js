/* Journal — Meu Diário e Diário de Grupo (6.1, menu em tela cheia).
 * São diários nativos do Foundry (JournalEntry com páginas de texto), marcados nas flags:
 *   flags["journal-mesa"].diarioDe = id do usuário   → Meu Diário (só o dono e o mestre leem)
 *   flags["journal-mesa"].diarioGrupo = true         → Diário de Grupo (todos os jogadores escrevem)
 * Cada anotação é uma página de texto; escrever usa o editor nativo da página. O jogador não cria
 * diários nem pastas por conta própria: pede ao mestre (pedido "diario", validado no núcleo). */
import { T } from "../idioma.js";
import { Tempo } from "../partes/calendario.js";
import { ACOES_GM } from "../partes/pechincha.js";
import { LV, MOD, aviso, ehGM, esc, obterPasta, pedir, podeVer } from "../nucleo.js";
import { paginaNativa } from "./comum.js";

const flag = (j, k) => j?.flags?.[MOD]?.[k];
const diarioDe = (userId) => game.journal.find((j) => flag(j, "diarioDe") === userId) ?? null;
const diarioDoGrupo = () => game.journal.find((j) => !!flag(j, "diarioGrupo")) ?? null;
/** Diários do menu (de alguém ou do grupo): ficam fora da seção História. */
const ehDiarioDoMenu = (j) => !!(flag(j, "diarioDe") || flag(j, "diarioGrupo"));

/** Cria (no mestre) o diário pedido, se ainda não existir. tipo: "meu" ou "grupo". */
async function criarDiario(tipo, userId) {
  if (tipo === "grupo") {
    const ja = diarioDoGrupo();
    if (ja) return ja;
    const pasta = await obterPasta("JournalEntry", T("Nucleo.Diarios"), "diarios");
    return JournalEntry.create({
      name: T("Comum.DiarioDeGrupo"), folder: pasta?.id ?? null,
      ownership: { default: LV().OWNER }, flags: { [MOD]: { diarioGrupo: true } }
    });
  }
  const ja = diarioDe(userId);
  if (ja) return ja;
  const u = game.users.get(userId);
  if (!u) return null;
  const pasta = await obterPasta("JournalEntry", T("Nucleo.Diarios"), "diarios");
  return JournalEntry.create({
    name: `${T("Geral.DiarioDe")} ${u.name}`, folder: pasta?.id ?? null,
    ownership: { default: LV().NONE, [userId]: LV().OWNER }, flags: { [MOD]: { diarioDe: userId } }
  });
}

/* pedido do jogador ao mestre (o núcleo confere o usuário e o tipo antes de chegar aqui) */
ACOES_GM.diario = async (msg) => {
  const e = await criarDiario(msg.tipo, msg.userId);
  if (e && msg.userId !== game.user.id) aviso(msg.userId, msg.tipo === "grupo" ? T("Geral.ODiarioDeGrupoEsta") : T("Geral.SeuDiarioEstaPronto"));
};

/** Nome de uma anotação nova: a data do mundo (com calendário) ou a data de hoje. */
function nomeDaAnotacao() {
  try { if (Tempo.ok()) return Tempo.texto(Tempo.hoje()); } catch { /* sem calendário */ }
  return new Date().toLocaleDateString(game.i18n?.lang || undefined);
}

async function novaAnotacao(entry) {
  if (!entry?.isOwner) return ui.notifications.warn(T("Geral.VoceNaoPodeEscreverNeste"));
  const sort = entry.pages.contents.reduce((mx, p) => Math.max(mx, p.sort ?? 0), 0) + 100000;
  const [p] = await entry.createEmbeddedDocuments("JournalEntryPage", [{
    name: nomeDaAnotacao(), type: "text", text: { content: "" }, sort,
    flags: { [MOD]: { autor: game.user.id, criadoEm: Date.now() } }
  }]);
  p?.sheet?.render(true);
  return p;
}

/** Anotações (páginas de texto) da mais nova para a mais antiga. */
async function anotacoes(entry, { mostrarAutor }) {
  const gm = ehGM();
  const paginas = entry.pages.contents.filter((p) => p.type === "text").sort((a, b) => (b.sort ?? 0) - (a.sort ?? 0));
  if (!paginas.length) return `<p class="jm-vazio jm-centro">${T("Geral.NenhumaAnotacaoAindaComeceCom")}</p>`;
  const blocos = [];
  for (const p of paginas) {
    const autorId = flag(p, "autor");
    const autor = mostrarAutor && autorId ? game.users.get(autorId)?.name : null;
    const podeApagar = gm || (entry.isOwner && (!mostrarAutor || autorId === game.user.id));
    blocos.push(`<article class="jm-anotacao" data-page-id="${p.id}">
      <header class="jm-anotacao-topo">
        <h3>${esc(p.name)}</h3>
        ${autor ? `<small class="jm-anotacao-autor"><i class="fa-solid fa-feather"></i> ${esc(autor)}</small>` : ""}
        <span class="jm-anotacao-ctrl">
          ${entry.isOwner ? `<a class="jm-mini-btn" data-action="diarioEditar" data-entry="${entry.id}" data-page="${p.id}" data-tooltip="${T("Geral.Escrever")}"><i class="fa-solid fa-pen"></i></a>` : ""}
          ${podeApagar ? `<a class="jm-mini-btn" data-action="diarioApagar" data-entry="${entry.id}" data-page="${p.id}" data-tooltip="${T("Geral.ApagarAnotacao")}"><i class="fa-solid fa-trash"></i></a>` : ""}
        </span>
      </header>
      ${await paginaNativa(p)}
    </article>`);
  }
  return blocos.join("");
}

function topo(icone, selo, titulo, dica, botoes = "") {
  return `<header class="jm-cabecalho jm-painel-topo"><div class="jm-cab-texto">
      <span class="jm-selo"><i class="${icone}"></i> ${selo}</span><h1 class="jm-titulo">${titulo}</h1>
      ${dica ? `<p class="jm-dica">${dica}</p>` : ""}</div>
    ${botoes ? `<div class="jm-cab-botoes">${botoes}</div>` : ""}</header>`;
}

const botaoNova = (entry) => entry?.isOwner
  ? `<button type="button" class="jm-acao-forte" data-action="diarioNova" data-entry="${entry.id}"><i class="fa-solid fa-plus"></i> ${T("Geral.NovaAnotacao")}</button>` : "";
const botaoAbrir = (entry) => entry
  ? `<button type="button" data-action="abrir" data-id="${entry.id}" data-tooltip="${T("Geral.AbrirComoPagina")}"><i class="fa-solid fa-book-open"></i></button>` : "";

const meuDiario = {
  tipo: "__meudiario",
  async html() {
    const gm = ehGM();
    const e = diarioDe(game.user.id);
    const icone = "fa-solid fa-feather-pointed";
    const cab = topo(icone, T("Comum.MeuDiario"), e ? esc(e.name) : T("Comum.MeuDiario"), T("Geral.SoVoceEOMestre"), [botaoNova(e), botaoAbrir(e)].join(""));
    const corpo = e ? await anotacoes(e, { mostrarAutor: false })
      : `<div class="jm-diario-vazio"><i class="${icone}"></i><p>${T("Geral.VoceAindaNaoTemUm")}</p>
          <button type="button" class="jm-acao-forte" data-action="diarioCriar" data-tipo="meu"><i class="fa-solid fa-plus"></i> ${T("Geral.CriarMeuDiario")}</button></div>`;
    /* o mestre vê, embaixo, os diários dos jogadores (abre como página) */
    const dosJogadores = gm ? game.journal.filter((j) => flag(j, "diarioDe") && flag(j, "diarioDe") !== game.user.id) : [];
    const lista = dosJogadores.length ? `<section class="jm-diario-outros"><h4><i class="fa-solid fa-users"></i> ${T("Geral.DiariosDosJogadores")}</h4>
      <div class="jm-diario-chips">${dosJogadores.map((j) => `<button type="button" data-action="abrir" data-id="${j.id}">${esc(game.users.get(flag(j, "diarioDe"))?.name ?? j.name)} <small>${j.pages.size}</small></button>`).join("")}</div></section>` : "";
    return `<article class="jm-pagina jm-painel-diario">${cab}${corpo}${lista}</article>`;
  },
  acoes: {
    diarioCriar(app, ev, el) { return pedir("diario", { userId: game.user.id, tipo: el.dataset.tipo === "grupo" ? "grupo" : "meu" }); },
    diarioNova(app, ev, el) { return novaAnotacao(game.journal.get(el.dataset.entry)); },
    diarioEditar(app, ev, el) { game.journal.get(el.dataset.entry)?.pages.get(el.dataset.page)?.sheet?.render(true); },
    async diarioApagar(app, ev, el) { await game.journal.get(el.dataset.entry)?.pages.get(el.dataset.page)?.deleteDialog?.(); }
  }
};

const diarioGrupo = {
  tipo: "__grupo",
  async html() {
    const e = diarioDoGrupo();
    const icone = "fa-solid fa-book-journal-whills";
    const cab = topo(icone, T("Comum.DiarioDeGrupo"), e ? esc(e.name) : T("Comum.DiarioDeGrupo"), T("Geral.TodosOsJogadoresLeemE"), [botaoNova(e), botaoAbrir(e)].join(""));
    const corpo = e ? await anotacoes(e, { mostrarAutor: true })
      : `<div class="jm-diario-vazio"><i class="${icone}"></i><p>${T("Geral.OGrupoAindaNaoTem")}</p>
          <button type="button" class="jm-acao-forte" data-action="diarioCriar" data-tipo="grupo"><i class="fa-solid fa-plus"></i> ${T("Geral.CriarODiarioDeGrupo")}</button></div>`;
    /* diários de sessão (criados ao encerrar uma sessão) que o usuário pode ver */
    const sessoes = game.journal.filter((j) => flag(j, "sessao") && podeVer(j))
      .sort((a, b) => (Number(flag(b, "sessao")?.n) || 0) - (Number(flag(a, "sessao")?.n) || 0));
    const lista = sessoes.length ? `<section class="jm-diario-outros"><h4><i class="fa-solid fa-book-bookmark"></i> ${T("Geral.DiariosDeSessao")}</h4>
      <div class="jm-diario-chips">${sessoes.map((j) => `<button type="button" data-action="abrir" data-id="${j.id}">${esc(j.name)}</button>`).join("")}</div></section>` : "";
    return `<article class="jm-pagina jm-painel-diario">${cab}${lista}${corpo}</article>`;
  }
};

export { criarDiario, diarioDe, diarioDoGrupo, diarioGrupo, ehDiarioDoMenu, meuDiario, novaAnotacao };
