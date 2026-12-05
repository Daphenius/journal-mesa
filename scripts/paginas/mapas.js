/* Journal — Mapas (6.1, menu em tela cheia): as cenas do mundo em cartões, agrupadas pela pasta.
 * Tudo nativo: ver a cena é scene.view(), ativar é scene.activate(), configurar é a ficha da cena.
 * O mestre vê todas; o jogador vê a cena ativa e as que estão na barra de navegação. */
import { T } from "../idioma.js";
import { abrirImagem, atualizarTudo, ehGM, esc, janela } from "../nucleo.js";

const visivelParaJogador = (s) => s.active || (s.navigation && s.testUserPermission?.(game.user, "LIMITED") !== false);

function cenas() {
  const gm = ehGM();
  return Array.from(game.scenes?.contents ?? []).filter((s) => gm || visivelParaJogador(s));
}

function cartao(s, gm) {
  const nome = gm ? s.name : (s.navName || s.name);
  const img = s.thumb || s.background?.src || null;
  const selos = [
    s.active ? `<span class="jm-mapa-selo ativa"><i class="fa-solid fa-bullseye"></i> ${T("Geral.Ativa")}</span>` : "",
    s.isView ? `<span class="jm-mapa-selo aqui"><i class="fa-solid fa-location-dot"></i> ${T("Geral.VoceEstaAqui")}</span>` : "",
    gm && !s.navigation ? `<span class="jm-mapa-selo"><i class="fa-solid fa-eye-slash"></i> ${T("Geral.ForaDaNavegacao")}</span>` : ""
  ].join("");
  return `<div class="jm-mapa ${s.active ? "ativa" : ""}" data-id="${s.id}">
    <button type="button" class="jm-mapa-img" data-action="mapaVer" data-id="${s.id}" data-tooltip="${T("Geral.VerEstaCena")}">
      ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<i class="fa-solid fa-map"></i>`}
      <span class="jm-mapa-selos">${selos}</span>
    </button>
    <div class="jm-mapa-rodape">
      <b>${esc(nome)}</b>
      <span class="jm-mapa-ctrl">
        ${img ? `<a class="jm-mini-btn" data-action="mapaImagem" data-id="${s.id}" data-tooltip="${T("Geral.AmpliarAImagem")}"><i class="fa-solid fa-magnifying-glass-plus"></i></a>` : ""}
        ${gm ? `<a class="jm-mini-btn" data-action="mapaNavegacao" data-id="${s.id}" data-tooltip="${s.navigation ? T("Geral.TirarDaNavegacao") : T("Geral.PorNaNavegacao")}"><i class="fa-solid ${s.navigation ? "fa-eye" : "fa-eye-slash"}"></i></a>
          ${s.active ? "" : `<a class="jm-mini-btn" data-action="mapaAtivar" data-id="${s.id}" data-tooltip="${T("Geral.AtivarParaTodos")}"><i class="fa-solid fa-bullseye"></i></a>`}
          <a class="jm-mini-btn" data-action="mapaConfigurar" data-id="${s.id}" data-tooltip="${T("Geral.ConfigurarCena")}"><i class="fa-solid fa-gear"></i></a>` : ""}
      </span>
    </div>
  </div>`;
}

export default {
  tipo: "__mapas",

  html() {
    const gm = ehGM();
    const lista = cenas();
    /* grupos pela pasta da cena (com o caminho inteiro), na ordem das pastas; sem pasta por último */
    const grupos = new Map();
    for (const s of lista) {
      const caminho = [];
      for (let f = s.folder; f; f = f.folder) caminho.unshift(f.name);
      const chave = caminho.join(" / ");
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push(s);
    }
    const chaves = [...grupos.keys()].sort((a, b) => (a === "") - (b === "") || a.localeCompare(b, game.i18n?.lang));
    const secoes = chaves.map((k) => `<section class="jm-mapas-grupo">
        <h4><i class="fa-solid ${k ? "fa-folder" : "fa-map"}"></i> ${k ? esc(k) : T("Tabelas.SemPasta")} <small>${grupos.get(k).length}</small></h4>
        <div class="jm-mapas-grade">${grupos.get(k).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.name.localeCompare(b.name)).map((s) => cartao(s, gm)).join("")}</div>
      </section>`).join("");
    return `<article class="jm-pagina jm-painel-mapas">
      <header class="jm-cabecalho jm-painel-topo"><div class="jm-cab-texto"><span class="jm-selo"><i class="fa-solid fa-map-location-dot"></i> ${T("Comum.Mapas")}</span>
        <h1 class="jm-titulo">${T("Comum.Mapas")}</h1>
        <p class="jm-dica">${gm ? T("Geral.TodasAsCenasDoMundo") : T("Geral.AsCenasQueOMestre")}</p></div></header>
      ${secoes || `<p class="jm-vazio jm-centro">${T("Geral.NenhumMapaPorAquiAinda")}</p>`}
    </article>`;
  },

  acoes: {
    async mapaVer(app, ev, el) { await game.scenes.get(el.dataset.id)?.view(); },
    async mapaAtivar(app, ev, el) { if (ehGM()) await game.scenes.get(el.dataset.id)?.activate(); },
    mapaConfigurar(app, ev, el) { if (ehGM()) game.scenes.get(el.dataset.id)?.sheet?.render(true); },
    async mapaNavegacao(app, ev, el) {
      const s = game.scenes.get(el.dataset.id);
      if (ehGM() && s) await s.update({ navigation: !s.navigation });
    },
    mapaImagem(app, ev, el) {
      const s = game.scenes.get(el.dataset.id);
      const src = s?.background?.src || s?.thumb;
      if (src) abrirImagem(src, ehGM() ? s.name : (s.navName || s.name));
    }
  }
};

/* a aba Mapas acompanha as cenas (criar, mudar, apagar, trocar de cena) */
for (const h of ["createScene", "updateScene", "deleteScene", "canvasReady"]) {
  Hooks.on(h, () => { if (janela?.rendered && janela.ativa === "__mapas") atualizarTudo(); });
}
