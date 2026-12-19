/* Livro Imersão — app */
{
const CFG = window.IMERSAO_CONFIG || {};
const USA_SB = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
const PRAZO = new Date(CFG.PRAZO || "2026-12-18T23:59:59-03:00");
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const so = v => String(v || "").replace(/\D/g, "");
const ls = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} },
  del(k){ try{ localStorage.removeItem(k); }catch(e){} }
};
const uid = () => {
  try{ if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); }catch(e){}
  const b = new Uint8Array(16);
  try{ crypto.getRandomValues(b); }catch(e){ for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256); }
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
function msgErro(e, acao){
  const cod = e && (e.code || e.status) ? " (código " + (e.code || e.status) + ")" : "";
  try{ console.error(acao, e); }catch(x){}
  if (e && /Failed to fetch|NetworkError|Load failed|network/i.test(e.message || "")) return "Sem conexão com o servidor. Verifique sua internet e tente de novo.";
  return "Não foi possível " + acao + " agora. Tente de novo em instantes; se continuar, mande um print desta mensagem para a organização" + cod + ".";
}
let toastT;
function toast(t){ const el = $("#toast"); el.textContent = t; el.classList.remove("hide"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.add("hide"), 3600); }

/* ---------- Camada de dados ---------- */
let sb = null;
function carregaSB(){
  if (sb) return Promise.resolve(sb);
  return new Promise((ok, falha) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
    s.onload = () => { sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY); ok(sb); };
    s.onerror = () => falha(new Error("Não foi possível conectar ao banco de dados."));
    document.head.appendChild(s);
  });
}
const demo = {
  esc(){ return ls.get("imersao_esc", []); },
  dev(){ return ls.get("imersao_dev", []); },
  salvaEsc(a){ ls.set("imersao_esc", a); },
  salvaDev(a){ ls.set("imersao_dev", a); }
};
const dados = {
  async nomes(){
    if (!USA_SB) return demo.esc().map(e => ({id: e.id, nome: e.nome})).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const c = await carregaSB();
    const { data, error } = await c.from("escritores_publico").select("id,nome").order("nome");
    if (error) throw error; return data || [];
  },
  async addEscritor(o){
    if (!USA_SB){
      const a = demo.esc();
      if (a.some(e => so(e.cpf) === so(o.cpf))) throw { dup: true };
      const novo = { ...o, id: uid(), created_at: new Date().toISOString() };
      a.push(novo); demo.salvaEsc(a); return novo.id;
    }
    const c = await carregaSB(); const id = uid();
    const { error } = await c.from("escritores").insert({ ...o, id });
    if (error){ if (error.code === "23505") throw { dup: true }; throw error; }
    return id;
  },
  async addDevocional(o){
    if (!USA_SB){
      const a = demo.dev(); a.push({ ...o, id: uid(), status: "recebido", ordem: null, created_at: new Date().toISOString() }); demo.salvaDev(a); return;
    }
    const c = await carregaSB();
    const { error } = await c.from("devocionais").insert(o);
    if (error) throw error;
  },
  async login(email, senha){
    if (!USA_SB){ if (senha !== "imersao") throw new Error("Senha incorreta."); try{ sessionStorage.setItem("imersao_adm", "1"); }catch(e){} return; }
    const c = await carregaSB();
    const { error } = await c.auth.signInWithPassword({ email, password: senha });
    if (error) throw new Error("E-mail ou senha incorretos.");
    if (!(await this.ehAdmin())){ await c.auth.signOut(); throw new Error("Este usuário não tem acesso ao painel."); }
  },
  async ehAdmin(){
    if (!USA_SB){ try{ return sessionStorage.getItem("imersao_adm") === "1"; }catch(e){ return false; } }
    const c = await carregaSB();
    const { data: s } = await c.auth.getSession(); if (!s.session) return false;
    const { data, error } = await c.rpc("is_admin"); return !error && data === true;
  },
  async trocaSenha(nova){
    if (!USA_SB) throw new Error("No modo demonstração não é possível trocar a senha.");
    const c = await carregaSB(); const { error } = await c.auth.updateUser({ password: nova });
    if (error) throw new Error(/different|same/i.test(error.message) ? "A nova senha precisa ser diferente da atual." : /weak|short|at least/i.test(error.message) ? "Senha fraca. Use pelo menos 8 caracteres." : "Não foi possível trocar a senha. Tente de novo.");
  },
  async totalDevocionais(){
    if (!USA_SB) return demo.dev().length;
    const c = await carregaSB(); const { data, error } = await c.rpc("total_devocionais");
    if (error) throw error; return Number(data) || 0;
  },
  async sair(){
    if (!USA_SB){ try{ sessionStorage.removeItem("imersao_adm"); }catch(e){} return; }
    const c = await carregaSB(); await c.auth.signOut();
  },
  async tudo(){
    if (!USA_SB) return { esc: demo.esc(), dev: demo.dev() };
    const c = await carregaSB();
    const [a, b] = await Promise.all([
      c.from("escritores").select("*").order("nome"),
      c.from("devocionais").select("*").order("created_at", { ascending: false })
    ]);
    if (a.error) throw a.error; if (b.error) throw b.error;
    return { esc: a.data || [], dev: b.data || [] };
  },
  async updDev(id, p){
    if (!USA_SB){ demo.salvaDev(demo.dev().map(d => d.id === id ? { ...d, ...p } : d)); return; }
    const c = await carregaSB(); const { error } = await c.from("devocionais").update(p).eq("id", id); if (error) throw error;
  },
  async delDev(id){
    if (!USA_SB){ demo.salvaDev(demo.dev().filter(d => d.id !== id)); return; }
    const c = await carregaSB(); const { error } = await c.from("devocionais").delete().eq("id", id); if (error) throw error;
  },
  async delEsc(id){
    if (!USA_SB){ demo.salvaEsc(demo.esc().filter(e => e.id !== id)); demo.salvaDev(demo.dev().filter(d => d.escritor_id !== id)); return; }
    const c = await carregaSB(); const { error } = await c.from("escritores").delete().eq("id", id); if (error) throw error;
  }
};
if (!USA_SB) $("#demo").classList.remove("hide");


/* ---------- Efeitos de rolagem ---------- */
const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
const io = ("IntersectionObserver" in window) && !calmo ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ e.target.classList.add("vis"); io.unobserve(e.target); } }), { threshold: .12, rootMargin: "0px 0px -6% 0px" }) : null;
function revela(raiz){
  if (!io) return;
  const alvos = raiz.querySelectorAll(".acoes .btn, .carta, .rodape, .selo, .titulo, .sub, .form .campo, .form .enviar,  .ori, .fim-ori, .num-c, .abas, .filtros, .dev, .tab-wrap, .exp .carta");
  alvos.forEach((el, i) => { if (el.classList.contains("vis")) return; el.classList.add("rv"); el.style.setProperty("--dl", Math.min(i % 8, 6) * .07 + "s"); io.observe(el); });
}
let rafY = 0;
addEventListener("scroll", () => { if (rafY) return; rafY = requestAnimationFrame(() => { document.documentElement.style.setProperty("--y", Math.min(scrollY, 900)); rafY = 0; }); }, { passive: true });

/* ---------- Navegação ---------- */
const VIEWS = ["inicio", "orientacoes", "contador", "cadastro", "cad-ok", "devocional", "dev-ok", "login", "painel"];
function mostra(v){
  VIEWS.forEach(n => $("#v-" + n).classList.toggle("hide", n !== v));
  $("#topo").classList.toggle("com-logo", v === "painel");
  document.body.dataset.v = v;
  window.scrollTo(0, 0);
  revela($("#v-" + v));
}
async function rota(){
  const h = (location.hash || "#inicio").slice(1);
  if (h === "cadastro"){ mostra("cadastro"); return; }
  if (h === "orientacoes"){ mostra("orientacoes"); return; }
  if (h === "contador"){ mostra("contador"); iniciaContador(); return; }
  if (h === "devocional"){ mostra("devocional"); carregaNomes(); return; }
  if (h === "painel"){ mostra((await dados.ehAdmin().catch(() => false)) ? "painel" : "login"); if (!$("#v-painel").classList.contains("hide")) carregaPainel(); return; }
  mostra("inicio");
}
window.addEventListener("hashchange", rota);

/* ---------- Prazo ---------- */
function prazo(){
  const ms = PRAZO - new Date(); const d = Math.ceil(ms / 864e5);
  $("#faltam").textContent = ms <= 0 ? "Prazo encerrado" : d === 1 ? "último dia" : "faltam " + d + " dias";
  return d;
}
prazo();

/* ---------- Máscaras e validação ---------- */
const mask = {
  cpf: v => { v = so(v).slice(0, 11); return v.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2"); },
  cep: v => { v = so(v).slice(0, 8); return v.replace(/(\d{5})(\d)/, "$1-$2"); },
  data: v => { v = so(v).slice(0, 8); return v.replace(/(\d{2})(\d)/, "$1/$2").replace(/(\d{2})(\d)/, "$1/$2"); }
};
$("#c-cpf").addEventListener("input", e => e.target.value = mask.cpf(e.target.value));
$("#c-cep").addEventListener("input", e => { e.target.value = mask.cep(e.target.value); if (so(e.target.value).length === 8) buscaCep(so(e.target.value)); });
$("#c-uf").addEventListener("input", e => e.target.value = e.target.value.replace(/[^A-Za-z]/g, "").toUpperCase());
let cepUlt = "";
async function buscaCep(c){
  if (c === cepUlt) return; cepUlt = c;
  const info = $("#cep-info"); info.textContent = "Buscando endereço…";
  try{
    const r = await fetch("https://viacep.com.br/ws/" + c + "/json/"); const j = await r.json();
    if (j.erro){ info.textContent = "CEP não encontrado. Preencha o endereço manualmente."; marca($("#c-cep"), ""); return; }
    $("#c-rua").value = j.logradouro || ""; $("#c-bairro").value = j.bairro || ""; $("#c-cid").value = j.localidade || ""; $("#c-uf").value = j.uf || "";
    ["c-cep", "c-rua", "c-bairro", "c-cid", "c-uf"].forEach(id => marca($("#" + id), ""));
    info.textContent = "Endereço encontrado. Agora coloque o número e o complemento.";
    ($("#c-rua").value ? $("#c-num") : $("#c-rua")).focus();
  }catch(e){ info.textContent = "Não foi possível buscar o CEP agora. Preencha o endereço manualmente."; cepUlt = ""; }
}
$("#c-nasc").addEventListener("input", e => e.target.value = mask.data(e.target.value));
function cpfOk(c){
  c = so(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (let t = 9; t < 11; t++){ let s = 0; for (let i = 0; i < t; i++) s += +c[i] * (t + 1 - i); if (((s * 10) % 11) % 10 !== +c[t]) return false; }
  return true;
}
function dataISO(br){
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br || ""); if (!m) return null;
  const d = new Date(+m[3], +m[2] - 1, +m[1]);
  if (d.getDate() !== +m[1] || d.getMonth() !== +m[2] - 1 || d > new Date() || +m[3] < 1900) return null;
  return m[3] + "-" + m[2] + "-" + m[1];
}
const dataBR = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] : ""; };
const quando = iso => { try{ return new Date(iso).toLocaleDateString("pt-BR"); }catch(e){ return ""; } };
function marca(input, msg){
  const c = input.closest(".campo"); c.classList.toggle("erro", !!msg); c.querySelector(".msg-erro").textContent = msg || "";
}
const VSEP = "\nVersão: ";
const juntaRef = (ref, ver) => ref + VSEP + ver;
const separaRef = r => { r = String(r || ""); const i = r.lastIndexOf(VSEP); return i < 0 ? { ref: r, ver: "" } : { ref: r.slice(0, i), ver: r.slice(i + VSEP.length) }; };
const abrevVer = v => v.startsWith("Outra – ") ? v.slice(8) : v.split(" – ")[0];
const palavras = t => (t.trim().match(/\S+/g) || []).length;

/* ---------- Cadastro ---------- */
const dTermo = $("#dlg-termo");
$("#abre-termo").addEventListener("click", () => dTermo.showModal());
$("#aceito").addEventListener("click", () => { $("#c-termo").checked = true; marca($("#c-termo"), ""); dTermo.close(); });
$$("[data-fecha]").forEach(b => b.addEventListener("click", () => b.closest("dialog").close()));

$("#f-cad").addEventListener("submit", async ev => {
  ev.preventDefault();
  const f = id => $("#" + id), v = id => f(id).value.trim();
  const regras = [
    ["c-nome", v("c-nome").split(/\s+/).length < 2 ? "Informe nome e sobrenome." : ""],
    ["c-cpf", !cpfOk(v("c-cpf")) ? "CPF inválido. Confira os números." : ""],
    ["c-nasc", !dataISO(v("c-nasc")) ? "Informe a data no formato dd/mm/aaaa." : ""],
    ["c-email", !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v("c-email")) ? "Informe um e-mail válido." : ""],
    ["c-cep", so(v("c-cep")).length !== 8 ? "O CEP deve ter 8 números." : ""],
    ["c-rua", v("c-rua").length < 3 ? "Informe o logradouro." : ""],
    ["c-num", !v("c-num") ? "Informe o número (ou S/N)." : ""],
    ["c-bairro", !v("c-bairro") ? "Informe o bairro." : ""],
    ["c-cid", !v("c-cid") ? "Informe a cidade." : ""],
    ["c-uf", !/^[A-Za-z]{2}$/.test(v("c-uf")) ? "UF com 2 letras." : ""],
    ["c-termo", !f("c-termo").checked ? "É preciso aceitar o Termo de Participação." : ""]
  ];
  regras.forEach(([id, m]) => marca(f(id), m));
  const primeiro = regras.find(r => r[1]); if (primeiro){ f(primeiro[0]).focus(); return; }
  const bt = ev.target.querySelector("[type=submit]"); bt.disabled = true; $("#cad-aviso").classList.add("hide");
  try{
    const id = await dados.addEscritor({
      nome: v("c-nome").replace(/\s+/g, " "), rg: "", cpf: mask.cpf(v("c-cpf")), nascimento: dataISO(v("c-nasc")),
      email: v("c-email").toLowerCase(), endereco: `${v("c-rua")}, ${v("c-num")}${v("c-comp") ? " - " + v("c-comp") : ""}, ${v("c-bairro")}, ${v("c-cid")}/${v("c-uf").toUpperCase()}`, cep: mask.cep(v("c-cep")), termo_aceito: true
    });
    ls.set("imersao_meu", id);
    $("#ok-nome").textContent = v("c-nome").split(" ")[0];
    ev.target.reset(); mostra("cad-ok"); history.replaceState(null, "", "#cadastro");
  }catch(e){
    const a = $("#cad-aviso"); a.classList.remove("hide");
    a.textContent = e && e.dup ? "Este CPF já está cadastrado. Você já pode enviar seus devocionais." : msgErro(e, "enviar o cadastro");
    a.scrollIntoView({ block: "center", behavior: "smooth" });
  }finally{ bt.disabled = false; }
});

/* ---------- Devocional ---------- */
async function carregaNomes(){
  const s = $("#d-esc"), atual = s.value || ls.get("imersao_meu", "");
  try{
    const n = await dados.nomes();
    s.innerHTML = '<option value="">Selecione o seu nome na lista de escritores</option>' + n.map(x => `<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join("");
    if (n.some(x => x.id === atual)) s.value = atual;
    if (!n.length) s.options[0].textContent = "Nenhum escritor cadastrado ainda";
  }catch(e){ s.options[0].textContent = "Não foi possível carregar a lista. Recarregue a página."; }
}
const versaoSel = () => (document.querySelector("input[name=versao]:checked") || {}).value || "";
const versao = () => { const s = versaoSel(); return s === "outra" ? ($("#d-outra").value.trim() ? "Outra – " + $("#d-outra").value.trim() : "") : s; };
$$("input[name=versao]").forEach(r => r.addEventListener("change", () => {
  const outra = versaoSel() === "outra"; $("#caixa-outra").classList.toggle("hide", !outra); if (outra) $("#d-outra").focus();
  marca($("#campo-versao"), "");
}));
const rasc = ["d-tit", "d-ref", "d-txt", "d-ora"];
const r0 = ls.get("imersao_rascunho", {}); rasc.forEach(id => { if (r0[id]) $("#" + id).value = r0[id]; });
const fmt = n => n.toLocaleString("pt-BR");
function contador(id, campo, min, max){
  const n = $(campo).value.trim().length, el = $(id);
  el.querySelector(".num-ct").textContent = fmt(n) + (n === 1 ? " caractere" : " caracteres");
  el.querySelector(".barra i").style.width = Math.min(100, n / max * 100) + "%";
  el.classList.toggle("ok", n >= min && n <= max); el.classList.toggle("acima", n > max);
  el.querySelector(".st").textContent = !n ? `meta: ${fmt(min)} a ${fmt(max)}` : n < min ? `faltam ~${fmt(min - n)} para a média` : n <= max ? "dentro da média ✓" : `${fmt(n - max)} acima da média`;
}
const cresce = el => { const min = Math.min(innerHeight * 0.65, 560); el.style.height = "auto"; el.style.height = Math.max(min, Math.min(el.scrollHeight + 4, 1400)) + "px"; };
["#d-txt"].forEach(s => { const el = $(s); el.addEventListener("input", () => cresce(el)); requestAnimationFrame(() => cresce(el)); });
const conta = () => { contador("#cont-txt", "#d-txt", 2000, 2300); contador("#cont-ora", "#d-ora", 200, 250); };
conta();
let rT; $("#f-dev").addEventListener("input", () => { conta(); clearTimeout(rT); rT = setTimeout(() => { const o = {}; rasc.forEach(id => o[id] = $("#" + id).value); ls.set("imersao_rascunho", o); }, 600); });

$("#f-dev").addEventListener("submit", async ev => {
  ev.preventDefault();
  const f = id => $("#" + id), v = id => f(id).value.trim();
  const regras = [
    ["d-esc", !v("d-esc") ? "Selecione o seu nome." : ""],
    ["d-tit", !v("d-tit") ? "Informe o título." : ""],
    ["d-ref", !v("d-ref") ? "Escreva o texto bíblico com a referência." : ""],
    ["d-txt", palavras(v("d-txt")) < 30 ? "O texto parece curto demais. Escreva o devocional completo." : ""],
    ["d-ora", !v("d-ora") ? "Escreva a oração final." : ""],
    ["campo-versao", !versao() ? (versaoSel() === "outra" ? "Escreva qual versão você usou." : "Marque a versão bíblica utilizada.") : ""]
  ];
  regras.forEach(([id, m]) => marca(f(id), m));
  const primeiro = regras.find(r => r[1]); if (primeiro){ const el = f(primeiro[0]); el.focus(); el.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
  const bt = ev.target.querySelector("[type=submit]"); bt.disabled = true; $("#dev-aviso").classList.add("hide");
  try{
    await dados.addDevocional({ escritor_id: v("d-esc"), titulo: v("d-tit"), referencia: juntaRef(v("d-ref"), versao()), texto: f("d-txt").value.trim(), oracao: f("d-ora").value.trim() });
    ls.set("imersao_meu", v("d-esc")); ls.del("imersao_rascunho");
    $("#ok-tit").textContent = v("d-tit");
    rasc.forEach(id => f(id).value = ""); conta(); $$('input[name=versao]').forEach(r => r.checked = false); f("d-outra").value = ""; $("#caixa-outra").classList.add("hide");
    mostra("dev-ok");
  }catch(e){
    const a = $("#dev-aviso"); a.classList.remove("hide");
    a.textContent = msgErro(e, "enviar o devocional") + " Seu texto continua salvo aqui.";
  }finally{ bt.disabled = false; }
});
$("#outro").addEventListener("click", e => { if (location.hash === "#devocional"){ e.preventDefault(); mostra("devocional"); } });

/* ---------- Login ---------- */
if (!USA_SB){ $("#campo-email").classList.add("hide"); }
$("#f-login").addEventListener("submit", async ev => {
  ev.preventDefault(); const a = $("#login-aviso"); a.classList.add("hide");
  const bt = ev.target.querySelector("[type=submit]"); bt.disabled = true;
  try{ await dados.login($("#l-email").value.trim(), $("#l-senha").value); $("#l-senha").value = ""; mostra("painel"); carregaPainel(); }
  catch(e){ a.textContent = e.message || "Não foi possível entrar."; a.classList.remove("hide"); }
  finally{ bt.disabled = false; }
});
const dSenha = $("#dlg-senha");
$("#b-senha").addEventListener("click", () => { $("#f-senha").reset(); $("#senha-aviso").classList.add("hide"); dSenha.showModal(); });
$("#f-senha").addEventListener("submit", async ev => {
  ev.preventDefault(); const av = $("#senha-aviso"), n = $("#s-nova").value, c = $("#s-conf").value;
  const erro = n.length < 8 ? "Use pelo menos 8 caracteres." : n !== c ? "As duas senhas não são iguais." : "";
  if (erro){ av.textContent = erro; av.classList.remove("hide"); return; }
  const bt = ev.target.querySelector("[type=submit]"); bt.disabled = true;
  try{ await dados.trocaSenha(n); dSenha.close(); toast("Senha alterada com sucesso."); }
  catch(e){ av.textContent = e.message; av.classList.remove("hide"); }
  finally{ bt.disabled = false; }
});
$("#sair").addEventListener("click", async () => { await dados.sair(); location.hash = "#inicio"; });

/* ---------- Contador ---------- */
const META = Number(CFG.META_DEVOCIONAIS) || 366;
let contAtual = -1, contT = null;
["#cont-meta", "#cont-meta2"].forEach(s => $(s).textContent = META.toLocaleString("pt-BR"));
$("#cont-bar").setAttribute("aria-valuemax", META);
function animaNum(de, ate){
  const el = $("#cont-n"), t0 = performance.now(), dur = 900;
  const passo = t => { const p = Math.min(1, (t - t0) / dur), v = Math.round(de + (ate - de) * (1 - Math.pow(1 - p, 3))); el.textContent = v.toLocaleString("pt-BR"); if (p < 1) requestAnimationFrame(passo); };
  requestAnimationFrame(passo);
}
function diasPrazo(){
  const d = Math.ceil((PRAZO - new Date()) / 864e5);
  $("#cs-dias").textContent = Math.max(0, d);
  $("#cs-dias-l").textContent = d <= 0 ? "prazo encerrado" : d === 1 ? "último dia!" : "dias para o prazo";
}
async function atualizaContador(){
  diasPrazo();
  try{
    const n = await dados.totalDevocionais();
    if (n !== contAtual){
      const pct = Math.min(100, n / META * 100);
      animaNum(Math.max(0, contAtual), n);
      if (contAtual >= 0 && n > contAtual){ const c = $("#cont-card"); c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); }
      contAtual = n;
      $("#cont-bar i").style.width = pct + "%"; $("#cont-bar").setAttribute("aria-valuenow", n);
      const pctReal = n / META * 100, acima = n >= META;
      $("#cont-pct").textContent = (pctReal < 10 && pctReal > 0 ? pctReal.toFixed(1).replace(".", ",") : Math.round(pctReal)) + "%";
      $("#cs-env").textContent = n.toLocaleString("pt-BR");
      // Sem limite: depois da meta, os envios continuam abertos e o contador segue subindo
      $("#cont-falta-l").innerHTML = acima ? (n > META ? `<b>${(n - META).toLocaleString("pt-BR")}</b> além da meta` : "Meta alcançada!") : `Faltam <b>${(META - n).toLocaleString("pt-BR")}</b>`;
      $("#cs-falta").textContent = Math.abs(META - n).toLocaleString("pt-BR");
      $("#cs-falta-l").textContent = acima ? "além da meta" : "faltam para a meta";
      $("#cont-frase").textContent = acima ? "Meta alcançada! Glória a Deus! Os envios continuam abertos." : `Juntos, rumo aos ${META.toLocaleString("pt-BR")} devocionais!`;
    }
    $("#cont-vivo").textContent = "Atualizando em tempo real";
  }catch(e){ $("#cont-vivo").textContent = "Não foi possível atualizar agora. Tentando de novo…"; }
}
function iniciaContador(){
  atualizaContador(); clearInterval(contT);
  contT = setInterval(() => { if (location.hash !== "#contador") { clearInterval(contT); return; } if (!document.hidden) atualizaContador(); }, 10000);
}

/* ---------- Painel ---------- */
let BASE = { esc: [], dev: [] };
const nomeDe = id => (BASE.esc.find(e => e.id === id) || {}).nome || "Escritor removido";
const ST = { recebido: "Recebido", aprovado: "Aprovado", revisar: "Revisar" };
async function carregaPainel(){
  $("#p-status").textContent = "Carregando…";
  try{ BASE = await dados.tudo(); }
  catch(e){ $("#p-status").textContent = "Não foi possível carregar os dados. Recarregue a página."; return; }
  const d = prazo();
  $("#p-status").textContent = d > 0 ? `Prazo final 18/12/2026 · faltam ${d} ${d === 1 ? "dia" : "dias"}` : "Prazo de envio encerrado em 18/12/2026";
  const comDev = new Set(BASE.dev.map(x => x.escritor_id));
  $("#n-esc").textContent = BASE.esc.length;
  $("#n-dev").textContent = BASE.dev.length;
  $("#n-apr").textContent = BASE.dev.filter(x => x.status === "aprovado").length;
  $("#n-sem").textContent = BASE.esc.filter(e => !comDev.has(e.id)).length;
  const fe = $("#f-esc"), at = fe.value;
  fe.innerHTML = '<option value="">Todos os escritores</option>' + BASE.esc.map(e => `<option value="${esc(e.id)}">${esc(e.nome)}</option>`).join("");
  fe.value = at;
  renderDev(); renderEsc(); renderCal(); revela($("#v-painel"));
}
const MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const DIM = [31,29,31,30,31,30,31,31,30,31,30,31];
const paraDia = (d, m) => DIM.slice(0, m - 1).reduce((s, x) => s + x, 0) + d;
const deDia = n => { let m = 0; while (m < 12 && n > DIM[m]){ n -= DIM[m]; m++; } return [n, m + 1]; };
const nomeDia = n => { if (!n || n < 1 || n > 366) return ""; const [d, m] = deDia(n); return (d === 1 ? "1º" : d) + " de " + MESES[m - 1]; };
const optsDia = (sel, max, mes, id) => '<option value="">Dia</option>' + Array.from({ length: max || 31 }, (_, i) => { const oc = mes && i + 1 !== sel && ocupante(paraDia(i + 1, mes), id);
  return `<option value="${i + 1}"${i + 1 === sel ? " selected" : ""}${oc ? " disabled" : ""}>${i + 1}${oc ? " (ocupado)" : ""}</option>`; }).join("");
const optsMes = sel => '<option value="">Mês</option>' + MESES.map((m, i) => `<option value="${i + 1}"${i + 1 === sel ? " selected" : ""}>${m[0].toUpperCase() + m.slice(1)}</option>`).join("");
const ocupante = (n, id) => BASE.dev.find(x => x.ordem === n && x.id !== id);
function renderDev(){
  const q = $("#f-busca").value.trim().toLowerCase(), fe = $("#f-esc").value, fs = $("#f-st").value;
  const fd = $("#f-dia").value, fo = $("#f-ord").value;
  let l = BASE.dev.filter(d => (!fe || d.escritor_id === fe) && (!fs || d.status === fs) && (!fd || (fd === "sem" ? !d.ordem : !!d.ordem)) &&
    (!q || [d.titulo, d.referencia, d.texto, nomeDe(d.escritor_id), nomeDia(d.ordem)].join(" ").toLowerCase().includes(q)));
  if (fo === "dia") l = ordenaLivro(l);
  const ocup = new Set(BASE.dev.filter(d => d.ordem).map(d => d.ordem)).size;
  $("#dias-ocup").innerHTML = `<b>${ocup}</b> de 366 dias do livro já têm devocional · <b>${BASE.dev.filter(d => !d.ordem).length}</b> devocionais sem dia definido`;
  $("#lista-dev").innerHTML = !l.length ? `<div class="vazio">${BASE.dev.length ? "Nenhum devocional encontrado com esses filtros." : "Nenhum devocional recebido ainda. Assim que os escritores enviarem, eles aparecem aqui."}</div>` :
    l.map(d => `<article class="dev">
      <div class="dev-top"><div>${d.ordem ? `<span class="data-etq">${esc(nomeDia(d.ordem))}</span>` : ""}<h3>${esc(d.titulo)}</h3>
        <div class="ref">${esc(separaRef(d.referencia).ref)}</div>${separaRef(d.referencia).ver ? `<span class="versao">${esc(separaRef(d.referencia).ver)}</span>` : ""}<div class="meta">${esc(nomeDe(d.escritor_id))} · enviado em ${esc(quando(d.created_at))} · texto: ${fmt((d.texto || "").length)} caracteres · oração: ${fmt((d.oracao || "").length)}</div></div>
        <span class="etq ${esc(d.status)}">${esc(ST[d.status] || d.status)}</span></div>
      ${(() => { const [dd, mm] = d.ordem ? deDia(d.ordem) : [0, 0]; const oc = d.ordem && ocupante(d.ordem, d.id);
        return `<div class="dia-livro" data-dia-id="${esc(d.id)}">Dia no livro:
        <select data-dd aria-label="Dia">${optsDia(dd, mm ? DIM[mm - 1] : 31, mm, d.id)}</select>
        <select data-mm aria-label="Mês">${optsMes(mm)}</select>
        ${d.ordem ? `<button class="mb" data-ac="semdia" data-id="${esc(d.id)}" type="button">Tirar dia</button>` : ""}
        ${oc ? `<span class="aviso-dia">Atenção: “${esc(oc.titulo)}” também está em ${esc(nomeDia(d.ordem))}.</span>` : ""}</div>`; })()}
      <details><summary>Ler devocional completo</summary><div class="corpo">${esc(d.texto)}</div><div class="oracao">${esc(d.oracao)}</div></details>
      <div class="bts">
        ${d.status !== "aprovado" ? `<button class="mb ap" data-ac="apr" data-id="${esc(d.id)}">Aprovar</button>` : ""}
        ${d.status !== "revisar" ? `<button class="mb" data-ac="rev" data-id="${esc(d.id)}">Marcar para revisar</button>` : ""}
        <button class="mb" data-ac="ed" data-id="${esc(d.id)}">Editar</button>
        <button class="mb perigo" data-ac="del" data-id="${esc(d.id)}">Excluir</button>
      </div></article>`).join("");
}
let calSel = 0;
function renderCal(){
  const por = {}; BASE.dev.forEach(d => { if (d.ordem >= 1 && d.ordem <= 366) (por[d.ordem] = por[d.ordem] || []).push(d); });
  const cheios = Object.keys(por).length, rep = Object.values(por).filter(a => a.length > 1).length;
  $("#cal-resumo").innerHTML = `<b>${cheios}</b> dias com devocional · <b>${366 - cheios}</b> dias ainda vazios` + (rep ? ` · <b>${rep}</b> ${rep > 1 ? "dias repetidos" : "dia repetido"}` : "");
  let n = 0;
  $("#cal-meses").innerHTML = MESES.map((nome, m) => {
    let falta = 0;
    const dias = Array.from({ length: DIM[m] }, (_, i) => { n++; const a = por[n] || []; if (!a.length) falta++;
      const c = !a.length ? "r" : a.length > 1 ? "a" : "v";
      return `<button type="button" class="${c}${n === calSel ? " sel" : ""}" data-cal="${n}" title="${esc(nomeDia(n))}${a.length ? ": " + esc(a.map(x => x.titulo).join(" / ")) : " — falta devocional"}">${i + 1}</button>`; }).join("");
    return `<div class="cal-mes"><h3>${nome}<small>${falta ? "faltam " + falta : "completo ✓"}</small></h3><div class="cal-dias">${dias}</div></div>`;
  }).join("");
  if (calSel){ const a = por[calSel] || [];
    $("#cal-det").innerHTML = `<b>${esc(nomeDia(calSel))}</b>: ` + (!a.length ? "ainda falta um devocional para este dia." :
      (a.length > 1 ? "este dia tem mais de um devocional, escolha só um." : "") + "<ul>" + a.map(x => `<li><b>${esc(x.titulo)}</b> — ${esc(nomeDe(x.escritor_id))} (${esc(x.status)})</li>`).join("") + "</ul>"); }
}
$("#cal-meses").addEventListener("click", ev => { const b = ev.target.closest("[data-cal]"); if (!b) return; calSel = +b.dataset.cal; renderCal();
  const a = BASE.dev.filter(d => d.ordem === calSel); toast(nomeDia(calSel) + ": " + (!a.length ? "falta devocional." : a.map(x => x.titulo).join(" / "))); });
function renderEsc(){
  const q = $("#f-busca-esc").value.trim().toLowerCase();
  const l = BASE.esc.filter(e => !q || [e.nome, e.cpf, e.email].join(" ").toLowerCase().includes(q));
  const qt = id => BASE.dev.filter(d => d.escritor_id === id).length;
  $("#lista-esc").innerHTML = !l.length ? `<tr><td colspan="9" style="text-align:center;padding:30px">${BASE.esc.length ? "Nenhum escritor encontrado." : "Nenhum escritor cadastrado ainda."}</td></tr>` :
    l.map(e => `<tr><td><b>${esc(e.nome)}</b></td><td style="white-space:nowrap">${esc(e.cpf)}</td><td>${esc(dataBR(e.nascimento))}</td><td>${esc(e.email)}</td><td>${esc(e.endereco)}</td><td style="white-space:nowrap">${esc(e.cep)}</td><td class="n">${qt(e.id)}</td><td>${esc(quando(e.created_at))}</td><td><button class="mb perigo" data-ac="delesc" data-id="${esc(e.id)}">Excluir</button></td></tr>`).join("");
}
["#f-busca", "#f-esc", "#f-st", "#f-dia", "#f-ord"].forEach(s => $(s).addEventListener("input", renderDev));
$("#lista-dev").addEventListener("change", async ev => {
  const box = ev.target.closest(".dia-livro"); if (!box) return;
  const dSel = box.querySelector("[data-dd]"), mSel = box.querySelector("[data-mm]");
  const m = +mSel.value, max = m ? DIM[m - 1] : 31;
  if (ev.target === mSel){ const cur = +dSel.value; dSel.innerHTML = optsDia(cur > max ? 0 : cur, max, m, box.dataset.diaId); }
  const d = +dSel.value; if (!d || !m) return;
  const n = paraDia(d, m), id = box.dataset.diaId, oc = ocupante(n, id);
  if (oc){ toast(`${nomeDia(n)} já está ocupado por “${oc.titulo}”. Escolha outro dia ou tire o dia daquele devocional primeiro.`); renderDev(); return; }
  try{
    await dados.updDev(id, { ordem: n });
    const x = BASE.dev.find(z => z.id === id); if (x) x.ordem = n;
    toast(`Salvo em ${nomeDia(n)}.`);
    renderDev(); renderCal();
  }catch(e){ toast("Não foi possível salvar o dia. Tente de novo."); }
});
$("#f-busca-esc").addEventListener("input", renderEsc);
$$(".abas button").forEach(b => b.addEventListener("click", () => {
  $$(".abas button").forEach(x => { x.setAttribute("aria-selected", x === b); $("#" + x.dataset.aba).classList.toggle("hide", x !== b); });
}));

let editId = null, confAcao = null;
const dConf = $("#dlg-conf"), dEd = $("#dlg-edit");
function confirma(tit, txt, fn){ $("#conf-tit").textContent = tit; $("#conf-txt").textContent = txt; confAcao = fn; dConf.showModal(); }
$("#conf-ok").addEventListener("click", async () => { dConf.close(); if (confAcao){ try{ await confAcao(); }catch(e){ toast("Não foi possível excluir."); } confAcao = null; carregaPainel(); } });

$("#v-painel").addEventListener("click", async ev => {
  const b = ev.target.closest("[data-ac]"); if (!b) return;
  const id = b.dataset.id, ac = b.dataset.ac;
  const d = BASE.dev.find(x => x.id === id);
  try{
    if (ac === "apr"){ await dados.updDev(id, { status: "aprovado" }); toast("Devocional aprovado."); }
    else if (ac === "semdia"){ await dados.updDev(id, { ordem: null }); toast("Dia removido."); }
    else if (ac === "rev"){ await dados.updDev(id, { status: "revisar" }); toast("Marcado para revisar."); }
    else if (ac === "ed" && d){
      editId = id; $("#e-tit").value = d.titulo || ""; $("#e-ref").value = d.referencia || ""; { const [dd, mm] = d.ordem ? deDia(d.ordem) : [0, 0]; $("#e-dia").innerHTML = optsDia(dd, mm ? DIM[mm - 1] : 31, mm, id); $("#e-mes").innerHTML = optsMes(mm); }
      $("#e-txt").value = d.texto || ""; $("#e-ora").value = d.oracao || ""; $("#e-st").value = d.status || "recebido"; dEd.showModal(); return;
    }
    else if (ac === "del" && d){ confirma("Excluir devocional?", `“${d.titulo}”, de ${nomeDe(d.escritor_id)}, será apagado de vez.`, () => dados.delDev(id)); return; }
    else if (ac === "delesc"){ const e = BASE.esc.find(x => x.id === id); confirma("Excluir escritor?", `${e ? e.nome : "Este escritor"} e todos os devocionais enviados por ele(a) serão apagados de vez.`, () => dados.delEsc(id)); return; }
    carregaPainel();
  }catch(e){ toast("Não foi possível salvar. Tente de novo."); }
});
$("#e-mes").addEventListener("change", () => { const m = +$("#e-mes").value, max = m ? DIM[m - 1] : 31, cur = +$("#e-dia").value; $("#e-dia").innerHTML = optsDia(cur > max ? 0 : cur, max, m, editId); });
$("#salvar-ed").addEventListener("click", async () => {
  const ed = +$("#e-dia").value, em = +$("#e-mes").value;
  if ((ed && !em) || (!ed && em) || (em && ed > DIM[em - 1])){ toast("Escolha um dia e mês válidos, ou deixe os dois em branco."); return; }
  const o = ed && em ? paraDia(ed, em) : null, oc = o && ocupante(o, editId);
  if (oc){ toast(`${nomeDia(o)} já está ocupado por “${oc.titulo}”. Escolha outro dia.`); return; }
  try{
    await dados.updDev(editId, { titulo: $("#e-tit").value.trim(), referencia: $("#e-ref").value.trim(), ordem: o,
      texto: $("#e-txt").value.trim(), oracao: $("#e-ora").value.trim(), status: $("#e-st").value });
    dEd.close(); toast("Alterações salvas."); carregaPainel();
  }catch(e){ toast("Não foi possível salvar. Tente de novo."); }
});

/* ---------- Exportação ---------- */
function baixa(nome, conteudo, tipo){
  try{
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    $("#exp-msg").textContent = "Arquivo gerado: " + nome;
  }catch(e){ $("#exp-msg").textContent = "Não foi possível baixar o arquivo neste navegador."; }
}
const ordenaLivro = l => [...l].sort((a, b) => (a.ordem ?? 1e9) - (b.ordem ?? 1e9) || String(a.created_at).localeCompare(String(b.created_at)));
$("#b-livro").addEventListener("click", () => {
  const l = ordenaLivro(BASE.dev.filter(d => !$("#so-apr").checked || d.status === "aprovado"));
  if (!l.length){ $("#exp-msg").textContent = $("#so-apr").checked ? "Ainda não há devocionais aprovados." : "Ainda não há devocionais."; return; }
  const par = t => esc(t).split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>Livro Imersão</title>
<style>body{font-family:Georgia,serif;font-size:12pt;line-height:1.5}h1{font-size:30pt;text-align:center;color:#064352;margin-top:200pt}h2{font-size:20pt;color:#064352;margin:0 0 4pt}.ref{font-style:italic;color:#086477;font-size:11.5pt;border-left:3pt solid #D9C5A0;padding-left:8pt}.aut{font-family:Arial;color:#555;font-size:10pt;margin-bottom:14pt}.ora{font-style:italic;background:#F8F5ED;padding:8pt}.dia{font-family:Arial;font-size:10pt;letter-spacing:2pt;color:#398DAB}</style></head><body>
<h1>Livro Imersão</h1><p style="text-align:center;font-style:italic">Um mergulho diário nas profundezas da Palavra de Deus</p>
${l.map((d, i) => `<br clear="all" style="page-break-before:always"><p class="dia">${d.ordem ? esc(nomeDia(d.ordem).toUpperCase()) : "SEM DIA DEFINIDO"}</p><h2>${esc(d.titulo)}</h2><p class="ref">${esc(separaRef(d.referencia).ref)}${separaRef(d.referencia).ver ? " <span style=\"font-style:normal;font-size:9pt;color:#555\">(" + esc(abrevVer(separaRef(d.referencia).ver)) + ")</span>" : ""}</p><p class="aut">Por ${esc(nomeDe(d.escritor_id))}</p>${par(d.texto)}<p><b>Oração</b></p><div class="ora">${par(d.oracao)}</div>`).join("")}
</body></html>`;
  baixa("Livro-Imersao-devocionais.doc", "﻿" + html, "application/msword");
});
$("#b-csv").addEventListener("click", () => {
  if (!BASE.esc.length){ $("#exp-msg").textContent = "Ainda não há escritores cadastrados."; return; }
  const q = v => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const linhas = [["Nome", "CPF", "Nascimento", "E-mail", "Endereço", "CEP", "Devocionais", "Cadastro"].map(q).join(";")]
    .concat(BASE.esc.map(e => [e.nome, e.cpf, dataBR(e.nascimento), e.email, e.endereco, e.cep, BASE.dev.filter(d => d.escritor_id === e.id).length, quando(e.created_at)].map(q).join(";")));
  baixa("Livro-Imersao-escritores.csv", "﻿" + linhas.join("\r\n"), "text/csv;charset=utf-8");
});

rota();
}
