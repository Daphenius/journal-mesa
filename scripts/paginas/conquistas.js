/* Journal — Conquistas (6.1, menu em tela cheia).
 * A lista mora numa configuração do mundo ("conquistas"), que só o mestre grava:
 *   [{ id, nome, descricao, img, secreta, donos: { idDoUsuario: momento } }]
 * O mestre cria, edita e entrega a cada jogador (ou a todos); cada entrega é anunciada no chat.
 * O jogador vê as que já tem, as que faltam e, das secretas que faltam, só "???". */
import { T } from "../idioma.js";
import { Dialogo, FP, MOD, chat, dup, ehGM, esc, novoId } from "../nucleo.js";

const lista = () => { try { return dup(game.settings.get(MOD, "conquistas") ?? []); } catch { return []; } };
const salvar = (l) => game.settings.set(MOD, "conquistas", l);
const jogadores = () => game.users.filter((u) => !u.isGM);
const tem = (c, uid) => !!c.donos?.[uid];
const iniciais = (nome) => String(nome ?? "?").trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

function imagem(c, escondida) {
  if (escondida) return `<span class="jm-conq-img"><i class="fa-solid fa-question"></i></span>`;
  return c.img ? `<span class="jm-conq-img"><img src="${esc(c.img)}" alt=""></span>` : `<span class="jm-conq-img"><i class="fa-solid fa-trophy"></i></span>`;
}

function cartaoMestre(c) {
  const js = jogadores();
  const todos = js.length && js.every((u) => tem(c, u.id));
  return `<div class="jm-conq ${Object.keys(c.donos ?? {}).length ? "ganha" : ""}" data-id="${c.id}">
    ${imagem(c, false)}
    <div class="jm-conq-txt">
      <b>${esc(c.nome)}${c.secreta ? ` <i class="fa-solid fa-user-secret" data-tooltip="${T("Geral.SecretaOsJogadoresSoVeem2")}"></i>` : ""}</b>
      ${c.descricao ? `<p>${esc(c.descricao)}</p>` : ""}
      <div class="jm-conq-donos">
        ${js.map((u) => `<button type="button" class="jm-conq-dono ${tem(c, u.id) ? "ativo" : ""}" data-action="conquistaDar" data-id="${c.id}" data-user="${u.id}"
          style="--jm-cor-jogador:${esc(u.color?.css ?? u.color ?? "#888")}" data-tooltip="${esc(u.name)} — ${tem(c, u.id) ? T("Geral.CliqueParaTirar") : T("Geral.CliqueParaEntregar")}">${esc(iniciais(u.name))}</button>`).join("")}
        ${js.length > 1 ? `<button type="button" class="jm-conq-todos ${todos ? "ativo" : ""}" data-action="conquistaTodos" data-id="${c.id}">${todos ? T("Geral.TirarDeTodos") : T("Geral.EntregarATodos")}</button>` : ""}
        ${!js.length ? `<small class="jm-dica">${T("Geral.NenhumJogadorNoMundoAinda")}</small>` : ""}
      </div>
    </div>
    <span class="jm-conq-ctrl">
      <a class="jm-mini-btn" data-action="conquistaEditar" data-id="${c.id}" data-tooltip="${T("Janela.Editar")}"><i class="fa-solid fa-pen"></i></a>
      <a class="jm-mini-btn" data-action="conquistaApagar" data-id="${c.id}" data-tooltip="${T("Geral.ApagarConquista")}"><i class="fa-solid fa-trash"></i></a>
    </span>
  </div>`;
}

function cartaoJogador(c, uid) {
  const ganhou = tem(c, uid);
  const escondida = c.secreta && !ganhou;
  const outros = jogadores().filter((u) => u.id !== uid && tem(c, u.id));
  const quando = ganhou && Number(c.donos[uid]) > 1 ? new Date(Number(c.donos[uid])).toLocaleDateString(game.i18n?.lang || undefined) : "";
  return `<div class="jm-conq ${ganhou ? "ganha" : "falta"}">
    ${imagem(c, escondida)}
    <div class="jm-conq-txt">
      <b>${escondida ? T("Geral.ConquistaSecreta") : esc(c.nome)}</b>
      <p>${escondida ? T("Geral.ContinueJogandoParaDescobrir") : esc(c.descricao ?? "")}</p>
      ${quando ? `<small class="jm-conq-quando"><i class="fa-solid fa-check"></i> ${quando}</small>` : ""}
      ${outros.length && !escondida ? `<small class="jm-conq-outros">${T("Geral.TambemTem")}: ${outros.map((u) => esc(u.name)).join(", ")}</small>` : ""}
    </div>
  </div>`;
}

async function editar(c = null) {
  const novo = !c;
  const dados = await Dialogo().prompt({
    window: { title: novo ? T("Geral.NovaConquista") : T("Geral.EditarConquista"), icon: "fa-solid fa-trophy" },
    position: { width: 460 },
    content: `<div class="jm-form-dialogo">
      <label>${T("Janela.Nome")} <input type="text" name="nome" value="${esc(c?.nome ?? "")}" required autofocus></label>
      <label>${T("Janela.Descricao")} <textarea name="descricao" rows="3">${esc(c?.descricao ?? "")}</textarea></label>
      <label>${T("Nucleo.Imagem")} <span class="jm-linha-campo"><input type="text" name="img" value="${esc(c?.img ?? "")}" placeholder="icons/...">
        <button type="button" data-jm-escolher-img data-tooltip="${T("Geral.EscolherArquivo")}"><i class="fa-solid fa-file-image"></i></button></span></label>
      <label class="jm-check"><input type="checkbox" name="secreta" ${c?.secreta ? "checked" : ""}> ${T("Geral.SecretaOsJogadoresSoVeem")}</label>
    </div>`,
    render: (_ev, dlg) => {
      const raiz = dlg?.element ?? dlg;
      raiz?.querySelector?.("[data-jm-escolher-img]")?.addEventListener("click", () => {
        const campo = raiz.querySelector("[name=img]");
        new (FP())({ type: "image", current: campo.value, callback: (p) => { campo.value = p; } }).render(true);
      });
    },
    ok: { label: T("Comum.Salvar"), icon: "fa-solid fa-check", callback: (ev, b) => ({ nome: b.form.elements.nome.value.trim(), descricao: b.form.elements.descricao.value.trim(), img: b.form.elements.img.value.trim(), secreta: !!b.form.elements.secreta.checked }) }
  }).catch(() => null);
  if (!dados?.nome) return;
  const l = lista();
  if (novo) l.push({ id: novoId(), donos: {}, ...dados });
  else Object.assign(l.find((x) => x.id === c.id) ?? {}, dados);
  await salvar(l);
}

/** Entrega (ou tira) a conquista dos usuários; entregas são anunciadas no chat. */
async function entregar(id, userIds, dar) {
  const l = lista();
  const c = l.find((x) => x.id === id);
  if (!c) return;
  c.donos ??= {};
  const novos = [];
  for (const uid of userIds) {
    if (dar && !c.donos[uid]) { c.donos[uid] = Date.now(); novos.push(uid); }
    if (!dar) delete c.donos[uid];
  }
  await salvar(l);
  if (novos.length) {
    const nomes = novos.map((u) => esc(game.users.get(u)?.name ?? "?")).join(", ");
    await chat(`<div class="jm-chat-conquista">${c.img ? `<img src="${esc(c.img)}" alt="">` : `<i class="fa-solid fa-trophy"></i>`}
      <div><small>${T("Geral.ConquistaDesbloqueada")}</small><b>${esc(c.nome)}</b><span>${nomes}</span></div></div>`);
  }
}

export default {
  tipo: "__conquistas",

  html() {
    const gm = ehGM();
    const l = lista();
    const uid = game.user.id;
    let corpo;
    if (gm) {
      corpo = l.length ? `<div class="jm-conq-lista">${l.map(cartaoMestre).join("")}</div>`
        : `<p class="jm-vazio jm-centro">${T("Geral.NenhumaConquistaAindaCrieA")}</p>`;
    } else {
      const ganhas = l.filter((c) => tem(c, uid));
      const faltam = l.filter((c) => !tem(c, uid));
      const pct = l.length ? Math.round((ganhas.length / l.length) * 100) : 0;
      corpo = l.length ? `<div class="jm-conq-progresso"><span>${ganhas.length} / ${l.length}</span><div class="jm-conq-barra"><i style="width:${pct}%"></i></div></div>
        <div class="jm-conq-lista">${[...ganhas, ...faltam].map((c) => cartaoJogador(c, uid)).join("")}</div>`
        : `<p class="jm-vazio jm-centro">${T("Geral.OMestreAindaNaoCriou")}</p>`;
    }
    return `<article class="jm-pagina jm-painel-conquistas">
      <header class="jm-cabecalho jm-painel-topo"><div class="jm-cab-texto"><span class="jm-selo"><i class="fa-solid fa-trophy"></i> ${T("Comum.Conquistas")}</span>
        <h1 class="jm-titulo">${T("Comum.Conquistas")}</h1></div>
        ${gm ? `<div class="jm-cab-botoes"><button type="button" class="jm-acao-forte" data-action="conquistaNova"><i class="fa-solid fa-plus"></i> ${T("Geral.NovaConquista")}</button></div>` : ""}
      </header>
      ${corpo}
    </article>`;
  },

  acoes: {
    conquistaNova() { if (ehGM()) return editar(); },
    conquistaEditar(app, ev, el) { if (ehGM()) return editar(lista().find((c) => c.id === el.dataset.id)); },
    async conquistaApagar(app, ev, el) {
      if (!ehGM()) return;
      const c = lista().find((x) => x.id === el.dataset.id);
      if (!c) return;
      const ok = await Dialogo().confirm({ window: { title: T("Geral.ApagarConquista") }, content: `<p>${T("Geral.ApagarAConquista")} <b>${esc(c.nome)}</b>?</p>` });
      if (ok) await salvar(lista().filter((x) => x.id !== c.id));
    },
    conquistaDar(app, ev, el) {
      if (!ehGM()) return;
      const c = lista().find((x) => x.id === el.dataset.id);
      if (c) return entregar(c.id, [el.dataset.user], !tem(c, el.dataset.user));
    },
    conquistaTodos(app, ev, el) {
      if (!ehGM()) return;
      const c = lista().find((x) => x.id === el.dataset.id);
      if (!c) return;
      const ids = jogadores().map((u) => u.id);
      return entregar(c.id, ids, !ids.every((u) => tem(c, u)));
    }
  }
};

export { entregar as entregarConquista, lista as listaConquistas };
