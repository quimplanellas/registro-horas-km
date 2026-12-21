/* Registro de horas y km · todo se guarda en localStorage de este navegador; nada sale del dispositivo. */
"use strict";
{
  const VERSION = "2.1.0";
  const KEY = "rhk-data-v1";
  const $ = id => document.getElementById(id);
  const MONTHS = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  const DOW = ["dom","lun","mar","mié","jue","vie","sáb"];
  const TRAVEL = [0,0.5,1,1.5,2,3,4];
  const WORK = [1,2,3,4,5,6,7,8,9,10];
  const BACKUP_DAYS = 30;

  const iso = d => d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  const todayStr = () => iso(new Date());
  const dmy = s => s.split("-").reverse().join("/");
  const fmt = (n,dec=0) => Number(n||0).toLocaleString("es-ES",{minimumFractionDigits:dec,maximumFractionDigits:dec});
  const fh = n => Number(n||0).toLocaleString("es-ES",{maximumFractionDigits:2});
  const numInput = v => { const x = parseFloat(String(v??"").replace(",",".")); return isNaN(x) ? null : x; };
  const dec = v => v === null || v === undefined || v === "" ? "" : String(v).replace(".",",");
  const rid = () => Math.random().toString(36).slice(2,8)+Date.now().toString(36).slice(-4);
  const el = (tag,cls,text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s+"T12:00:00"));
  const clean = (s,max) => String(s??"").replace(/[\u0000-\u001f]/g," ").trim().slice(0,max);

  /* ---------- datos ---------- */
  let data = { v:1, labs:[], entries:[], lastBackup:null, started:false };
  let storageOk = true;
  function load(){
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const d = JSON.parse(raw); data = { ...data, ...d, labs:d.labs||[], entries:d.entries||[] }; }
    } catch(e){ storageOk = false; }
  }
  function persist(){
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch(e){ setErr(e && e.name === "QuotaExceededError" ? "El almacenamiento está lleno. Haz una copia y borra meses antiguos." : "No se pudo guardar en este navegador."); return false; }
  }
  let persistAsked = false;
  function askPersist(){
    if (persistAsked || !navigator.storage || !navigator.storage.persist) return;
    persistAsked = true; navigator.storage.persist().catch(()=>{});
  }

  const labs = () => data.labs;
  const entries = () => data.entries;
  const labByName = n => labs().find(l => l.name === n);
  const myKm = lab => (!lab || lab.km === undefined || lab.km === null) ? null : Number(lab.km);

  let sel = { lab:null, travel:null, work:null }, curDate = todayStr(), lastSaved = null, statusErr = "";
  let view = (() => { const d = new Date(); return { y:d.getFullYear(), m:d.getMonth() }; })();
  let editingId = null, panelStack = [];

  function saveKm(labId, v){
    data.labs = labs().map(l => { if (l.id !== labId) return l; const o = { id:l.id, name:l.name }; if (v !== null && !isNaN(v)) o.km = Number(v); return o; });
    persist(); renderAll();
  }

  /* ---------- cálculos ---------- */
  function inRange(from,to){ return entries().filter(e => e.date >= from && e.date <= to); }
  function monthList(y,m){ const p = y+"-"+String(m+1).padStart(2,"0"); return entries().filter(e => e.date.startsWith(p)); }
  function totals(list){ return {
    km: list.reduce((t,e)=>t+(Number(e.km)||0),0),
    work: list.reduce((t,e)=>t+(Number(e.work)||0),0),
    travel: list.reduce((t,e)=>t+(Number(e.travel)||0),0),
    days: new Set(list.map(e=>e.date)).size }; }
  function usage(){ const u = {}; entries().forEach(e => u[e.lab] = (u[e.lab]||0)+1); return u; }
  function sortedLabs(){ const u = usage(); return [...labs()].sort((a,b)=>(u[b.name]||0)-(u[a.name]||0)||a.name.localeCompare(b.name,"es")); }
  function setErr(t){ statusErr = t; renderStatus(); clearTimeout(setErr.t); setErr.t = setTimeout(()=>{ statusErr=""; renderStatus(); },5000); }
  function dateLabel(s){
    const d = new Date(s+"T12:00:00"); const base = DOW[d.getDay()]+" "+d.getDate()+" "+MONTHS[d.getMonth()].slice(0,3);
    if (s === todayStr()) return "Hoy, "+base;
    if (s === iso(new Date(Date.now()-864e5))) return "Ayer, "+base;
    return base.charAt(0).toUpperCase()+base.slice(1)+(d.getFullYear()!==new Date().getFullYear()?" "+d.getFullYear():"");
  }
  const daysSince = isoTs => isoTs ? Math.floor((Date.now()-new Date(isoTs).getTime())/864e5) : null;

  /* ---------- pantalla principal ---------- */
  function btn(cls,pressed,onclick){ const b = el("button",cls); b.type = "button"; if (pressed !== null) b.setAttribute("aria-pressed",pressed?"true":"false"); b.onclick = onclick; return b; }

  function renderMain(){
    $("dateTxt").textContent = dateLabel(curDate);
    $("dateBtn").classList.toggle("past", curDate !== todayStr());
    $("dateSub").textContent = curDate === todayStr() ? "Toca para cambiar la fecha" : "Toca para volver a hoy o cambiarla";
    const cd = new Date(curDate+"T12:00:00"); const t = totals(monthList(cd.getFullYear(),cd.getMonth()));
    $("topKm").textContent = fmt(t.km)+" km"; $("topMonth").textContent = MONTHS[cd.getMonth()];
    const g = $("labGrid"); g.textContent = "";
    const list = sortedLabs();
    if (!list.length){
      const box = el("div","empty-labs"); box.append(el("span",null,"Aún no tienes laboratorios."));
      const b = btn("primary",null,()=>openPanel("labs")); b.textContent = "Añadir laboratorios"; box.append(b);
      g.append(box);
    } else {
      const top = list.slice(0,11);
      if (sel.lab && !top.some(l=>l.name===sel.lab)){ const s = labByName(sel.lab); if (s) top[top.length===11?10:top.length] = s; }
      top.forEach(l => { const b = btn("tile",sel.lab===l.name,()=>pickLab(l.name)); const k = myKm(l); b.append(el("span","n",l.name),el("span","k",k===null?"¿km?":fmt(k)+" km")); g.append(b); });
      const more = btn("tile more",null, list.length>11 ? openAllLabs : ()=>openPanel("labs"));
      more.append(el("span","n",list.length>11?"Todos…":"+ Nuevo"), el("span","k",list.length>11?list.length+" labs":"laboratorio"));
      g.append(more);
    }
    hourGrid($("travelGrid"),TRAVEL,sel.travel,v=>{ sel.travel=v; afterPick(); },"Horas de viaje",false);
    hourGrid($("workGrid"),WORK,sel.work,v=>{ sel.work=v; afterPick(); },"Horas en el laboratorio",true);
    renderWarn(); renderStatus();
  }
  function hourGrid(g,values,cur,set,title,span){
    g.textContent = "";
    values.forEach(v => { const b = btn("hbtn",cur===v,()=>set(cur===v?null:v)); b.textContent = fh(v); g.append(b); });
    const isOther = cur !== null && !values.includes(cur);
    const o = btn("hbtn"+(span?" span2":""),isOther,()=>askNumber(title,"Horas",isOther?cur:"",v=>set(v)));
    o.textContent = isOther ? fh(cur)+" h" : "Otra"; g.append(o);
  }
  function renderWarn(){
    const w = $("warn"); w.textContent = "";
    if (!storageOk){ w.append(el("span",null,"Este navegador no deja guardar datos (¿modo privado?). Lo que apuntes se perderá.")); w.hidden = false; return; }
    const ds = daysSince(data.lastBackup);
    if (entries().length >= 5 && (ds === null || ds >= BACKUP_DAYS)){
      w.append(el("span",null, ds===null ? "Aún no has guardado ninguna copia de seguridad." : "Hace "+ds+" días de tu última copia."));
      const b = btn("",null,()=>openPanel("backup")); b.textContent = "Hacer copia"; w.append(b);
      w.hidden = false; return;
    }
    w.hidden = true;
  }
  function renderStatus(){
    const s = $("status"); s.textContent = ""; s.className = "status";
    if (statusErr){ s.classList.add("err"); s.textContent = statusErr; return; }
    const picking = sel.lab || sel.travel !== null || sel.work !== null;
    if (lastSaved && !picking){
      s.classList.add("saved");
      const t = el("div","txt"); t.append(el("b",null,"✓ Guardado"), el("span",null,lastSaved.lab+" · "+fmt(lastSaved.km)+" km · "+fh(lastSaved.travel)+" h viaje · "+fh(lastSaved.work)+" h lab"));
      const u = btn("",null,undo); u.textContent = "Deshacer";
      const r = btn("",null,()=>{ const e = entries().find(x=>x.id===lastSaved.id); if (e) openEdit(e); }); r.textContent = "Nota";
      s.append(t,u,r); return;
    }
    s.classList.add("hint");
    if (!sel.lab) s.textContent = sel.travel!==null||sel.work!==null ? "Falta el laboratorio" : "Toca un laboratorio";
    else if (sel.travel === null) s.textContent = sel.lab+" · ahora las horas de viaje";
    else s.textContent = sel.lab+" · "+fh(sel.travel)+" h de viaje · y las horas de laboratorio";
  }

  function pickLab(name){
    sel.lab = sel.lab === name ? null : name;
    const lab = labByName(name);
    if (sel.lab && myKm(lab) === null){
      renderMain();
      askNumber("Primera vez en "+name,"Km de ida y vuelta desde tu casa","",v=>{ saveKm(lab.id,v); afterPick(); }, ()=>{ sel.lab=null; renderMain(); });
      return;
    }
    afterPick();
  }
  function afterPick(){
    renderMain();
    if (!sel.lab || sel.travel === null || sel.work === null) return;
    const km = myKm(labByName(sel.lab));
    if (km === null) return;
    const e = { id:curDate+"-"+rid(), date:curDate, lab:sel.lab, km, travel:sel.travel, work:sel.work, note:"", updatedAt:new Date().toISOString() };
    data.entries.push(e);
    if (!persist()){ data.entries.pop(); return; }
    askPersist();
    sel = { lab:null, travel:null, work:null }; lastSaved = e; renderMain();
  }
  function undo(){
    if (!lastSaved) return;
    data.entries = entries().filter(e=>e.id!==lastSaved.id); persist(); lastSaved = null; renderAll();
  }

  $("dateBtn").onclick = () => {
    openSheet("Fecha del día", body => {
      const i = el("input"); i.type = "date"; i.id = "sheetDate"; i.value = curDate; i.setAttribute("aria-label","Fecha");
      const today = btn("ghost left",null,()=>{ curDate = todayStr(); closeSheet(); renderMain(); }); today.textContent = "Volver a hoy";
      body.append(i,today); return () => { if (isDate(i.value)){ curDate = i.value; renderMain(); } };
    });
  };

  /* ---------- hoja inferior ---------- */
  let sheetOk = null, sheetCancel = null;
  function openSheet(title,build,onCancel){
    $("sheetTitle").textContent = title; const b = $("sheetBody"); b.textContent = "";
    $("sheetOk").hidden = false;
    sheetOk = build(b); sheetCancel = onCancel || null;
    $("sheet").hidden = false; $("sheetScrim").hidden = false;
    const f = b.querySelector("input"); if (f) setTimeout(()=>f.focus(),30);
  }
  function closeSheet(){ $("sheet").hidden = true; $("sheetScrim").hidden = true; sheetOk = null; }
  $("sheet").addEventListener("submit", e => { e.preventDefault(); const f = sheetOk; if (f && f() === false) return; closeSheet(); });
  const cancelSheet = () => { const c = sheetCancel; closeSheet(); sheetCancel = null; if (c) c(); };
  $("sheetCancel").onclick = cancelSheet; $("sheetScrim").onclick = cancelSheet;
  function askNumber(title,label,value,onOk,onCancel){
    openSheet(title, body => {
      const l = el("label","f",label); l.htmlFor = "sheetNum"; const i = el("input","num"); i.id = "sheetNum"; i.type = "text"; i.inputMode = "decimal"; i.value = dec(value);
      const m = el("div","msg"); body.append(l,i,m);
      return () => { const v = numInput(i.value); if (v === null || v < 0 || v > 5000){ m.textContent = "Escribe un número válido."; return false; } sheetCancel = null; onOk(v); };
    }, onCancel);
  }
  function openAllLabs(){
    openSheet("Todos tus laboratorios", body => {
      const c = el("div","chips");
      sortedLabs().forEach(l => { const b = btn("chip",sel.lab===l.name,()=>{ closeSheet(); pickLab(l.name); }); b.textContent = l.name; c.append(b); });
      const add = btn("ghost left",null,()=>{ closeSheet(); openPanel("labs"); }); add.textContent = "+ Añadir otro laboratorio";
      body.append(c,add); $("sheetOk").hidden = true; return null;
    });
  }

  /* ---------- menú ---------- */
  function openMenu(){ renderDrawer(); $("drawer").hidden = false; $("scrim").hidden = false; $("closeMenu").focus(); }
  function closeMenu(){ $("drawer").hidden = true; $("scrim").hidden = true; }
  $("menuBtn").onclick = openMenu; $("closeMenu").onclick = closeMenu; $("scrim").onclick = closeMenu;
  document.addEventListener("keydown", e => { if (e.key === "Escape"){ if (!$("sheet").hidden) cancelSheet(); else if (!$("drawer").hidden) closeMenu(); else if (panelStack.length && $("p-onboard").hidden) back(); } });
  function renderDrawer(){
    const d = new Date(curDate+"T12:00:00"); const t = totals(monthList(d.getFullYear(),d.getMonth()));
    $("drMonth").textContent = MONTHS[d.getMonth()]+" "+d.getFullYear();
    $("drKm").textContent = fmt(t.km); $("drDays").textContent = t.days; $("drWork").textContent = fh(t.work); $("drTravel").textContent = fh(t.travel);
    const ds = daysSince(data.lastBackup);
    $("backupSub").textContent = ds === null ? "Aún sin copia" : ds === 0 ? "Última copia: hoy" : "Última copia: hace "+ds+" días";
  }
  document.querySelectorAll("[data-open]").forEach(b => b.onclick = () => {
    closeMenu(); const d = new Date(curDate+"T12:00:00"); view = { y:d.getFullYear(), m:d.getMonth() };
    if (b.dataset.open === "export") setRange(...monthRange(view.y,view.m));
    openPanel(b.dataset.open);
  });

  /* ---------- paneles ---------- */
  function openPanel(name){
    const id = "p-"+name; if (panelStack[panelStack.length-1] !== id) panelStack.push(id);
    document.querySelectorAll(".panel").forEach(p => p.hidden = p.id !== id);
    renderPanels(); $(id).scrollTop = 0;
  }
  function back(){
    panelStack.pop(); const top = panelStack[panelStack.length-1];
    document.querySelectorAll(".panel").forEach(p => p.hidden = p.id !== top);
    if (!top){ editingId = null; renderMain(); }
    renderPanels();
  }
  document.querySelectorAll("[data-back]").forEach(b => b.onclick = back);
  function renderPanels(){
    if (!$("p-days").hidden) renderDays();
    if (!$("p-labs").hidden) renderLabsTable();
    if (!$("p-months").hidden) renderMonths();
    if (!$("p-export").hidden) renderExportInfo();
    if (!$("p-backup").hidden) renderBackup();
    if (!$("p-about").hidden) renderAbout();
  }

  function renderDays(){
    $("dMonth").textContent = MONTHS[view.m]+" "+view.y;
    const list = monthList(view.y,view.m).sort((a,b)=>b.date.localeCompare(a.date)||String(b.updatedAt).localeCompare(String(a.updatedAt)));
    const t = totals(list);
    $("dKm").textContent = fmt(t.km); $("dWork").textContent = fh(t.work); $("dTravel").textContent = fh(t.travel); $("dDays").textContent = t.days;
    const ul = $("log"); ul.textContent = "";
    if (!list.length){ ul.append(el("li","emptyrow","No hay días apuntados en este mes.")); return; }
    list.forEach(e => {
      const li = el("li"); const b = el("button","entry"); b.type = "button";
      const d = new Date(e.date+"T12:00:00");
      const dd = el("div","date"); dd.append(el("b",null,String(d.getDate())),DOW[d.getDay()]);
      const w = el("div","what"); w.append(el("div","l",e.lab||"—"), el("p",null,fh(e.travel)+" h viaje"+(e.note?" · "+e.note:"")));
      const f = el("div","figs"); f.append(el("div","k",fmt(e.km)+" km"), el("div",null,fh(e.work)+" h lab"));
      b.append(dd,w,f); b.onclick = () => openEdit(e); li.append(b); ul.append(li);
    });
  }
  $("prevM").onclick = () => { view.m--; if (view.m<0){ view.m=11; view.y--; } renderDays(); };
  $("nextM").onclick = () => { view.m++; if (view.m>11){ view.m=0; view.y++; } renderDays(); };
  $("exportDays").onclick = () => { setRange(...monthRange(view.y,view.m)); openPanel("export"); };

  function renderMonths(){
    const box = $("monthsList"); box.textContent = "";
    const keys = [...new Set(entries().map(e=>e.date.slice(0,7)))].sort().reverse();
    if (!keys.length){ box.append(el("p","note","Aún no hay días apuntados.")); return; }
    keys.forEach(k => {
      const [y,m] = k.split("-").map(Number); const t = totals(monthList(y,m-1));
      const b = el("button","mrow"); b.type = "button";
      const s = el("span","s"); s.append(el("em",null,fmt(t.km)+" km")," · "+fh(t.work)+" h lab · "+fh(t.travel)+" h viaje");
      b.append(el("b",null,MONTHS[m-1]+" "+y), el("span","note",t.days+(t.days===1?" día":" días")), s);
      b.onclick = () => { view = { y, m:m-1 }; openPanel("days"); };
      box.append(b);
    });
  }

  function renderLabsTable(){
    const box = $("labsTable"); box.textContent = "";
    if (!labs().length){ box.append(el("p","note","Tu lista está vacía. Añade tu primer laboratorio arriba.")); return; }
    [...labs()].sort((a,b)=>a.name.localeCompare(b.name,"es")).forEach(l => {
      const r = el("div","labrow");
      const i = el("input","num"); i.type = "text"; i.inputMode = "decimal"; i.placeholder = "km"; i.id = "km-"+l.id; i.setAttribute("aria-label","Km a "+l.name);
      const k = myKm(l); i.value = dec(k); i.onchange = () => saveKm(l.id, i.value === "" ? null : numInput(i.value));
      const x = btn("ghost danger",null,()=>{ if (x.dataset.c){ data.labs = labs().filter(o=>o.id!==l.id); persist(); renderAll(); } else { x.dataset.c = "1"; x.textContent = "¿Sí?"; setTimeout(()=>{ x.dataset.c=""; x.textContent="✕"; },3000); } });
      x.textContent = "✕"; x.setAttribute("aria-label","Quitar "+l.name);
      r.append(el("div","n",l.name),i,x); box.append(r);
    });
  }
  function addLab(name,km){
    name = clean(name,60); if (!name) return null;
    const ex = labs().find(l=>l.name.toLowerCase()===name.toLowerCase());
    if (ex) return ex;
    const o = { id:rid(), name }; if (km !== null && km !== undefined && !isNaN(km)) o.km = Number(km);
    data.labs.push(o); return o;
  }
  $("addLab").addEventListener("submit", ev => {
    ev.preventDefault();
    const name = clean($("newLabName").value,60), km = $("newLabKm").value === "" ? null : numInput($("newLabKm").value); if (!name) return;
    const ex = labs().find(l=>l.name.toLowerCase()===name.toLowerCase());
    if (ex){ if (km !== null) saveKm(ex.id,km); else { $("lMsg").textContent = name+" ya está en tu lista."; return; } }
    else { addLab(name,km); persist(); }
    data.started = true; persist();
    $("newLabName").value = ""; $("newLabKm").value = ""; $("lMsg").textContent = ""; renderAll(); $("newLabName").focus();
  });

  /* importar laboratorios desde Excel */
  function xMsg(t,err){ const m = $("xMsg"); m.className = "msg"+(err?"":" ok"); m.textContent = t; }
  $("labXlsx").onchange = async ev => {
    const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
    let rows;
    try { rows = await MiniXLSX.readFirstSheet(f); }
    catch(e){
      const why = { extension:"Solo se admiten archivos Excel (.xlsx). Si es un .xls o .csv, ábrelo en Excel y guárdalo como .xlsx.",
        nozip:"Ese archivo no es un Excel válido (.xlsx).", noxlsx:"Ese archivo no es un Excel válido (.xlsx).",
        grande:"El archivo es demasiado grande.", metodo:"Este navegador no puede leer el Excel. Actualízalo e inténtalo de nuevo." }[e && e.message];
      xMsg(why || "No se pudo leer el Excel.", true); return;
    }
    const isName = h => /^(nombre del |nom del )?(laboratori[oa]?s?|nombre|centro|cliente|destino|hospital)\b/i.test(String(h).trim());
    const isKm = h => /^(km|kil[oó]metros?)\b/i.test(String(h).trim());
    let hi = rows.findIndex(r => r.some(isName));
    let iN = 0, iK = 1;
    if (hi >= 0){ iN = rows[hi].findIndex(isName); iK = rows[hi].findIndex(isKm); }
    // Si la columna es de solo ida ("Km ida"), se multiplica por 2.
    const kmHead = hi >= 0 && iK >= 0 ? String(rows[hi][iK]) : "";
    const factor = /\bida\b/i.test(kmHead) && !/vuelta/i.test(kmHead) ? 2 : 1;
    let added = 0, updated = 0, same = 0, bad = 0;
    rows.slice(hi+1).forEach(r => {
      const name = clean(r[iN],60); if (!name) return;
      const kmRaw = iK >= 0 ? String(r[iK] ?? "").trim() : "";
      const km1 = kmRaw === "" ? null : numInput(kmRaw);
      const km = km1 === null ? null : Math.round(km1*factor*10)/10;
      if (kmRaw !== "" && (km === null || km < 0 || km > 5000)){ bad++; }
      const ex = labs().find(l=>l.name.toLowerCase()===name.toLowerCase());
      const okKm = km !== null && km >= 0 && km <= 5000 ? km : null;
      if (!ex){ addLab(name, okKm); added++; }
      else if (okKm !== null && myKm(ex) !== okKm){ ex.km = okKm; updated++; }
      else same++;
    });
    if (!added && !updated && !same){ xMsg("No he encontrado laboratorios en la primera hoja. Pon los nombres en una columna con el título \u00abLaboratorio\u00bb.", true); return; }
    data.started = true; persist(); renderAll();
    xMsg(added+" añadidos"+(updated?", "+updated+" con km actualizados":"")+(same?", "+same+" ya estaban":"")+(bad?". "+bad+" km no se entendieron y se dejaron vacíos":"")+(factor===2?". Km de ida multiplicados por 2":"")+".");
  };
  $("labTpl").onclick = () => download(MiniXLSX.build("Laboratorios",[["Laboratorio","Km ida y vuelta"]],[36,18]), "plantilla-laboratorios.xlsx");

  /* ---------- editar ---------- */
  function openEdit(e){
    editingId = e.id;
    $("eDate").value = e.date; $("eKm").value = dec(e.km); $("eTravel").value = dec(e.travel); $("eWork").value = dec(e.work); $("eNote").value = e.note || "";
    const s = $("eLab"); s.textContent = ""; const names = new Set(labs().map(l=>l.name)); if (e.lab) names.add(e.lab);
    [...names].sort((a,b)=>a.localeCompare(b,"es")).forEach(n => { const o = el("option",null,n); o.value = n; s.append(o); });
    s.value = e.lab || "";
    $("eDel").textContent = "Borrar"; $("eDel").dataset.c = ""; $("eMsg").textContent = "";
    openPanel("edit");
  }
  $("editForm").addEventListener("submit", ev => {
    ev.preventDefault(); if (!editingId) return;
    const date = $("eDate").value; if (!isDate(date)){ $("eMsg").textContent = "Fecha no válida."; return; }
    const upd = { date, lab:$("eLab").value, km:numInput($("eKm").value)||0, travel:numInput($("eTravel").value)||0, work:numInput($("eWork").value)||0, note:clean($("eNote").value,500), updatedAt:new Date().toISOString() };
    data.entries = entries().map(x => x.id === editingId ? { ...x, ...upd } : x);
    if (!persist()){ $("eMsg").textContent = "No se pudieron guardar los cambios."; return; }
    if (lastSaved && lastSaved.id === editingId) lastSaved = { ...lastSaved, ...upd };
    back();
  });
  $("eDel").onclick = () => {
    const b = $("eDel"); if (!b.dataset.c){ b.dataset.c = "1"; b.textContent = "Toca otra vez para borrar"; return; }
    data.entries = entries().filter(x=>x.id!==editingId); persist();
    if (lastSaved && lastSaved.id === editingId) lastSaved = null;
    back();
  };

  /* ---------- descargas ---------- */
  function download(blob,filename){
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = filename; a.rel = "noopener";
    document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }

  /* ---------- exportar a Excel ---------- */
  function monthRange(y,m){ return [iso(new Date(y,m,1)), iso(new Date(y,m+1,0))]; }
  function setRange(a,b){ $("exFrom").value = a; $("exTo").value = b; renderExportInfo(); }
  function renderExportInfo(){
    const q = $("exQuick"); if (!q.childElementCount){
      const now = new Date();
      [["Este mes",()=>monthRange(now.getFullYear(),now.getMonth())],
       ["Mes pasado",()=>monthRange(now.getFullYear(),now.getMonth()-1)],
       ["Este año",()=>[now.getFullYear()+"-01-01",now.getFullYear()+"-12-31"]]]
      .forEach(([t,f]) => { const b = btn("chip",null,()=>setRange(...f())); b.textContent = t; q.append(b); });
    }
    const a = $("exFrom").value, b = $("exTo").value; $("exMsg").textContent = "";
    if (!isDate(a) || !isDate(b)){ $("exInfo").textContent = "Elige las fechas."; return; }
    if (a > b){ $("exInfo").textContent = "La fecha de inicio es posterior a la final."; return; }
    const list = inRange(a,b), t = totals(list);
    $("exInfo").textContent = list.length ? list.length+(list.length===1?" visita":" visitas")+" · "+fmt(t.km)+" km · "+fh(t.travel)+" h viaje · "+fh(t.work)+" h lab" : "No hay visitas en esas fechas.";
  }
  $("exFrom").onchange = renderExportInfo; $("exTo").onchange = renderExportInfo;
  $("exGo").onclick = () => {
    const a = $("exFrom").value, b = $("exTo").value;
    if (!isDate(a) || !isDate(b) || a > b){ $("exMsg").textContent = "Revisa las fechas."; return; }
    const list = inRange(a,b).sort((x,y)=>x.date.localeCompare(y.date)||String(x.updatedAt).localeCompare(String(y.updatedAt)));
    if (!list.length){ $("exMsg").textContent = "No hay visitas en esas fechas."; return; }
    const rows = [["Fecha","Laboratorio","Km","Horas viaje","Horas laboratorio","Horas totales","Nota"]];
    list.forEach((e,i) => { const r = i+2; rows.push([{date:e.date}, e.lab, Number(e.km)||0, Number(e.travel)||0, Number(e.work)||0, {f:`D${r}+E${r}`, v:(Number(e.travel)||0)+(Number(e.work)||0)}, e.note||""]); });
    const n = list.length+1, t = totals(list);
    rows.push([{v:"TOTAL",s:4},{v:t.days+(t.days===1?" día":" días"),s:4},{f:`SUM(C2:C${n})`,v:t.km,s:5},{f:`SUM(D2:D${n})`,v:t.travel,s:5},{f:`SUM(E2:E${n})`,v:t.work,s:5},{f:`SUM(F2:F${n})`,v:t.travel+t.work,s:5},{v:"",s:4}]);
    const sameMonth = a.slice(0,7) === b.slice(0,7) && a.endsWith("-01") && b === monthRange(+a.slice(0,4), +a.slice(5,7)-1)[1];
    const tag = sameMonth ? a.slice(0,7) : a+"_a_"+b;
    const sheet = sameMonth ? MONTHS[+a.slice(5,7)-1]+" "+a.slice(0,4) : dmy(a).replace(/\//g,"-")+" a "+dmy(b).replace(/\//g,"-");
    try { download(MiniXLSX.build(sheet, rows, [12,28,9,12,16,14,40]), "registro-horas-km_"+tag+".xlsx"); $("exMsg").className = "msg ok"; $("exMsg").textContent = "Descargado."; }
    catch(e){ $("exMsg").className = "msg"; $("exMsg").textContent = "No se pudo crear el archivo."; }
  };

  /* ---------- copia de seguridad ---------- */
  function renderBackup(){
    const ds = daysSince(data.lastBackup);
    $("lastBackup").textContent = (ds === null ? "Aún no has descargado ninguna copia." : "Última copia: "+dmy(data.lastBackup.slice(0,10))+".")+" Tienes "+entries().length+" visitas y "+labs().length+" laboratorios.";
  }
  $("bkSave").onclick = () => {
    const payload = { app:"registro-horas-km", format:1, exportedAt:new Date().toISOString(), labs:labs(), entries:entries() };
    download(new Blob([JSON.stringify(payload,null,1)],{type:"application/json"}), "copia-registro-horas-km_"+todayStr()+".json");
    data.lastBackup = new Date().toISOString(); persist(); renderBackup(); renderWarn();
    bkMsg("Copia descargada. Guárdala fuera del móvil (correo a ti mismo, nube personal…).");
  };
  function bkMsg(t,err){ const m = $("bkMsg"); m.className = "msg"+(err?"":" ok"); m.textContent = t; }
  function sanitizeEntry(e){
    if (!e || typeof e !== "object" || !isDate(String(e.date||""))) return null;
    const n = v => { const x = Number(v); return isFinite(x) && x >= 0 && x < 10000 ? x : 0; };
    return { id:clean(e.id,60)||e.date+"-"+rid(), date:e.date, lab:clean(e.lab ?? (e.labs||[])[0],60)||"—", km:n(e.km), travel:n(e.travel ?? e.travelHours), work:n(e.work ?? e.workHours), note:clean(e.note ?? e.summary,500), updatedAt:clean(e.updatedAt,40)||new Date().toISOString() };
  }
  function mergeEntries(list){
    const byId = new Map(entries().map(e=>[e.id,e])); let added = 0, updated = 0;
    list.forEach(e => { const old = byId.get(e.id); if (!old){ byId.set(e.id,e); added++; } else if (String(e.updatedAt) > String(old.updatedAt)){ byId.set(e.id,e); updated++; } });
    data.entries = [...byId.values()]; return { added, updated };
  }
  $("bkFile").onchange = async ev => {
    const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
    try {
      if (f.size > 20e6) throw new Error("grande");
      const d = JSON.parse(await f.text());
      if (!d || d.app !== "registro-horas-km" || !Array.isArray(d.entries)) throw new Error("formato");
      (d.labs||[]).forEach(l => { if (l && l.name){ const km = l.km === undefined || l.km === null ? null : Number(l.km); const ex = labs().find(x=>x.name.toLowerCase()===clean(l.name,60).toLowerCase()); if (!ex) addLab(l.name, isFinite(km)?km:null); else if (myKm(ex)===null && km!==null && isFinite(km)) ex.km = km; } });
      const r = mergeEntries(d.entries.map(sanitizeEntry).filter(Boolean));
      data.started = true; persist(); renderAll(); renderOnboard();
      bkMsg("Copia recuperada: "+r.added+" visitas nuevas"+(r.updated?", "+r.updated+" actualizadas":"")+".");
    } catch(e){ bkMsg("Ese archivo no es una copia válida de esta app.", true); }
  };

  /* importar CSV del registro antiguo (separador ;, fechas dd/mm/aaaa, decimales con coma) */
  function parseCSV(text, sep){
    const rows = []; let row = [], f = "", q = false;
    for (let i = 0; i < text.length; i++){
      const c = text[i];
      if (q){ if (c === '"'){ if (text[i+1] === '"'){ f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === sep){ row.push(f); f = ""; }
      else if (c === "\n" || c === "\r"){ if (c === "\r" && text[i+1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
      else f += c;
    }
    if (f || row.length){ row.push(f); rows.push(row); }
    return rows;
  }
  function importOldCSV(text){
    text = text.replace(/^\uFEFF/,"");
    const first = text.split(/\r?\n/)[0];
    const rows = parseCSV(text, first.includes(";") ? ";" : ",");
    const head = (rows[0]||[]).map(h=>h.trim().toLowerCase());
    const ix = k => head.findIndex(h=>h.startsWith(k));
    const iF = ix("fecha"), iL = ix("laboratorio"), iK = ix("km"), iT = ix("horas viaje"), iW = ix("horas laboratorio"), iR = head.findIndex(h=>h==="resumen"||h==="nota");
    if (iF<0 || iL<0 || iK<0) throw new Error("cabecera");
    const out = [];
    rows.slice(1).forEach(r => {
      const m = String(r[iF]||"").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (!m) return;
      const date = m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0"); if (!isDate(date)) return;
      const lab = clean(String(r[iL]||"").split(",")[0],60)||"—";
      const km = numInput(r[iK])||0, travel = iT>=0 ? numInput(r[iT])||0 : 0, work = iW>=0 ? numInput(r[iW])||0 : 0, note = iR>=0 ? clean(r[iR],500) : "";
      const id = "imp-"+date+"-"+MiniXLSX.crc32(new TextEncoder().encode([date,lab,km,travel,work,note].join("|"))).toString(36);
      out.push({ id, date, lab, km, travel, work, note, updatedAt:"2000-01-01T00:00:00.000Z" });
      if (!labs().some(l=>l.name.toLowerCase()===lab.toLowerCase())) addLab(lab, km||null);
    });
    return out;
  }
  $("csvFile").onchange = async ev => {
    const files = [...ev.target.files]; ev.target.value = ""; if (!files.length) return;
    let total = { added:0, updated:0 }, bad = 0;
    for (const f of files){
      try { if (f.size > 5e6) throw 0; const r = mergeEntries(importOldCSV(await f.text())); total.added += r.added; }
      catch(e){ bad++; }
    }
    data.started = true; persist(); renderAll(); renderOnboard();
    bkMsg(total.added+" visitas importadas"+(bad?" · "+bad+" archivo(s) no se pudieron leer":"")+". Si importas el mismo archivo dos veces, no se duplica.", bad && !total.added);
  };
  $("wipe").onclick = () => {
    const b = $("wipe"); if (!b.dataset.c){ b.dataset.c = "1"; b.textContent = "Toca otra vez: se borra todo"; setTimeout(()=>{ b.dataset.c=""; b.textContent="Borrar todos mis datos"; },4000); return; }
    try { localStorage.removeItem(KEY); } catch(e){}
    data = { v:1, labs:[], entries:[], lastBackup:null, started:false }; lastSaved = null;
    panelStack = []; document.querySelectorAll(".panel").forEach(p=>p.hidden=true); renderAll(); renderOnboard();
  };

  /* ---------- privacidad ---------- */
  async function renderAbout(){
    $("ver").textContent = VERSION;
    let t = "";
    try { if (navigator.storage && navigator.storage.persisted) t = (await navigator.storage.persisted()) ? "El navegador ha marcado estos datos como persistentes." : "El navegador puede borrar estos datos si le falta espacio: haz copias."; } catch(e){}
    $("storageInfo").textContent = t;
  }

  /* ---------- bienvenida ---------- */
  function renderOnboard(){
    const show = !data.started && !labs().length && !entries().length;
    $("p-onboard").hidden = !show;
  }
  $("obLabs").onclick = () => { data.started = true; persist(); $("p-onboard").hidden = true; openPanel("labs"); };
  $("obXlsx").onclick = () => { data.started = true; persist(); $("p-onboard").hidden = true; openPanel("labs"); $("labXlsx").click(); };
  $("obImport").onclick = () => { data.started = true; persist(); $("p-onboard").hidden = true; openPanel("backup"); };

  function renderAll(){ renderMain(); renderPanels(); }

  // Si la app se queda abierta de un día para otro, "hoy" avanza.
  let lastToday = todayStr();
  document.addEventListener("visibilitychange", () => { if (!document.hidden && todayStr() !== lastToday){ if (curDate === lastToday) curDate = todayStr(); lastToday = todayStr(); renderMain(); } });
  // Otra pestaña cambió los datos
  addEventListener("storage", e => { if (e.key === KEY){ load(); renderAll(); } });

  load(); renderAll(); renderOnboard();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(()=>{});
}
