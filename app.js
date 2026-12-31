{
const URL_SB='https://tfpyzgtgzfsuclpmystx.supabase.co',KEY='sb_publishable_as2ZQEKgbSnClGPZ3Y1tvw_7Sj3lqoB';
/* conexión: si el internet se cae (o el wifi queda "conectado" pero sin salida), la caja pasa sola a modo SIN INTERNET:
   deja de esperar al servidor, vende con el catálogo guardado y sube las ventas cuando vuelve la red */
let sinRed=false,probando=null;
const enLinea=()=>navigator.onLine&&!sinRed;
const fallaRed=e=>/fetch|network|abort|Load failed|timeout|sin internet|ERR_|connection/i.test(String(e?.message||e));
function marcaRed(caida){if(caida===sinRed)return;sinRed=caida;try{pintaNet()}catch{}if(!caida){try{sincronizar();refrescarCatalogo()}catch{}}}
async function probarRed(){if(probando)return probando;probando=(async()=>{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),5000);
  try{const r=await fetch(URL_SB+'/auth/v1/health',{headers:{apikey:KEY},signal:ac.signal,cache:'no-store'});marcaRed(!(r.status<500))}catch{marcaRed(true)}finally{clearTimeout(t);probando=null}return !sinRed})();return probando}
setInterval(()=>{if(sinRed||!navigator.onLine)probarRed()},10000);
window.addEventListener('online',()=>probarRed());window.addEventListener('offline',()=>marcaRed(true));
const fetchSeguro=async(url,opt={})=>{if(sinRed||!navigator.onLine)throw new TypeError('Failed to fetch (sin internet)');
  const lectura=!opt.method||opt.method==='GET'||opt.method==='HEAD';for(let n=0;;n++){const ac=new AbortController(),t=setTimeout(()=>ac.abort(),lectura?12000:15000);
  try{const r=await fetch(url,{...opt,signal:ac.signal});clearTimeout(t);return r}catch(e){clearTimeout(t);if(!lectura||n>=1){marcaRed(true);throw new TypeError('Failed to fetch ('+(e?.name||'red')+')')}await new Promise(x=>setTimeout(x,800))}}};
/* guardado grande (catálogo de miles de artículos) en IndexedDB: no tiene el límite de 5 MB del localStorage */
const idb={db:null,abrir(){return this.db||(this.db=new Promise((ok,ko)=>{const r=indexedDB.open('avellix',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)}))},
  async get(k){try{const d=await this.abrir();return await new Promise((ok,ko)=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>ok(q.result??null);q.onerror=()=>ko(q.error)})}catch{return null}},
  async set(k,v){try{const d=await this.abrir();await new Promise((ok,ko)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=ok;t.onerror=()=>ko(t.error)});return true}catch{return false}},
  async del(k){try{const d=await this.abrir();d.transaction('kv','readwrite').objectStore('kv').delete(k)}catch{}}};
try{document.documentElement.classList.add('tema-'+(localStorage.getItem('avx_tema')||'negro'))}catch{}
function tema(t){const h=document.documentElement;h.classList.remove('tema-negro','tema-rojo','tema-azul');h.classList.add('tema-'+t);try{localStorage.setItem('avx_tema',t)}catch{}}
const sb=supabase.createClient(URL_SB,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true},global:{fetch:fetchSeguro}});
const $=s=>document.querySelector(s),main=$('#main');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'$'+Math.round(+n||0).toLocaleString('es-CO');
const fecha=d=>new Date(d).toLocaleString('es-CO',{dateStyle:'short',timeStyle:'short'});
const toast=m=>{const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(t._h);t._h=setTimeout(()=>t.style.display='none',3800)};
const modal=h=>{$('#mBody').onkeydown=null;const m=h.match(/^<h2>(.*?)<\/h2>/s);$('#mT').innerHTML=m?m[1]:'VYNTARA POS';$('#mBody').innerHTML=m?h.slice(m[0].length):h;$('#modal').style.display='grid'};const cerrar=()=>{$('#modal').style.display='none'};
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')cerrar()});$('#mX').onclick=()=>cerrar();
const err=e=>{const m=String(e?.message||e);toast(/Failed to fetch|NetworkError|Load failed|aborted|AbortError/i.test(m)?'No hubo conexión con el servidor. Revise el internet e intente de nuevo.':'Error: '+m);console.error(e)};
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');const hoy=()=>iso(new Date());
const store={get:(k,d=null)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch{return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
const csv=(nombre,filas)=>{const t=filas.map(f=>f.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(';')).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+t],{type:'text/csv'}));a.download=nombre+'.csv';a.click()};
let yo=null,bodegas=[],cats=[],cfg={},bodega=null,vista='caja',turno=null;
const bnom=id=>bodegas.find(b=>b.id===id)?.nombre||'';
const puede=(...r)=>r.includes(yo.rol);
/* ---------- permisos por usuario: el administrador decide qué puede hacer cada persona ---------- */
const PERM={caja:'Vender en la caja (P.O.S.)',descuentos:'Dar descuentos en la caja',precio:'Cambiar el precio en la caja (F4)',anular:'Anular ventas',web:'Entrar a la web administrativa',pedidos:'Pedidos, cotizaciones y apartados',compras:'Compras, liquidación y cuentas por pagar',inventario:'Inventario, existencias, promociones, etiquetas y traslados',informes:'Informes',cartera:'Cartera de clientes',terceros:'Clientes, proveedores y vendedores',config:'Configuración (bodegas, cajas, medios de pago, empresa)'};
const PDEF={admin:[...Object.keys(PERM),'usuarios'],compras:['caja','web','pedidos','compras','inventario','informes','terceros'],cajero:['caja']};
const misPermisos=u=>Array.isArray(u?.permisos)?u.permisos:(PDEF[u?.rol]||[]);
const tiene=k=>!!yo&&(yo.dueno||yo.rol==='admin'||misPermisos(yo).includes(k));
const VPERM={bandeja:'web',pedidos:'pedidos',informes:'informes',traslados:'inventario',compras:'compras',cxp:'compras',cartera:'cartera',productos:'inventario',existencias:'inventario',promociones:'inventario',etiquetas:'inventario',terceros:'terceros',proveedores:'terceros',vendedores:'terceros',bodegas:'config',categorias:'config',medios:'config',cajas:'config',tarifas:'config',retenciones:'config',parametros:'config',config:'config',usuarios:'usuarios'};
const permiteV=v=>v==='empresas'?!!yo?.dueno:MODO==='pos'?tiene('caja'):tiene(VPERM[v]||'web');
function bloqueo(texto,boton,href){$('#login').hidden=true;$('#app').hidden=false;const n=$('#nav');if(n)n.hidden=true;main.innerHTML=`<div class="card" style="max-width:560px;margin:40px auto;text-align:center"><h2>Sin permiso</h2><p>${texto}</p><div class="row" style="justify-content:center;gap:10px"><a class="btn p" href="${href}">${boton}</a><button class="btn" id="bqS">Salir</button></div></div>`;$('#bqS').onclick=()=>$('#salir').click()}

/* ---------- catálogo local (para vender rápido y sin internet) ---------- */
const SELP='id,nombre,iva,costo,utilidad,precios,categoria_id,unidad,stock_min,activo,pesado_plu,ibua,inc,aproxima,tipo_costo,ubicacion,vence,auditable,embalaje_unidad,embalaje_cant,peso_kg,codigo_visual,stock_max,actualizado,codigos(codigo)';
let cat={porCod:new Map(),porPlu:new Map(),prods:new Map(),promos:new Map()};
function indexar(lista,promos){cat={porCod:new Map(),porPlu:new Map(),prods:new Map(),promos:new Map()};
  lista.forEach(p=>{cat.prods.set(p.id,p);(p.codigos||[]).forEach(c=>cat.porCod.set(c.codigo,p));if(p.pesado_plu)cat.porPlu.set(String(+p.pesado_plu),p)});
  const h=hoy();(promos||[]).forEach(x=>{if(x.activa&&x.desde<=h&&(!x.hasta||x.hasta>=h))cat.promos.set(x.producto_id,x)})}
async function cargarCatalogo(){
  const loc=(await idb.get('avx_cat'))||store.get('avx_cat');if(loc)indexar(loc.p,loc.pr);
  try{let all=[],i=0;for(;;){const {data,error}=await sb.from('productos').select(SELP).eq('activo',true).range(i,i+999);if(error)throw error;all=all.concat(data);if(data.length<1000)break;i+=1000}
    const {data:pr}=await sb.from('promociones').select('*').eq('activa',true);indexar(all,pr);if(await idb.set('avx_cat',{p:all,pr}))localStorage.removeItem('avx_cat');else store.set('avx_cat',{p:all,pr});
    ultCat=all.reduce((m,p)=>p.actualizado&&p.actualizado>m?p.actualizado:m,'');store.set('avx_cat_ts',ultCat)}catch(e){console.warn('catálogo sin conexión',e)}}
/* ---------- siempre rápida: cada 2 minutos trae solo los artículos que cambiaron, sin recargar los 6.000 ---------- */
let ultCat=store.get('avx_cat_ts')||'';
async function refrescarCatalogo(){if(!enLinea()||!yo||!ultCat)return;
  try{const {data,error}=await sb.from('productos').select(SELP).gt('actualizado',ultCat).order('actualizado').limit(3000);if(error)throw error;if(!data.length)return;
    data.forEach(p=>{const v=cat.prods.get(p.id);if(v)(v.codigos||[]).forEach(c=>{if(cat.porCod.get(c.codigo)===v)cat.porCod.delete(c.codigo)});
      if(!p.activo){cat.prods.delete(p.id);return}cat.prods.set(p.id,p);(p.codigos||[]).forEach(c=>cat.porCod.set(c.codigo,p));if(p.pesado_plu)cat.porPlu.set(String(+p.pesado_plu),p)});
    ultCat=data[data.length-1].actualizado;store.set('avx_cat_ts',ultCat);
    clearTimeout(refrescarCatalogo.t);refrescarCatalogo.t=setTimeout(()=>{try{const pr=[...cat.promos.values()];idb.set('avx_cat',{p:[...cat.prods.values()],pr})}catch{}},5000)}catch{}}
/* ---------- sesión siempre activa: renueva el permiso antes de que venza y al volver a la pantalla ---------- */
async function mantenerSesion(){if(!enLinea())return;try{const {data:{session}}=await sb.auth.getSession();if(!session)return;if(session.expires_at*1000-Date.now()<15*60*1000)await sb.auth.refreshSession()}catch{}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')return;try{sb.auth.startAutoRefresh()}catch{}mantenerSesion().then(()=>{refrescarCatalogo();sincronizar()})});

setInterval(mantenerSesion,5*60*1000);setInterval(refrescarCatalogo,2*60*1000);
sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'&&yo&&!salirPedido){yo=null;mostrarLogin();$('#lMsg').textContent='La sesión se cerró. Entre de nuevo con su clave.'}});
let salirPedido=false;
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
function precioDe(p,lista=1){let base=+p.precios[lista-1]||+p.precios[0];const pr=cat.promos.get(p.id);if(pr)base=pr.tipo==='precio'?+pr.valor:Math.round(base*(1-pr.valor/100)/50)*50;return base}
async function porCodigo(c){c=c.trim();if(cat.porCod.has(c))return cat.porCod.get(c);if(!enLinea())return null;
  try{const {data}=await sb.from('codigos').select('productos('+SELP+')').eq('codigo',c).maybeSingle();if(data?.productos){cat.porCod.set(c,data.productos);cat.prods.set(data.productos.id,data.productos)}return data?.productos||null}catch{return null}}
async function porNombre(q){const w=q.trim().toLowerCase().split(/\s+/);
  try{if(!enLinea())throw 0;let r=sb.from('productos').select(SELP).limit(50).order('nombre');w.forEach(x=>r=r.ilike('nombre','%'+x+'%'));const {data,error}=await r;if(error)throw error;return data}
  catch{return [...cat.prods.values()].filter(p=>w.every(x=>p.nombre.toLowerCase().includes(x))).slice(0,50)}}
function bascula(c){const pre=cfg.bascula_prefijo||'2';if(c.length!==13||!c.startsWith(pre))return null;const plu=String(+c.slice(pre.length,7)),v=+c.slice(7,12),p=cat.porPlu.get(plu);if(!p)return null;
  return cfg.bascula_modo==='precio'?{p,cant:Math.round(v/precioDe(p)*1000)/1000}:{p,cant:v/1000}}

/* ---------- ventas pendientes por falta de internet ---------- */
const cola=()=>store.get('avx_cola',[]);
let subiendo=false;
async function sincronizar(){const q=cola();if(!q.length||!enLinea()||subiendo)return pintaNet();subiendo=true;let subidas=0;
  try{for(const v of q){const {error}=await sb.rpc('registrar_venta',{p:v});const ahora=cola();
      if(!error){subidas++;store.set('avx_cola',ahora.filter(x=>x.client_uuid!==v.client_uuid));continue}
      if(fallaRed(error))break;store.set('avx_cola',ahora.map(x=>x.client_uuid===v.client_uuid?{...x,_error:error.message}:x))}}
  finally{subiendo=false}pintaNet();if(subidas)toast(`${subidas} venta(s) hechas sin internet ya subidas`)}
function pintaNet(){const n=$('#net'),q=cola().length;if(!n)return;const on=enLinea();n.textContent=on?(q?`En línea · ${q} por subir`:'En línea'):`Sin internet · ${q} por subir`;n.style.background=on?(q?'#3a2c12':'#163222'):'#3a1d19';n.style.color=on?(q?'#f0c36a':'#7fd6a2'):'#ff9b8f'}
setInterval(sincronizar,30000);

/* ---------- sesión ---------- */
let empresa=null,registrando=false,recuperando=/type=recovery/.test(location.hash);
if(/registro/.test(location.search))setTimeout(()=>$('#lReg')?.click(),0);
document.querySelectorAll('.ojo').forEach(b=>b.onclick=()=>{const i=b.previousElementSibling;i.type=i.type==='password'?'text':'password';i.focus()});
$('#lReg').onclick=()=>{registrando=!registrando;$('#lNomW').hidden=!registrando;$('#lEmpW').hidden=!registrando;$('#lBtn').textContent=registrando?'Crear usuario':'Acceder';$('#lReg').textContent=registrando?'Ya tengo usuario':'Crear usuario nuevo'};
$('#fLogin').onsubmit=async e=>{e.preventDefault();const email=$('#lEmail').value,password=$('#lPass').value;$('#lMsg').textContent='…';
  const r=registrando?(()=>{if(!$('#lEmp').value.trim()){return Promise.resolve({error:{message:'Escriba el código de su supermercado (se lo da el administrador).'}})}return sb.auth.signUp({email,password,options:{data:{nombre:$('#lNom').value,empresa:$('#lEmp').value.trim().toUpperCase()}}})})():await sb.auth.signInWithPassword({email,password});
  if(r.error)return $('#lMsg').textContent=r.error.message;
  if(registrando&&!r.data.session)return $('#lMsg').textContent='Si el correo ya tenía usuario, use "Ya tengo usuario" y entre con su clave. Si es nuevo, un administrador debe aprobarlo antes de entrar.';
  iniciar()};
$('#salir').onclick=async()=>{if(cola().length)return toast('Hay ventas sin subir. Espere a tener internet antes de salir.');salirPedido=true;localStorage.removeItem('avx_ses');localStorage.removeItem('avx_turno');await sb.auth.signOut();yo=null;mostrarLogin();salirPedido=false};
function mostrarLogin(){$('#app').hidden=true;$('#login').hidden=false}
async function iniciar(){
  const off=store.get('avx_ses');let session=null,se=null;try{const r=await sb.auth.getSession();session=r.data?.session;se=r.error}catch(e){se=e}
  if(!session&&!(off&&(se||!enLinea())))return mostrarLogin();
  if(session&&recuperando&&!(await nuevaClave()))return;
  try{if(!session)throw new Error('sin internet');const {data:p,error}=await sb.from('perfiles').select('*').eq('id',session.user.id).single();if(error){if(off&&fallaRed(error))throw error;mostrarLogin();$('#lMsg').textContent=fallaRed(error)?'No hay internet. Conéctese una vez para entrar.':'Error: '+error.message;return}
    if(!p.empresa_id&&!p.dueno){mostrarLogin();$('#lMsg').textContent='Su usuario no tiene supermercado. Pida al administrador el código y regístrese de nuevo, o comuníquese con VYNTARA.';return}
    if(p.rol==='pendiente'){mostrarLogin();$('#lMsg').textContent='Su usuario está pendiente de aprobación por el administrador de su supermercado.';return}
    const {data:em}=await sb.from('empresas').select('*').eq('id',p.empresa_id).maybeSingle();
    if(!p.dueno&&(!em||!em.activa)){mostrarLogin();$('#lMsg').textContent='El servicio de su supermercado está suspendido. Comuníquese con VYNTARA.';return}
    empresa=em||{id:p.empresa_id,nombre:''};
    if(store.get('avx_emp')!==p.empresa_id){idb.del('avx_cat');['avx_cat','avx_cat_ts','avx_carrito','avx_bod','avx_caja','avx_extra','avx_ses','avx_turno','avx_ultf','avx_vend'].forEach(k=>localStorage.removeItem(k));if(cola().length)console.warn('ventas pendientes de otra empresa');store.set('avx_emp',p.empresa_id)}
    yo={...p,email:session.user.email};
    const [b,c,f]=await Promise.all([sb.from('bodegas').select('*').order('id'),sb.from('categorias').select('*').order('nombre'),sb.from('config').select('*')]);
    bodegas=b.data;cats=c.data;cfg=Object.fromEntries(f.data.map(x=>[x.clave,x.valor]));store.set('avx_ses',{yo,bodegas,cats,cfg,empresa});
  }catch(e){if(!off)return mostrarLogin();({yo,bodegas,cats,cfg}=off);empresa=off.empresa||null;marcaRed(true);toast('Trabajando sin internet: puede seguir vendiendo')}
  bodega=+(store.get('avx_bod')||yo.bodega_id||bodegas[0]?.id);if(bodegas.length&&!bodegas.some(b=>b.id===bodega))bodega=bodegas[0].id;
  $('#selBod').innerHTML=bodegas.filter(b=>b.activa).map(b=>`<option value="${b.id}" ${b.id===bodega?'selected':''}>${esc(b.nombre)}</option>`).join('');
  document.querySelectorAll('#who').forEach(w=>w.innerHTML=`<b>${esc(yo.nombre.toUpperCase())}</b><small>${esc({admin:'Administrador',compras:'Compras',cajero:'Cajero'}[yo.rol]||yo.rol)}</small>`);
  document.querySelectorAll('.own').forEach(b=>b.hidden=!yo.dueno);const en=$('#empN');if(en)en.textContent=(empresa?.nombre||cfg.empresa||'')+(yo.dueno?' · soporte':'');
  if(MODO==='admin'&&!tiene('web'))return bloqueo('Su usuario es de caja. El administrador no le ha dado permiso para entrar a la administración.','Ir a la caja','pos.html');
  if(MODO==='pos'&&!tiene('caja'))return bloqueo('Su usuario no tiene permiso para vender en la caja.','Ir a la administración','admin.html');
  if($('#nav'))$('#nav').hidden=false;pintaMenu();
  estado();$('#login').hidden=true;$('#app').hidden=false;pintaNet();await cargarExtras();await cargarCatalogo();sincronizar();ir((location.hash||'#'+INICIO).slice(1));
}
const MODO=document.body.dataset.modo||'pos',INICIO=MODO==='pos'?'caja':'bandeja';
const VISTAS={pos:['caja','turno','devoluciones','tesoreria','cartera','informes','precios'],admin:['bandeja','productos','existencias','promociones','compras','terceros','traslados','informes','usuarios','config','cartera','pedidos','parametros','etiquetas','cxp','proveedores','vendedores','bodegas','categorias','medios','cajas','tarifas','retenciones','empresas']};
function estado(){const s=$('#stS'),b=$('#stB');if(s)s.textContent='USUARIO: '+yo.nombre.toUpperCase();if(b)b.textContent='Bodega: '+bnom(bodega)}
$('#selBod').onchange=e=>{bodega=+e.target.value;store.set('avx_bod',bodega);turno=null;estado();ir(vista)};
document.querySelectorAll('#nav [data-v]').forEach(b=>b.onclick=()=>{document.querySelectorAll('#nav .m').forEach(m=>m.classList.remove('open'));ir(b.dataset.v)});
document.querySelectorAll('#nav .m>button').forEach(b=>b.onclick=e=>{e.stopPropagation();const m=b.parentNode,o=m.classList.contains('open');document.querySelectorAll('#nav .m').forEach(x=>x.classList.remove('open'));if(!o)m.classList.add('open')});
document.querySelectorAll('#nav .m').forEach(m=>m.onmouseenter=()=>{if(document.querySelector('#nav .m.open')){document.querySelectorAll('#nav .m').forEach(x=>x.classList.remove('open'));m.classList.add('open')}});
document.addEventListener('click',()=>document.querySelectorAll('#nav .m').forEach(m=>m.classList.remove('open')));
setInterval(()=>{const f=$('#stF');if(f)f.textContent=new Date().toLocaleString('es-CO',{dateStyle:'medium',timeStyle:'short'})},1000);
window.addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(v&&v!==vista&&V[v])ir(v)});
function pintaMenu(){if(MODO==='admin'){document.querySelectorAll('#nav [data-v]').forEach(b=>b.hidden=!permiteV(b.dataset.v));document.querySelectorAll('#nav .grp').forEach(g=>{if(!g.classList.contains('own'))g.hidden=![...g.querySelectorAll('[data-v]')].some(b=>!b.hidden)})}
  else{const nv=$('#nav');if(nv&&store.get('avx_menu'))nv.classList.add('ver');document.querySelectorAll('[data-tema]').forEach(b=>b.onclick=()=>{tema(b.dataset.tema);toast('Color de ventanas: '+b.textContent.trim())});const bm=$('#bMenu');if(bm)bm.onclick=()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'m',ctrlKey:true,bubbles:true}));
    const PH={'#productos':'inventario','#existencias':'inventario','#etiquetas':'inventario','#pedidos':'pedidos','#compras':'compras','#cxp':'compras','#traslados':'inventario'};
    document.querySelectorAll('#nav a[href^="admin.html"]').forEach(a=>{const h=a.getAttribute('href').replace('admin.html','');a.hidden=!tiene('web')||(h&&!tiene(PH[h]||VPERM[h.slice(1)]||'web'))});
    document.querySelectorAll('#nav .m').forEach(m=>{const it=[...m.querySelectorAll('.dd>*')];if(it.length&&it.every(x=>x.hidden))m.hidden=true;else m.hidden=false})}}
function ir(v){if(!V[v]||!VISTAS[MODO].includes(v)||!permiteV(v))v=permiteV(INICIO)?INICIO:(VISTAS[MODO].find(x=>V[x]&&permiteV(x))||INICIO);vista=v;location.hash=v;document.querySelectorAll('#nav [data-v]').forEach(b=>b.classList.toggle('on',b.dataset.v===v));const t=$('#pgT');if(t)t.textContent=document.querySelector(`#nav [data-v="${v}"]`)?.dataset.t||'';main.innerHTML='<p class="muted">Cargando…</p>';V[v]().catch(err)}
async function miTurno(){if(turno)return turno;try{if(!enLinea())throw 0;const {data,error}=await sb.from('turnos').select('*').eq('cajero',yo.id).eq('estado','abierto').maybeSingle();if(error)throw error;turno=data;store.set('avx_turno',data)}catch{const tt=store.get('avx_turno');turno=tt&&tt.cajero===yo.id?tt:null}return turno}

function buscador(cb,titulo='Buscar artículo por nombre (F3)'){
  modal(`<h2>${titulo}</h2><input id="bq" placeholder="Escriba parte del nombre y Enter"><div class="scroll" style="margin-top:10px"><table><thead><tr><th>Código</th><th>Artículo</th><th class="r">Costo + IVA</th><th class="r">Precio 1</th></tr></thead><tbody id="bres"></tbody></table></div>`);
  const q=$('#bq');q.focus();let res=[],sel=0;
  const pinta=()=>$('#bres').innerHTML=res.map((p,i)=>`<tr data-i="${i}" style="cursor:pointer;${i===sel?'background:var(--acc2)':''}"><td>${esc(p.codigos?.[0]?.codigo||'')}</td><td>${esc(p.nombre)}</td><td class="num">${money(p.costo*(1+p.iva/100))}</td><td class="num">${money(precioDe(p))}</td></tr>`).join('')||'<tr><td colspan="4" class="muted">Sin resultados</td></tr>';
  q.onkeydown=async e=>{if(e.key==='Enter'){if(res.length&&q.dataset.done===q.value){cerrar();cb(res[sel])}else{res=await porNombre(q.value);sel=0;q.dataset.done=q.value;pinta()}}
    if(e.key==='ArrowDown'){sel=Math.min(sel+1,res.length-1);pinta();e.preventDefault()}if(e.key==='ArrowUp'){sel=Math.max(sel-1,0);pinta();e.preventDefault()}if(e.key==='Escape')cerrar()};
  $('#bres').onclick=e=>{const tr=e.target.closest('tr[data-i]');if(tr){cerrar();cb(res[+tr.dataset.i])}};
}
async function elegirCliente(cb){const {data}=await sb.from('terceros').select('id,nit,nombre,email').in('tipo',['cliente','ambos']).order('nombre').limit(1000);
  modal(`<h2>Cliente</h2><input id="kq" placeholder="NIT o nombre"><div style="max-height:50vh;overflow:auto;margin-top:8px"><table id="kl"></table></div><button class="btn gap" id="kn">Crear cliente nuevo</button>`);
  const pinta=()=>{const q=$('#kq').value.toLowerCase();$('#kl').innerHTML=data.filter(t=>(t.nit+t.nombre).toLowerCase().includes(q)).slice(0,60).map(t=>`<tr data-id="${t.id}" style="cursor:pointer"><td>${esc(t.nit)}</td><td>${esc(t.nombre)}</td></tr>`).join('')};
  $('#kq').oninput=pinta;pinta();$('#kq').focus();$('#kl').onclick=e=>{const tr=e.target.closest('tr');if(tr){cerrar();cb(data.find(t=>t.id==tr.dataset.id))}};
  $('#kn').onclick=()=>{modal(`<h2>Cliente nuevo</h2><div class="row"><label>NIT / CC<input id="nN"></label><label style="flex:2">Nombre<input id="nO"></label><label>Teléfono<input id="nT"></label></div><button class="btn p gap" id="nG">Guardar</button>`);
    $('#nG').onclick=async()=>{const {data:t,error}=await sb.from('terceros').insert({nit:$('#nN').value.replace(/\W/g,''),nombre:$('#nO').value.trim().toUpperCase(),telefono:$('#nT').value,tipo:'cliente'}).select().single();if(error)return err(error);cerrar();cb(t)}}}

const V={};

/* ================= CAJA ================= */
let carrito=[],lista=1,cliente=null;
V.caja=async()=>{
  const t=await miTurno();
  if(t&&t.bodega_id!==bodega){bodega=t.bodega_id;store.set('avx_bod',bodega);$('#selBod').value=bodega;estado()}
  main.innerHTML=`<div class="empresa">${esc(cfg.empresa||'VYNTARA POS')}</div><div class="fact"><div class="izq">
  <div class="cab"><div class="t">VENTA <select id="lst">${[1,2,3,4,5,6].map(i=>`<option ${i===lista?'selected':''} value="${i}">(lista ${i})</option>`).join('')}</select></div><label>Código de barras<input id="cod" autocomplete="off"></label></div>
  <div class="grid"><table><thead><tr><th style="width:84px">CANT</th><th>ARTÍCULO</th><th class="r">VR UNITARIO</th><th class="r">TOTAL</th><th class="r">Stock</th><th style="width:36px"></th></tr></thead><tbody id="cart"></tbody></table></div>
</div><div class="der"><div class="keys"><button class="kb" data-key="F3"><b>F3</b>Buscar producto</button><button class="kb" data-key="F12"><b>F12</b>Cobrar</button><i class="ksep"></i><button class="kb" data-key="c:z"><b>Ctrl+Z</b>Quitar el último</button><button class="kb" data-key="c:k"><b>Ctrl+K</b>Créditos de clientes</button><button class="kb" data-key="c:u"><b>Ctrl+U</b>Ver último recibo</button><button class="kb" data-key="c:d"><b>Ctrl+D</b>Devolver producto</button><button class="kb" data-key="c:p"><b>Ctrl+P</b>Traer pedido</button><button class="kb" data-key="c:x"><b>Ctrl+X</b>Corte de caja</button><button class="kb" data-key="c:t"><b>Ctrl+T</b>Historial de ventas</button><button class="kb" data-key="c:c"><b>Ctrl+C</b>Ver precio</button><button class="kb" data-key="c:l"><b>Ctrl+L</b>Elegir cliente</button><button class="kb" data-key="c:m"><b>Ctrl+M</b>Mostrar menú</button><i class="ksep"></i><button class="kb" data-key="F4"><b>F4</b>Otro precio</button><button class="kb" data-key="F6"><b>F6</b>Tomar pedido</button><button class="kb" data-key="Escape"><b>Esc</b>Cerrar</button></div>
  <button class="btn p" id="cobrar">Facturar (F12)</button></div><div class="abajo"><div class="vis"><div class="vc"><small>CANT</small><span class="q" id="vq">0</span><em id="vi">Items: 0</em></div><div class="vnw"><div class="n" id="vn">&nbsp;</div></div><div class="vsb"><small>SUBTOTAL</small><span id="vs">$0</span></div><div class="vtt"><small>TOTAL</small><span id="vt">0</span></div></div><div class="tots"><span>SUBTOTAL</span><b id="sSub">0</b><span>IVA</span><b id="sIva">0</b><span>DESCUENTO</span><b>0</b><span>TOTAL</span><b id="tot">0</b></div></div><div class="sesbar"><span></span><span></span><span></span><b id="sesT">TURNO: ${t?.id??'—'}</b><b>Bodega: ${esc(bnom(bodega)||'—')}</b><button id="bcli" title="Cambiar cliente (F2 / Ctrl+L)">Cliente: <b id="cli">${esc(cliente?.nombre||'CONSUMIDOR FINAL')}</b></button></div></div>`;
  const cod=$('#cod');cod.focus();$('#lst').onchange=e=>{lista=+e.target.value;carrito.forEach(i=>{if(!i.manual)i.precio=precioDe(i.p,lista)});pintaCart();cod.focus()};
  cod.onkeydown=async e=>{if(e.key!=='Enter')return;let v=cod.value.trim();if(!v)return;cod.value='';let q=1;const m=v.match(/^(\d+(?:[.,]\d+)?)\*(.+)$/);if(m){q=+m[1].replace(',','.');v=m[2]}
    const b=bascula(v);if(b)return agregar(b.p,b.cant);const p=await porCodigo(v);if(!p){toast('Código '+v+' no existe');return}agregar(p,q)};
  $('#cobrar').onclick=cobrar;$('#bcli').onclick=()=>elegirCliente(c=>{cliente=c;$('#cli').textContent=c.nombre;$('#cod').focus()});pintaCart();
  if(!t&&enLinea()&&!modoPedido)abrirTurno();
};
const stock={};
async function verStock(p){if(p.id in stock||!enLinea())return;stock[p.id]='…';try{const {data}=await sb.from('existencias').select('cantidad').eq('producto_id',p.id).eq('bodega_id',bodega).maybeSingle();stock[p.id]=data?+data.cantidad:0}catch{stock[p.id]=''}
  const t=$('#cart');if(t)carrito.forEach((it,k)=>{if(it.p.id===p.id){const c=t.querySelector(`tr[data-k="${k}"] .st`);if(c)c.textContent=stock[p.id]}})}
let cambio=-1;
function agregar(p,q=1){const pr=precioDe(p,lista);if(!pr){toast(p.nombre+' no tiene precio');return}let k=carrito.findIndex(i=>i.p.id===p.id&&!i.manual);
  if(k>-1)carrito[k].cant=Math.round((carrito[k].cant+q)*1000)/1000;else{carrito.push({p,cant:q,precio:pr});k=carrito.length-1}
  if(k!==carrito.length-1){const [x]=carrito.splice(k,1);carrito.push(x);cambio=-2}else cambio=k;pintaCart()}
/* la factura se pinta por partes: con 300 o 500 artículos sigue igual de rápida */
const filaCart=(i,k,ult)=>`<tr data-k="${k}" class="${ult?'sel':''}"><td><input type="number" step="any" value="${i.cant}" data-k="${k}" style="width:76px;min-height:30px"></td><td>${esc(i.p.nombre)} ${cat.promos.has(i.p.id)?'<span class="tag ok">PROMO</span>':''}</td><td class="num">${money(i.precio)}</td><td class="num"><b>${money(i.cant*i.precio)}</b></td><td class="num muted st">${stock[i.p.id]??''}</td><td><button class="btn s" data-del="${k}" aria-label="Quitar">✕</button></td></tr>`;
let guardaCart=null;
function pintaCart(){const t=$('#cart');if(!t)return;const n=carrito.length,filas=t.querySelectorAll('tr[data-k]');
  if(!n)t.innerHTML='<tr><td colspan="6" class="muted" style="padding:50px 8px;text-align:center">Escanee o escriba un código para empezar.</td></tr>';
  else if(cambio>=0&&cambio===n-1&&filas.length===n-1){t.querySelector('tr:not([data-k])')?.remove();t.querySelector('tr.sel')?.classList.remove('sel');t.insertAdjacentHTML('beforeend',filaCart(carrito[n-1],n-1,true))}
  else if(cambio>=0&&cambio===n-1&&filas.length===n){t.querySelector('tr.sel')?.classList.remove('sel');filas[n-1].outerHTML=filaCart(carrito[n-1],n-1,true)}
  else t.innerHTML=carrito.map((i,k)=>filaCart(i,k,k===n-1)).join('');
  cambio=-1;
  if(!t._del){t._del=1;
    t.addEventListener('change',e=>{const x=e.target.closest('input[data-k]');if(!x)return;const k=+x.dataset.k,v=+x.value;if(v>0){carrito[k].cant=v;cambio=-2}else carrito.splice(k,1);pintaCart()});
    t.addEventListener('click',e=>{const b=e.target.closest('[data-del]');if(!b)return;carrito.splice(+b.dataset.del,1);pintaCart();$('#cod')?.focus()})}
  let tot=0,iva=0;for(const i of carrito){const v=i.cant*i.precio;tot+=v;iva+=v*(1-1/(1+i.p.iva/100))}const u=carrito[n-1];
  $('#tot').textContent=money(tot);$('#sSub').textContent=money(tot-iva);$('#sIva').textContent=money(iva);
  $('#vq').textContent=u?u.cant:0;$('#vn').innerHTML=u?`${esc(u.p.nombre)}<span>${money(u.precio)} c/u</span>`:'&nbsp;';$('#vi').textContent='Items: '+n;$('#vs').textContent=money(tot-iva);$('#vt').textContent=money(tot).replace('$','');
  if(u)verStock(u.p);const g=t.closest('.grid');if(g)g.scrollTop=g.scrollHeight;
  clearTimeout(guardaCart);guardaCart=setTimeout(()=>store.set('avx_carrito',{b:bodega,items:carrito.map(i=>({id:i.p.id,cant:i.cant,precio:i.precio,manual:!!i.manual})),cli:cliente,ped:pedidoActual?{id:pedidoActual.id,consecutivo:pedidoActual.consecutivo,vendedor_id:pedidoActual.vendedor_id}:null}),400);
}
/* si se cierra el navegador o se va la luz, la factura en curso se recupera */
function recuperaCart(){if(carrito.length)return;const s=store.get('avx_carrito');if(!s||s.b!==bodega||!s.items?.length)return;
  carrito=s.items.map(x=>({p:cat.prods.get(x.id),cant:x.cant,precio:x.precio,manual:x.manual})).filter(x=>x.p);cliente=s.cli||null;pedidoActual=s.ped||null;if(carrito.length)toast('Se recuperó la factura que estaba en curso ('+carrito.length+' artículos)')}
async function verVenta(v){modal(`<h2>Venta #${v.consecutivo} · ${money(v.total)} ${v.estado==='anulada'?'<span class="tag">Anulada</span>':''}</h2><p class="muted">${fecha(v.fecha)} · ${esc(v.forma_pago)}</p><table>${v.venta_items.map(i=>`<tr><td>${+i.cantidad}</td><td>${esc(i.nombre)}</td><td class="num">${money(i.cantidad*i.precio)}</td></tr>`).join('')}</table><div class="row gap"><button class="btn" id="rp">Reimprimir</button>${tiene('anular')&&v.estado==='activa'?'<button class="btn" id="an">Anular venta</button>':''}</div>`);
  $('#rp').onclick=()=>imprimir({titulo:'Copia venta #'+v.consecutivo,items:v.venta_items,total:v.total,descuento:v.descuento,recibido:v.recibido??v.total,fp:v.forma_pago});
  $('#an')&&($('#an').onclick=async()=>{const {error}=await sb.rpc('anular_venta',{p_id:v.id});if(error)return err(error);cerrar();toast('Venta anulada y existencias devueltas')})}
document.addEventListener('keydown',e=>{if(e.key==='F1'){e.preventDefault();ir('caja')}});
document.addEventListener('keydown',async e=>{if(vista!=='caja'||!$('#cod'))return;const k=e.key.toLowerCase();
  if(e.key==='Escape')return cerrar();
  if(e.key==='F2'){e.preventDefault();$('#bcli').click()}
  if(e.key==='F3'){e.preventDefault();buscador(p=>{agregar(p);$('#cod').focus()})}
  if(e.key==='F12'){e.preventDefault();cobrar()}
  if(e.ctrlKey&&k==='z'&&document.activeElement?.id==='cod'){e.preventDefault();carrito.pop();pintaCart()}
  if(e.key==='F4'){e.preventDefault();if(!tiene('precio'))return toast('Su usuario no tiene permiso para cambiar precios');const i=carrito.at(-1);if(!i)return;modal(`<h2>Precio de ${esc(i.p.nombre)}</h2><input id="np" type="number" value="${i.precio}"><button class="btn p gap" id="ok">Aplicar</button>`);$('#np').select();$('#ok').onclick=()=>{i.precio=+$('#np').value;i.manual=true;cerrar();pintaCart()}}
  if(e.ctrlKey&&k==='c'&&document.activeElement?.id==='cod'&&!getSelection().toString()){e.preventDefault();buscador(p=>modal(`<h2>${esc(p.nombre)}</h2>${[0,1,2,3,4,5].filter(i=>+p.precios[i]).map(i=>`<p>Precio ${i+1}: <b>${money(p.precios[i])}</b></p>`).join('')}${cat.promos.has(p.id)?`<p class="tag ok">Promoción: ${money(precioDe(p))}</p>`:''}`),'Consultar precio')}
  if(e.ctrlKey&&k==='d'){e.preventDefault();return ir('devoluciones')}if(e.ctrlKey&&k==='k'){e.preventDefault();return ir('cartera')}
  if(e.ctrlKey&&(k==='u'||k==='t')){e.preventDefault();const {data}=await sb.from('ventas').select('*,venta_items(*)').eq('bodega_id',bodega).order('id',{ascending:false}).limit(k==='u'?1:20);if(!data?.length)return toast('No hay ventas');
    if(k==='u')return verVenta(data[0]);modal(`<h2>Últimas ventas</h2><table>${data.map((v,i)=>`<tr data-i="${i}" style="cursor:pointer"><td>#${v.consecutivo}</td><td>${fecha(v.fecha)}</td><td>${esc(v.forma_pago)}</td><td class="num">${money(v.total)}</td><td>${v.estado==='anulada'?'<span class="tag">Anulada</span>':''}</td></tr>`).join('')}</table>`);$('#mBody table').onclick=ev=>{const tr=ev.target.closest('tr');if(tr)verVenta(data[tr.dataset.i])}}
});

/* ================= TURNO ================= */
V.turno=async()=>{
  const t=await miTurno();const {data:hist}=await sb.from('turnos').select('*').eq('bodega_id',bodega).eq('estado','cerrado').order('id',{ascending:false}).limit(30);
  const {data:us}=await sb.from('perfiles').select('id,nombre');const un=id=>esc(us?.find(u=>u.id===id)?.nombre||'');
  let h=`<h1>Turno y cierre de caja</h1>`;
  if(t){const [{data:vs},{data:ab},{data:mv},{data:dv}]=await Promise.all([sb.from('ventas').select('total,forma_pago,venta_pagos(medio,valor)').eq('turno_id',t.id).eq('estado','activa'),sb.from('abonos').select('valor,forma_pago').eq('turno_id',t.id),sb.from('caja_movimientos').select('tipo,valor').eq('turno_id',t.id),sb.from('devoluciones').select('total').eq('turno_id',t.id)]);
    const fp={};vs.forEach(v=>(v.venta_pagos?.length?v.venta_pagos:[{medio:v.forma_pago,valor:v.total}]).forEach(x=>fp[x.medio]=(fp[x.medio]||0)+ +x.valor));const efe=fp.Efectivo||0,abo=ab.filter(a=>a.forma_pago==='Efectivo').reduce((s,a)=>s+ +a.valor,0),ing=mv.filter(m=>m.tipo==='ingreso').reduce((s,m)=>s+ +m.valor,0),egr=mv.filter(m=>m.tipo==='egreso').reduce((s,m)=>s+ +m.valor,0),dev=dv.reduce((s,d)=>s+ +d.total,0),esp=+t.base+efe+abo+ing-egr-dev;
    h+=`<div class="card"><h2>Turno #${t.id} · ${esc(bnom(t.bodega_id))} · abierto ${fecha(t.abierto)}</h2><div class="row" style="align-items:stretch">${[['Ventas',vs.length],['Total vendido',money(vs.reduce((s,v)=>s+ +v.total,0))],['Efectivo esperado en caja',money(esp)]].map(([k,v])=>`<div class="card kpi"><span class="muted">${k}</span><b>${v}</b></div>`).join('')}</div>
    <table class="gap"><tr><td>Base</td><td class="num">${money(t.base)}</td></tr>${Object.entries(fp).map(([k,v])=>`<tr><td>Ventas ${esc(k)}</td><td class="num">${money(v)}</td></tr>`).join('')}<tr><td>Abonos de cartera en efectivo</td><td class="num">${money(abo)}</td></tr><tr><td>Ingresos de caja</td><td class="num">${money(ing)}</td></tr><tr><td>Gastos / egresos</td><td class="num">−${money(egr)}</td></tr><tr><td>Devoluciones</td><td class="num">−${money(dev)}</td></tr></table>
    <div class="row gap"><label>Efectivo contado en caja<input id="cont" type="number"></label><button class="btn p" id="cz">Cerrar turno (Z)</button></div></div>`}
  else h+=`<div class="card"><p>No tiene turno abierto. Ábralo desde <b>Vender</b>.</p></div>`;
  h+=`<h2 style="margin-top:22px">Cierres anteriores en ${esc(bnom(bodega))}</h2><div class="card scroll"><table><thead><tr><th>Turno</th><th>Cajero</th><th>Cerrado</th><th class="r">Vendido</th><th class="r">Esperado</th><th class="r">Contado</th><th class="r">Diferencia</th><th></th></tr></thead><tbody>${(hist||[]).map(x=>`<tr><td>#${x.id}</td><td>${un(x.cajero)}</td><td>${fecha(x.cerrado)}</td><td class="num">${money(x.resumen?.total)}</td><td class="num">${money(x.resumen?.esperado)}</td><td class="num">${money(x.contado)}</td><td class="num">${x.resumen?.diferencia<0?'<span class="tag">'+money(x.resumen.diferencia)+'</span>':money(x.resumen?.diferencia)}</td><td><button class="btn s" data-z="${x.id}">Imprimir Z</button></td></tr>`).join('')||'<tr><td colspan="8" class="muted">Sin cierres.</td></tr>'}</tbody></table></div>`;
  main.innerHTML=h;
  const z=(x,r)=>imprimir({titulo:'CIERRE Z turno #'+x.id,items:[],total:r.total,extra:`<br>Cajero: ${un(x.cajero)}<br>Ventas: ${r.ventas}<br>${Object.entries(r.formas||{}).map(([k,v])=>esc(k)+': '+money(v)).join('<br>')}<br>Base ${money(r.base)}<br>Abonos ${money(r.abonos)}<br>Ingresos ${money(r.ingresos)}<br>Egresos ${money(r.egresos)}<br>Devoluciones ${money(r.devoluciones)}<br><b>Esperado ${money(r.esperado)}</b><br>Contado ${money(r.contado)}<br><b>Diferencia ${money(r.diferencia)}</b>`});
  main.querySelectorAll('[data-z]').forEach(b=>b.onclick=()=>{const x=hist.find(h=>h.id==b.dataset.z);z(x,x.resumen)});
  $('#cz')&&($('#cz').onclick=async()=>{if($('#cont').value==='')return toast('Escriba el efectivo contado');if(cola().length)return toast('Hay ventas sin subir. Espere a tener internet.');const {data,error}=await sb.rpc('cerrar_turno',{p_turno:t.id,p_contado:+$('#cont').value});if(error)return err(error);z(t,data);turno=null;store.set('avx_turno',null);toast('Turno cerrado. Diferencia '+money(data.diferencia));V.turno()});
};

/* ================= DEVOLUCIONES ================= */
V.devoluciones=async()=>{
  const {data:dv}=await sb.from('devoluciones').select('*,ventas(consecutivo)').eq('bodega_id',bodega).order('id',{ascending:false}).limit(30);
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#avx"/></svg><h1>Devoluciones (nota crédito)</h1></div><div class="card"><div class="row"><label>Número de venta<input id="dn" type="number"></label><button class="btn p" id="db">Buscar venta</button></div><div id="dv"></div></div>
  <h2 style="margin-top:22px">Últimas notas crédito</h2><div class="card scroll"><table><thead><tr><th>NC</th><th>Venta</th><th>Fecha</th><th>Motivo</th><th class="r">Valor</th></tr></thead><tbody>${(dv||[]).map(d=>`<tr><td>${d.id}</td><td>#${d.ventas?.consecutivo}</td><td>${fecha(d.fecha)}</td><td>${esc(d.motivo)}</td><td class="num">${money(d.total)}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">Sin devoluciones.</td></tr>'}</tbody></table></div>`;
  $('#dn').focus();$('#dn').onkeydown=e=>{if(e.key==='Enter')$('#db').click()};
  $('#db').onclick=async()=>{const {data:v}=await sb.from('ventas').select('*,venta_items(*)').eq('consecutivo',+$('#dn').value).maybeSingle();if(!v)return $('#dv').innerHTML='<p class="muted">No existe esa venta.</p>';
    $('#dv').innerHTML=`<p>Venta #${v.consecutivo} · ${fecha(v.fecha)} · ${money(v.total)} ${v.estado==='anulada'?'<span class="tag">Anulada</span>':''}</p><table><thead><tr><th>Artículo</th><th class="r">Vendido</th><th class="r">Precio</th><th>Devolver</th></tr></thead><tbody>${v.venta_items.map((i,k)=>`<tr><td>${esc(i.nombre)}</td><td class="num">${+i.cantidad}</td><td class="num">${money(i.precio)}</td><td><input type="number" step="any" min="0" max="${i.cantidad}" value="0" data-k="${k}" style="width:90px;min-height:32px"></td></tr>`).join('')}</tbody></table><div class="row gap"><label style="flex:3">Motivo<input id="dm" placeholder="Ej. producto vencido"></label><button class="btn p" id="dg">Hacer devolución</button></div>`;
    $('#dg').onclick=async()=>{const items=[...$('#dv').querySelectorAll('[data-k]')].map(n=>({i:v.venta_items[n.dataset.k],q:+n.value})).filter(x=>x.q>0).map(x=>({producto_id:x.i.producto_id,cantidad:x.q,precio:x.i.precio,nombre:x.i.nombre}));if(!items.length)return toast('Ponga cantidades a devolver');
      const {data,error}=await sb.rpc('devolver',{p_venta:v.id,p_items:items,p_motivo:$('#dm').value});if(error)return err(error);
      imprimir({titulo:'NOTA CRÉDITO '+data.nota+' de venta #'+v.consecutivo,items,total:data.total});toast('Devolución hecha: '+money(data.total));V.devoluciones()}};
};

/* ================= TESORERÍA ================= */
V.tesoreria=async()=>{const t=await miTurno();
  const {data}=await sb.from('caja_movimientos').select('*').eq('bodega_id',bodega).order('id',{ascending:false}).limit(60);
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#avx"/></svg><h1>Gastos e ingresos de caja</h1></div>${t?`<div class="card"><div class="row"><label>Tipo<select id="mt"><option value="egreso">Gasto / salida</option><option value="ingreso">Ingreso / entrada</option></select></label><label style="flex:2">Concepto<input id="mc" placeholder="Ej. pago domiciliario, compra de bolsas"></label><label>Valor<input id="mv" type="number"></label><button class="btn p" id="mg">Registrar</button></div><p class="muted" style="margin-bottom:0">Se descuenta o suma en el cierre del turno #${t.id}.</p></div>`:'<div class="card">Abra un turno en <b>Vender</b> para registrar movimientos.</div>'}
  <div class="card scroll gap"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Concepto</th><th>Turno</th><th class="r">Valor</th></tr></thead><tbody>${(data||[]).map(m=>`<tr><td>${fecha(m.fecha)}</td><td><span class="tag ${m.tipo==='ingreso'?'ok':''}">${m.tipo}</span></td><td>${esc(m.concepto)}</td><td>${m.turno_id?'#'+m.turno_id:''}</td><td class="num">${money(m.valor)}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">Sin movimientos.</td></tr>'}</tbody></table></div>`;
  $('#mg')&&($('#mg').onclick=async()=>{const r={tipo:$('#mt').value,concepto:$('#mc').value.trim(),valor:+$('#mv').value,bodega_id:bodega,turno_id:t.id};if(!r.concepto||!r.valor)return toast('Concepto y valor');const {error}=await sb.from('caja_movimientos').insert(r);if(error)return err(error);imprimir({titulo:(r.tipo==='egreso'?'COMPROBANTE DE EGRESO':'COMPROBANTE DE INGRESO'),items:[],total:r.valor,extra:'<br>'+esc(r.concepto)+'<br><br>Firma: ______________'});V.tesoreria()});
};

/* ================= CARTERA ================= */

/* ================= PRODUCTOS ================= */
V.productos=async()=>{
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#avx"/></svg><h1>Productos</h1></div><div class="row" style="margin-bottom:12px"><label style="flex:3">Buscar por nombre o código<input id="pq" placeholder="Ej. leche entera o 7702…"></label><button class="btn p" id="pn">Nuevo producto</button>${tiene('inventario')?'<button class="btn" id="pi">Importar desde Excel (CSV)</button><button class="btn" id="pe">Exportar todo</button>':''}</div><div class="card scroll"><table><thead><tr><th>Código</th><th>Artículo</th><th>IVA</th><th class="r">Costo + IVA</th><th class="r">Precio 1</th><th class="r">Util.</th><th></th></tr></thead><tbody id="pl"><tr><td colspan="7" class="muted">${cat.prods.size} productos en el catálogo. Busque uno.</td></tr></tbody></table></div>`;
  const buscar=async()=>{const q=$('#pq').value.trim();if(!q)return;let r=[];const pc=await porCodigo(q);if(pc){const {data}=await sb.from('productos').select(SELP).eq('id',pc.id).single();r=[data]}else r=await porNombre(q);
    $('#pl').innerHTML=r.map(p=>`<tr><td>${esc(p.codigos?.[0]?.codigo||'')}</td><td>${esc(p.nombre)} ${p.activo?'':'<span class="tag">Inactivo</span>'}</td><td>${p.iva}%</td><td class="num">${money(p.costo*(1+p.iva/100))}</td><td class="num">${money(p.precios[0])}</td><td class="num">${p.utilidad[0]}%</td><td><button class="btn s" data-id="${p.id}">Editar</button></td></tr>`).join('')||'<tr><td colspan="7" class="muted">Nada encontrado.</td></tr>';
    $('#pl').querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>editarProducto(r.find(p=>p.id==b.dataset.id),buscar))};
  $('#pq').onkeydown=e=>{if(e.key==='Enter')buscar()};$('#pq').focus();$('#pn').onclick=()=>editarProducto(null,buscar);
  $('#pe')&&($('#pe').onclick=()=>csv('productos',[['codigo','nombre','categoria','iva','costo_antes_iva','utilidad1','precio1','precio2','precio3'],...[...cat.prods.values()].map(p=>[p.codigos?.[0]?.codigo,p.nombre,cats.find(c=>c.id===p.categoria_id)?.nombre||'',p.iva,p.costo,p.utilidad[0],p.precios[0],p.precios[1],p.precios[2]])]));
  $('#pi')&&($('#pi').onclick=importar);
};
function importar(){modal(`<h2>Importar artículos</h2><p class="muted" style="margin-top:0">Suba el Excel (.xls o .xlsx) o CSV. Sirve tal cual el listado que exporta Starlap. Las columnas se reconocen por su título: <b>Código, Artículo o Nombre, Unidad, IVA, Costo, Precio 1, Precio 2, Precio 3, Categoría, Utilidad</b>. Si el código ya existe, el artículo se actualiza solo con las columnas que traiga el archivo.</p><input type="file" id="fi" accept=".xlsx,.xls,.csv,.txt"><div id="fpv" class="scroll gap"></div><p id="fm" class="muted"></p><div class="mfoot"><button class="btn p" id="fg" disabled>Importar</button></div>`);
  let filas=[],tiene={};
  const nrm=x=>String(x??'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,'');
  const nume=x=>{if(typeof x==='number')return x;let t=String(x??'').replace(/[$\s%]/g,'');if(!t)return 0;if(/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t))t=t.replace(/\./g,'').replace(',','.');else if(/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t))t=t.replace(/,/g,'');else t=t.replace(',','.');return +t||0};
  const und=x=>{const u=nrm(x);if(!u||/^(u|un|und|uni|unid|unsd|ubid|uind|inud|umnd|ud|una|unidad|unidades)$/.test(u))return 'Und';if(/^(kg|kilo|kilos|kilogramo)$/.test(u))return 'Kg';if(/^(bot|bote|botella)$/.test(u))return 'Botella';if(/^(lb|libra)$/.test(u))return 'Lb';return String(x).trim().charAt(0).toUpperCase()+String(x).trim().slice(1).toLowerCase()};
  const xlsx=()=>window.XLSX?Promise.resolve():new Promise((ok,ko)=>{const sc=document.createElement('script');sc.src='https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';sc.onload=ok;sc.onerror=()=>ko(new Error('No se pudo cargar el lector de Excel. Revise el internet.'));document.head.appendChild(sc)});
  $('#fi').onchange=async e=>{const fl=e.target.files[0];if(!fl)return;$('#fm').textContent='Leyendo…';$('#fg').disabled=true;
    try{let m;if(/\.xlsx?$/i.test(fl.name)){await xlsx();const wb=XLSX.read(await fl.arrayBuffer(),{type:'array'});m=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:''})}
      else{const t=await fl.text();if(/[\u0000-\u0008]/.test(t.slice(0,2000)))throw new Error('El archivo no es texto. Si es de Excel, súbalo como .xls o .xlsx');const sep=t.split('\n')[0].includes(';')?';':(t.split('\n')[0].includes('\t')?'\t':',');m=t.split(/\r?\n/).map(l=>l.split(sep).map(x=>x.replace(/^"|"$/g,'')))}
      let hi=m.slice(0,15).findIndex(r=>r.some(c=>/^(codigo|cod|codigobarras|codbarra|codigodebarras|plu)$/.test(nrm(c))));const H=hi>-1?m[hi].map(nrm):[];
      const col=re=>H.findIndex(h=>re.test(h));
      const ix=hi>-1?{cod:col(/^(codigo|cod|codigobarras|codbarra|codigodebarras|plu)$/),nom:col(/^(articulo|nombre|descripcion|producto|nombrearticulo)$/),und:col(/^(unidad|und|unidaddeventa|um)$/),iva:col(/^(iva|impuesto|tarifa|tarifaiva|iva%)$/),cos:col(/^(costo|costoai|costoantesiva|costoantesdeiva|costoantesdeimpuestos|costounitario)$/),cdi:col(/^(costodi|costoconiva|costodespuesdeiva|costodespuesdeimpuestos)$/),p1:col(/^(precio1|precio|preciodeventa|pv|pvp)$/),p2:col(/^precio2$/),p3:col(/^precio3$/),cat:col(/^(categoria|grupo|linea|familia)$/),uti:col(/^(utilidad|util|margen|utilidad1)$/)}
        :{cod:0,nom:1,iva:2,cos:3,uti:4,cat:5,und:-1,cdi:-1,p1:-1,p2:-1,p3:-1};
      if(ix.cod<0||ix.nom<0)throw new Error('No encontré las columnas de código y nombre en el archivo.');
      tiene=Object.fromEntries(Object.entries(ix).map(([k,v])=>[k,v>-1]));const v=(r,k)=>ix[k]>-1?r[ix[k]]:'';
      const vistos=new Set();filas=m.slice(hi+1).map(r=>({cod:String(v(r,'cod')).trim(),nom:String(v(r,'nom')).trim().replace(/\s+/g,' '),und:v(r,'und'),iva:v(r,'iva'),cos:v(r,'cos'),cdi:v(r,'cdi'),p1:v(r,'p1'),p2:v(r,'p2'),p3:v(r,'p3'),cat:String(v(r,'cat')).trim(),uti:v(r,'uti')}))
        .filter(f=>f.cod&&f.nom&&!/[�\u0000-\u0008]/.test(f.cod+f.nom)&&!vistos.has(f.cod)&&vistos.add(f.cod));
      $('#fpv').innerHTML=filas.length?`<table><thead><tr><th>Código</th><th>Artículo</th><th>Und</th><th class="r">IVA</th><th class="r">Costo</th><th class="r">Precio 1</th><th class="r">Precio 2</th><th class="r">Precio 3</th><th>Categoría</th></tr></thead>${filas.slice(0,5).map(f=>`<tr><td>${esc(f.cod)}</td><td>${esc(f.nom)}</td><td>${esc(und(f.und))}</td><td class="num">${tiene.iva?nume(f.iva):'—'}</td><td class="num">${tiene.cos||tiene.cdi?money(nume(f.cos)||nume(f.cdi)):'—'}</td><td class="num">${tiene.p1?money(nume(f.p1)):'—'}</td><td class="num">${tiene.p2?money(nume(f.p2)):'—'}</td><td class="num">${tiene.p3?money(nume(f.p3)):'—'}</td><td>${esc(f.cat||'GENERAL')}</td></tr>`).join('')}</table><p class="muted" style="font-size:12px">Vista previa de las primeras 5 filas.${tiene.iva?'':' El archivo no trae IVA: los nuevos quedan como Excluidos hasta que liquide una factura de compra.'}${tiene.cos||tiene.cdi?'':' No trae costo: se completa al liquidar facturas de compra.'}</p>`:'';
      $('#fm').textContent=filas.length?filas.length.toLocaleString('es-CO')+' artículos listos para importar.':'No se encontraron filas con código y nombre.';$('#fg').disabled=!filas.length}
    catch(x){filas=[];$('#fpv').innerHTML='';$('#fm').textContent=x.message}};
  $('#fg').onclick=async()=>{$('#fg').disabled=true;$('#fi').disabled=true;const msg=t=>$('#fm').textContent=t;
    try{msg('Preparando categorías…');const catIds={};for(const nm of new Set(filas.map(f=>(f.cat||'GENERAL').toUpperCase()))){let c=cats.find(x=>x.nombre===nm);if(!c){const {data,error}=await sb.from('categorias').insert({nombre:nm}).select().single();if(error)throw error;cats.push(data);c=data}catIds[nm]=c.id}
      msg('Buscando códigos existentes…');const ex=new Map();for(let i=0;;i+=1000){const {data,error}=await sb.from('codigos').select('codigo,producto_id').range(i,i+999);if(error)throw error;data.forEach(x=>ex.set(x.codigo,x.producto_id));if(data.length<1000)break}
      const fila=f=>{const r={nombre:f.nom.toUpperCase()===f.nom?f.nom:f.nom};if(tiene.und)r.unidad=und(f.und);if(tiene.cat)r.categoria_id=catIds[(f.cat||'GENERAL').toUpperCase()];
        let iva=null;if(tiene.iva){const t=Math.round(nume(f.iva)<1&&nume(f.iva)>0?nume(f.iva)*100:nume(f.iva));iva=[0,5,19].includes(t)?t:0;r.iva=iva}
        if(tiene.cos||tiene.cdi){const c=nume(f.cos)||nume(f.cdi)/(1+(iva??0)/100);r.costo=Math.round(c*100)/100}
        if(tiene.p1||tiene.p2||tiene.p3){r.precios=[nume(f.p1),nume(f.p2),nume(f.p3),0,0,0];r.utilidad=[0,0,0,0,0,0]}
        else if(tiene.uti){r.utilidad=[nume(f.uti),0,0,0,0,0]}return r};
      const nuevos=filas.filter(f=>!ex.has(f.cod)),viejos=filas.filter(f=>ex.has(f.cod));let n=0,u=0;
      for(let i=0;i<nuevos.length;i+=500){const lote=nuevos.slice(i,i+500);
        const {data,error}=await sb.from('productos').insert(lote.map(f=>({iva:0,costo:0,utilidad:[0,0,0,0,0,0],precios:[0,0,0,0,0,0],unidad:'Und',categoria_id:catIds.GENERAL??null,activo:true,...fila(f)}))).select('id');if(error)throw error;
        const {error:e2}=await sb.from('codigos').insert(lote.map((f,k)=>({codigo:f.cod,producto_id:data[k].id,principal:true})));if(e2)throw e2;
        n+=lote.length;msg(`Creando artículos… ${n.toLocaleString('es-CO')} de ${nuevos.length.toLocaleString('es-CO')}`)}
      const act=new Map();if(viejos.length){msg('Leyendo artículos existentes…');for(let i=0;;i+=1000){const {data,error}=await sb.from('productos').select('*').order('id').range(i,i+999);if(error)throw error;data.forEach(p=>act.set(p.id,p));if(data.length<1000)break}}
      for(let i=0;i<viejos.length;i+=500){const lote=viejos.slice(i,i+500).filter(f=>act.has(ex.get(f.cod)));
        const {error}=await sb.from('productos').upsert(lote.map(f=>{const {actualizado,creado,...base}=act.get(ex.get(f.cod));return {...base,...fila(f)}}),{onConflict:'id'});if(error)throw error;
        u+=lote.length;msg(`Actualizando… ${u.toLocaleString('es-CO')} de ${viejos.length.toLocaleString('es-CO')}`)}
      cerrar();toast(`Listo: ${n.toLocaleString('es-CO')} artículos nuevos y ${u.toLocaleString('es-CO')} actualizados`);await cargarCatalogo();if(vista==='productos'||vista==='bandeja')ir(vista)}
    catch(x){$('#fg').disabled=false;$('#fi').disabled=false;msg('Error: '+(x.message||x))}}}

/* ================= PROMOCIONES ================= */
V.promociones=async()=>{
  const {data}=await sb.from('promociones').select('*,productos(nombre,precios)').order('id',{ascending:false});
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#avx"/></svg><h1>Promociones</h1></div>${tiene('inventario')?`<div class="card"><div class="row"><label style="flex:2">Producto (código)<input id="oc"></label><label>Tipo<select id="ot"><option value="porcentaje">% de descuento</option><option value="precio">Precio fijo</option></select></label><label>Valor<input id="ov" type="number"></label><label>Desde<input id="od" type="date" value="${hoy()}"></label><label>Hasta<input id="oh" type="date"></label><button class="btn p" id="og">Crear</button></div><p id="op" class="muted" style="margin-bottom:0"></p></div>`:''}
  <div class="card scroll gap"><table><thead><tr><th>Producto</th><th>Promoción</th><th class="r">Precio normal</th><th>Vigencia</th><th>Estado</th><th></th></tr></thead><tbody>${(data||[]).map(o=>`<tr><td>${esc(o.productos?.nombre)}</td><td>${o.tipo==='porcentaje'?o.valor+'% menos':money(o.valor)}</td><td class="num">${money(o.productos?.precios?.[0])}</td><td>${o.desde} → ${o.hasta||'sin fin'}</td><td>${o.activa?'<span class="tag ok">Activa</span>':'<span class="tag w">Apagada</span>'}</td><td>${tiene('inventario')?`<button class="btn s" data-o="${o.id}" data-a="${o.activa}">${o.activa?'Apagar':'Activar'}</button>`:''}</td></tr>`).join('')||'<tr><td colspan="6" class="muted">Sin promociones.</td></tr>'}</tbody></table></div>`;
  let p=null;$('#oc')&&($('#oc').onkeydown=async e=>{if(e.key==='Enter'){p=await porCodigo($('#oc').value);$('#op').textContent=p?p.nombre+' · precio 1 '+money(p.precios[0]):'Código no existe'}});
  $('#og')&&($('#og').onclick=async()=>{if(!p)return toast('Escanee el código y Enter');const {error}=await sb.from('promociones').insert({producto_id:p.id,tipo:$('#ot').value,valor:+$('#ov').value,desde:$('#od').value,hasta:$('#oh').value||null});if(error)return err(error);await cargarCatalogo();V.promociones()});
  main.querySelectorAll('[data-o]').forEach(b=>b.onclick=async()=>{await sb.from('promociones').update({activa:b.dataset.a!=='true'}).eq('id',b.dataset.o);await cargarCatalogo();V.promociones()});
};

/* ================= COMPRAS ================= */
V.compras=async()=>{
  const {data}=await sb.from('compras').select('*,terceros(nombre),bodegas(nombre)').order('id',{ascending:false}).limit(80);
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#avx"/></svg><h1>Liquidar facturas de compra</h1></div><div class="row" style="margin-bottom:12px"><button class="btn p" id="cn">Liquidar factura nueva</button><button class="btn" id="cs">Nuevo documento soporte</button><label style="flex:2"><input id="cf" placeholder="Filtrar por proveedor o factura"></label></div><div class="card scroll"><table><thead><tr><th>No.</th><th>Tipo</th><th>Factura</th><th>Proveedor</th><th>Bodega</th><th>Fecha</th><th class="r">Total</th><th>Estado</th><th></th></tr></thead><tbody id="cl"></tbody></table></div>`;
  const pinta=()=>{const q=$('#cf').value.toLowerCase();$('#cl').innerHTML=(data||[]).filter(c=>((c.terceros?.nombre||'')+(c.numero_factura||'')).toLowerCase().includes(q)).map(c=>`<tr><td>${c.id}</td><td>${c.tipo==='soporte'?'Doc. soporte':'Compra'}</td><td>${esc(c.numero_factura)}</td><td>${esc(c.terceros?.nombre)}</td><td>${esc(c.bodegas?.nombre)}</td><td>${fecha(c.creado)}</td><td class="num">${money(c.total)}</td><td><span class="tag ${c.estado==='generada'?'ok':'w'}">${c.estado}</span></td><td><button class="btn s" data-id="${c.id}">${c.estado==='borrador'?'Editar':'Ver'}</button></td></tr>`).join('')||'<tr><td colspan="9" class="muted">Todavía no hay compras.</td></tr>';
    $('#cl').querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>compra(+b.dataset.id))};
  $('#cf').oninput=pinta;pinta();$('#cn').onclick=()=>compra(null,'compra');$('#cs').onclick=()=>compra(null,'soporte');
};
async function compra(id,tipo){
  let c,items=[];
  if(id){const {data,error}=await sb.from('compras').select('*,terceros(nit,nombre),compra_items(*,productos('+SELP+'))').eq('id',id).single();if(error)return err(error);c=data;
    items=data.compra_items.sort((a,b)=>a.id-b.id).map(i=>{const pn=+i.precio_nuevo||null,ut=[0,1,2].map(k=>+(i.utilidad_nueva?.[k]??i.productos.utilidad?.[k])||0),pr=i.precios_nuevos?[0,1,2].map(k=>+i.precios_nuevos[k]||null):[pn,null,null];if(pn&&!i.utilidad_nueva)ut[0]=0;return {p:i.productos,cant:+i.cantidad,costo:+i.costo,iva:+i.iva,ant:+i.costo_anterior||0,p1:+i.precio1||0,ut,pr,ed:!!(i.utilidad_nueva||i.precios_nuevos||pn)}})}
  else c={estado:'borrador',tipo_costo:'antes',bodega_id:bodega,tipo};
  const ro=c.estado!=='borrador',sop=c.tipo==='soporte';
  const ivasC=[...new Set([0,5,19,...tarifas.filter(t=>t.tipo==='iva').map(t=>+t.porcentaje)])].sort((a,b)=>a-b);
  main.innerHTML=`<div class="cbar"><div class="cno"><b>No. ${id||0}</b><span>${ro?(sop?'DOCUMENTO SOPORTE':'COMPRA'):(sop?'BORRADOR DOC. SOPORTE':'BORRADOR COMPRA')}</span></div>
    <label style="flex:1 1 170px">Tipo de costo *<select id="cTC" ${ro?'disabled':''}><option value="antes" ${c.tipo_costo!=='despues'?'selected':''}>Antes de impuesto</option><option value="despues" ${c.tipo_costo==='despues'?'selected':''}>Después de impuesto</option></select></label>
    <label style="flex:3 1 280px">Tercero *<span class="tw"><input id="cT" value="${esc(c.terceros?c.terceros.nit+'-'+c.terceros.nombre:'')}" ${ro?'disabled':''} list="dlT" placeholder="NIT o nombre del proveedor" autocomplete="off"><datalist id="dlT"></datalist>${ro?'':`<button class="gb" id="cNP" type="button" title="Crear proveedor">${ico('person_add')}</button>`}</span></label>
    <label style="flex:2 1 180px">Observación<input id="cOb" value="${esc(c.notas||'')}" ${ro?'disabled':''}></label>
    <label style="flex:1 1 150px">No. Compra<input id="cF" value="${esc(c.numero_factura||'')}" ${ro?'disabled':''} placeholder="No. factura"></label>
    <label style="flex:1 1 150px">Bodega<select id="cB" ${ro?'disabled':''}>${bodegas.filter(b=>b.activa||b.id===c.bodega_id).map(b=>`<option value="${b.id}" ${b.id===c.bodega_id?'selected':''}>${esc(b.nombre)}</option>`).join('')}</select></label>
    <label style="flex:1 1 140px">Fecha factura<input id="cFF" type="date" value="${c.fecha_factura||hoy()}" ${ro?'disabled':''}></label>
    <label style="flex:1 1 140px">Vence<input id="cVe" type="date" value="${c.vence||''}" ${ro?'disabled':''}></label>
    <div class="cfila">${ro?'<span style="flex:3"></span>':`<label style="flex:2 1 220px">Buscar por código<input id="cC" autocomplete="off" placeholder="Ingrese el código"></label><label class="chk" style="flex:0 0 auto"><input type="checkbox" id="cEx" ${store.get('avx_exige',true)?'checked':''}> Exige cantidad</label>
      <button class="btn p" id="cBN" type="button">Buscar por nombre ${ico('manage_search')}</button>`}
      ${ro?`<button class="btn" id="cV" type="button">${ico('arrow_back')}Volver</button>`:`<button class="btn p" id="cGn" type="button">Generar documento ${ico('receipt_long')}</button><button class="btn p" id="cS" type="button">Guardar y salir ${ico('save')}</button>`}
      <div class="ctot">Total <b id="cTot">0</b></div></div></div>
  <div class="card gcard" style="margin-top:12px"><div class="gbar"><label class="gq">${ico('search')}<input id="cQf" placeholder="Buscar..." aria-label="Buscar en la compra"></label><span class="gpag" id="cCnt"></span></div>
  <div class="gwrap" style="max-height:calc(100vh - 330px)"><table class="grid cgrid"><thead><tr><th>Item</th><th>Código</th><th>Artículo</th><th>Imp</th><th class="r">Stock</th><th class="r">Cantidad</th><th class="r">Costo AI</th><th class="r">Costo DI</th><th class="r">Total</th><th></th><th>CAP</th><th class="r">% Util 1</th><th class="r">Precio 1</th><th class="r">% Util 2</th><th class="r">Precio 2</th><th class="r">% Util 3</th><th class="r">Precio 3</th><th class="r">Margen</th><th class="r">Costo ant.</th></tr></thead><tbody id="cI"></tbody></table></div></div>
  <div class="cpie"><div id="cRet" class="row" style="align-items:center;gap:14px"></div><div id="cRes"></div></div>`;
  const stock={},cod=p=>p.codigo_visual||p.codigos?.[0]?.codigo||'';
  const verStockC=async ps=>{const ids=ps.map(p=>p.id).filter(i=>!(i in stock));if(!ids.length)return;ids.forEach(i=>stock[i]='…');const {data}=await sb.from('existencias').select('producto_id,cantidad').eq('bodega_id',+$('#cB').value).in('producto_id',ids);ids.forEach(i=>stock[i]=0);(data||[]).forEach(x=>stock[x.producto_id]=+x.cantidad);pinta()};
  /* precio y utilidad de cada lista: si cambia la utilidad se calcula el precio; si escribe el precio, la utilidad se calcula sola */
  const extra=i=>(+i.p.ibua||0)+(+i.p.inc||0),cdiDe=i=>i.costo*(1+i.iva/100);
  const precioK=(i,k)=>i.pr[k]!=null?i.pr[k]:i.ut[k]>0?precioCalc(i.costo,i.iva,i.ut[k],i.p.ibua,i.p.inc,i.p.aproxima!==false):+i.p.precios?.[k]||0;
  const utilK=(i,k)=>{if(i.ut[k]>0)return i.ut[k];const pr=precioK(i,k),c=cdiDe(i);return pr>0&&c>0?Math.round(((pr-extra(i))/c-1)*10000)/100:0};
  const auto3=i=>[0,1,2].map(k=>precioK(i,k));
  const cap=i=>i.ut[0]>0;
  const base=()=>items.reduce((s,i)=>s+i.cant*i.costo,0),ivaT=()=>items.reduce((s,i)=>s+i.cant*i.costo*i.iva/100,0),tot=()=>Math.round(base()+ivaT());
  let filtro='';
  function retPinta(){const box=$('#cRet');if(!box)return;const b=base(),iv=ivaT();
    if(!box.dataset.init){box.dataset.init=1;box.innerHTML=retenciones.filter(r=>r.activa).map(r=>`<label class="chk"><input type="checkbox" data-r="${r.id}" ${ro?'disabled':''} ${+c['rete'+r.tipo]>0?'checked':''}> ${esc(r.descripcion)}</label>`).join('');box.querySelectorAll('input').forEach(x=>x.onchange=()=>pinta())}
    const v={fuente:0,ica:0,iva:0};box.querySelectorAll('input:checked').forEach(x=>{const r=retenciones.find(y=>y.id==x.dataset.r);if(!r)return;const bb=r.tipo==='iva'?iv:b;if(bb>=+r.base_minima)v[r.tipo]+=Math.round(bb*r.porcentaje/100)});c._ret=v;
    const porIva={};items.forEach(i=>porIva[i.iva]=(porIva[i.iva]||0)+i.cant*i.costo*i.iva/100);const tr=v.fuente+v.ica+v.iva;
    $('#cRes').innerHTML=`<table class="cres"><tr><td>Subtotal</td><td>${money(b)}</td></tr>${Object.entries(porIva).filter(([k])=>+k).map(([k,x])=>`<tr><td>IVA ${k}%</td><td>${money(x)}</td></tr>`).join('')}<tr><td><b>Total factura</b></td><td><b>${money(tot())}</b></td></tr>${tr?`<tr><td>Retenciones</td><td>−${money(tr)}</td></tr><tr><td><b>Neto a pagar</b></td><td><b>${money(tot()-tr)}</b></td></tr>`:''}</table>`}
  const inp=(k,campo,val,w=90)=>`<input class="ci" data-k="${k}" data-f="${campo}" type="number" step="any" value="${val}" style="width:${w}px">`;
  let pintando=false;
  function pinta(){const ae=document.activeElement;if(ae&&ae.closest&&ae.closest('#cI'))ae.blur();if(pintando)return;pintando=true;try{pinta0()}finally{pintando=false}}
  function pinta0(){const q=filtro;$('#cI').innerHTML=items.map((i,k)=>{if(q&&!(cod(i.p)+' '+i.p.nombre).toLowerCase().includes(q))return'';
      const pr=auto3(i);if(ro&&i.p1&&i.pr[0]==null)pr[0]=i.p1;const cdi=i.costo*(1+i.iva/100),neto=pr[0]-(+i.p.ibua||0)-(+i.p.inc||0),mg=neto>0?(neto-cdi)/neto*100:null,antDI=(ro?i.ant:+i.p.costo||0)*(1+(ro?i.iva:+i.p.iva||0)/100),dif=antDI?(cdi-antDI)/antDI*100:0;
      return `<tr data-k="${k}"><td>${k+1}</td><td>${esc(cod(i.p))}</td><td class="cart">${esc(i.p.nombre)}</td>
      <td>${ro?i.iva:`<select class="ci" data-k="${k}" data-f="iva">${ivasC.map(v=>`<option value="${v}" ${v==i.iva?'selected':''}>${v}</option>`).join('')}</select>`}</td>
      <td class="num">${stock[i.p.id]??''}</td><td class="num">${ro?i.cant:inp(k,'cant',i.cant,70)}</td>
      <td class="num">${ro?money2(i.costo):inp(k,'cai',Math.round(i.costo*100)/100,100)}</td><td class="num">${ro?money2(cdi):inp(k,'cdi',Math.round(cdi*100)/100,100)}</td>
      <td class="num"><b>${money(i.cant*i.costo)}</b></td><td>${ro?'':`<button class="gb" data-x="${k}" title="Eliminar">${ico('delete')}</button>`}</td>
      <td title="SI: el precio se calcula solo con la utilidad cuando cambia el costo">${cap(i)?'SI':'NO'}</td>${[0,1,2].map(n=>`<td class="num cu">${ro?pct(utilK(i,n)):inp(k,'u'+n,utilK(i,n),70)}</td><td class="num">${ro?money(pr[n]):inp(k,'p'+n,Math.round(pr[n]),90)}</td>`).join('')}
      <td class="num">${mg==null?'—':mg<0?`<span class="tag">${pct(mg)}</span>`:mg<8?`<span class="tag w">${pct(mg)}</span>`:pct(mg)}</td>
      <td class="num muted" title="Costo con IVA anterior">${antDI?money(antDI):'nuevo'}${antDI&&Math.abs(dif)>10?` <span class="tag ${dif>0?'':'ok'}">${dif>0?'+':''}${dif.toFixed(0)}%</span>`:''}</td></tr>`}).join('')||'<tr><td colspan="19" class="muted" style="padding:16px">Escanee o escriba el código del primer artículo de la factura.</td></tr>';
    $('#cTot').textContent=money(tot());$('#cCnt').textContent=items.length+' artículo(s) · '+items.reduce((s,i)=>s+i.cant,0).toLocaleString('es-CO')+' unidades';retPinta();
    if(!ro){clearTimeout(auto);auto=setTimeout(()=>{if(items.length&&terceroId)guardar(true)},2000)}}
  const money2=n=>'$'+(Math.round(n*100)/100).toLocaleString('es-CO');
  let auto=null,terceroId=c.tercero_id||null;
  $('#cQf').oninput=e=>{filtro=e.target.value.toLowerCase();pinta()};
  verStockC(items.map(i=>i.p));pinta();
  if(ro){$('#cV').onclick=()=>ir('compras');return}
  $('#cI').addEventListener('change',e=>{const x=e.target.closest('.ci');if(!x)return;const i=items[+x.dataset.k],v=+x.value;
    if(x.dataset.f==='cant'){if(v>0)i.cant=v;else items.splice(+x.dataset.k,1)}
    if(x.dataset.f==='cai')i.costo=v;if(x.dataset.f==='cdi')i.costo=v/(1+i.iva/100);
    if(x.dataset.f==='iva'){const cdi=i.costo*(1+i.iva/100);i.iva=v;if($('#cTC').value==='despues')i.costo=cdi/(1+v/100)}
    const f=x.dataset.f,n=+f.slice(1);
    if(f[0]==='u'&&f.length===2){if(Math.abs(v-utilK(i,n))>0.004){i.ut[n]=v>0?v:0;i.pr[n]=v>0?null:Math.round(precioK(i,n));i.ed=true}}
    if(f[0]==='p'&&f.length===2){if(Math.round(v)!==Math.round(precioK(i,n))){if(v>0){i.pr[n]=v;i.ut[n]=0}else i.pr[n]=null;i.ed=true}}
    pinta()});
  $('#cI').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.closest('.ci')){e.preventDefault();e.target.dispatchEvent(new Event('change',{bubbles:true}));$('#cC').focus()}});
  $('#cI').addEventListener('click',e=>{const b=e.target.closest('[data-x]');if(b){items.splice(+b.dataset.x,1);pinta()}});
  $('#cT').oninput=async e=>{const t=e.target.value;const m=(e.target._d||[]).find(x=>x.nit+'-'+x.nombre===t);if(m){terceroId=m.id;return $('#cC').focus()}terceroId=null;const q=t.split('-')[0].trim().replace(/[,()%]/g,'');if(q.length<2)return;
    const {data}=await sb.from('terceros').select('id,nit,nombre').or(`nit.ilike.%${q}%,nombre.ilike.%${q}%`).limit(15);e.target._d=data||[];$('#dlT').innerHTML=(data||[]).map(x=>`<option value="${esc(x.nit+'-'+x.nombre)}">`).join('')};
  $('#cNP').onclick=()=>formTercero({tipo:'proveedor',tipo_doc:'NIT',tipo_persona:'juridica'},t=>{if(!t)return;terceroId=t.id;$('#cT').value=t.nit+'-'+t.nombre;toast('Proveedor creado');$('#cC').focus()});
  $('#cB').onchange=()=>{Object.keys(stock).forEach(k=>delete stock[k]);verStockC(items.map(i=>i.p))};
  $('#cEx').onchange=e=>store.set('avx_exige',e.target.checked);
  const ivaDe=p=>+p.iva>0?+p.iva:(ultIva??0);let ultIva=null;
  const agregar=(p,cant)=>{let i=items.find(x=>x.p.id===p.id);if(i)i.cant=Math.round((i.cant+cant)*1000)/1000;else{i={p,cant,costo:+p.costo||0,iva:ivaDe(p),ut:[0,1,2].map(k=>+p.utilidad?.[k]||0),pr:[null,null,null],ed:false};items.push(i)}
    verStockC([p]);pinta();const tr=$('#cI').querySelector(`tr[data-k="${items.indexOf(i)}"]`);if(tr){tr.scrollIntoView({block:'nearest'});tr.classList.add('nuevo');const ci=tr.querySelector('[data-f="cai"]');if(ci&&!+p.costo){ci.focus();ci.select();return}}$('#cC').focus()};
  const pedirCant=p=>{modal(`<h2>Nueva cantidad del producto</h2><p style="margin:0 0 6px"><b>${esc(p.nombre)}</b><br><span class="muted">${esc(cod(p))} · último costo ${money2(+p.costo||0)} antes de IVA</span></p><label>Ingrese la cantidad *<input id="nq" type="number" step="any" value="1" style="font-size:22px"></label><div class="mfoot"><button class="btn p" id="nqG">${ico('save')}Guardar</button></div>`);
    const q=$('#nq');setTimeout(()=>{q.focus();q.select()},60);const ok=()=>{const v=+q.value;if(!(v>0))return toast('Escriba la cantidad');cerrar();agregar(p,v)};$('#nqG').onclick=ok;q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();ok()}}};
  const usar=p=>{if(!p)return;$('#cC').value='';$('#cEx').checked?pedirCant(p):agregar(p,1)};
  const crear=codigo=>editarProducto(null,async nid=>{const {data}=await sb.from('productos').select(SELP).eq('id',nid).single();cat.prods.set(nid,data);(data.codigos||[]).forEach(x=>cat.porCod.set(x.codigo,data));usar(data)},codigo);
  $('#cC').focus();$('#cC').onkeydown=async e=>{if(e.key==='F3'){e.preventDefault();return buscarNombre()}if(e.key!=='Enter')return;e.preventDefault();const v=e.target.value.trim();if(!v)return;
    if(!terceroId)toast('Recuerde escoger el tercero (proveedor)');const p=await porCodigo(v);if(p)return usar(p);
    modal(`<h2>El código ${esc(v)} no existe</h2><p>¿Qué hago con este artículo de la factura?</p><div class="row"><button class="btn p" id="nfB">${ico('manage_search')}Buscar por nombre</button><button class="btn" id="nfC">${ico('add')}Crear artículo con este código</button></div>`);
    $('#nfB').onclick=()=>{cerrar();buscarNombre()};$('#nfC').onclick=()=>{cerrar();$('#cC').value='';crear(v)};setTimeout(()=>$('#nfB')?.focus(),250)};
  function buscarNombre(){modal(`<h2>Buscar artículo</h2><div class="row"><label style="flex:1">Buscar artículo por nombre o código<input id="bnq" placeholder="Digite el nombre o código" autocomplete="off"></label><button class="btn" id="bnC" type="button">${ico('add')}Crear artículo</button></div>
    <div class="scroll gap" style="max-height:52vh"><table class="grid"><thead><tr><th>Código</th><th class="r">Stock</th><th>Artículo</th><th class="r">Último costo</th><th class="r">Cant a pedir</th></tr></thead><tbody id="bnl"><tr><td colspan="5" class="muted">Escriba y presione Enter.</td></tr></tbody></table></div>
    <div class="mfoot"><span class="muted" style="margin-right:auto;font-size:12.5px">Escriba la cantidad en cada artículo que llegó y toque Seleccionar.</span><button class="btn p" id="bnS">Seleccionar</button></div>`);
    let res=[];const st={};const q=$('#bnq');q.focus();
    const go=async()=>{const t=q.value.trim();if(!t)return;$('#bnl').innerHTML='<tr><td colspan="5" class="muted">Buscando…</td></tr>';const pc=await porCodigo(t);res=pc?[pc]:await porNombre(t);
      const {data}=res.length?await sb.from('existencias').select('producto_id,cantidad').eq('bodega_id',+$('#cB').value).in('producto_id',res.map(p=>p.id)):{data:[]};(data||[]).forEach(x=>st[x.producto_id]=+x.cantidad);
      $('#bnl').innerHTML=res.map((p,k)=>`<tr><td>${esc(cod(p))}</td><td class="num">${st[p.id]??0}</td><td>${esc(p.nombre)}</td><td class="num">${money2(+p.costo||0)}</td><td class="num"><input class="bnc" data-k="${k}" type="number" min="0" step="any" value="0" style="width:80px;text-align:right"></td></tr>`).join('')||'<tr><td colspan="5" class="muted">No se encontró. Puede crearlo con "Crear artículo".</td></tr>';
      $('#bnl').querySelectorAll('.bnc').forEach(x=>{x.onfocus=()=>x.select();x.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#bnS').click()}}});$('#bnl').querySelector('.bnc')?.focus()};
    q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go()}};$('#bnC').onclick=()=>{cerrar();crear('')};
    $('#bnS').onclick=()=>{const sel=[...$('#bnl').querySelectorAll('.bnc')].map(x=>({p:res[+x.dataset.k],c:+x.value})).filter(x=>x.c>0);if(!sel.length)return toast('Escriba la cantidad en "Cant a pedir"');cerrar();sel.forEach(x=>agregar(x.p,x.c));toast(sel.length+' artículo(s) agregados')}}
  $('#cBN').onclick=buscarNombre;
  const guardar=async(silencio)=>{if(!terceroId){const n=$('#cT').value.split('-')[0].trim();if(n){const {data}=await sb.from('terceros').select('id').eq('nit',n).maybeSingle();terceroId=data?.id}}
    if(!terceroId){if(!silencio)toast('Escoja el tercero (proveedor) de la lista, o créelo con el botón al lado');return null}
    const row={tercero_id:terceroId,numero_factura:$('#cF').value.replace(/[^0-9A-Za-z-]/g,'').toUpperCase()||null,bodega_id:+$('#cB').value,tipo_costo:$('#cTC').value,tipo:c.tipo||'compra',total:tot(),notas:$('#cOb').value.trim()||null,fecha_factura:$('#cFF').value||null,vence:$('#cVe').value||null,retefuente:c._ret?.fuente||0,reteica:c._ret?.ica||0,reteiva:c._ret?.iva||0};
    const r=id?await sb.from('compras').update(row).eq('id',id):await sb.from('compras').insert(row).select('id').single();
    if(r.error){err(/compras_unica|duplicate/.test(r.error.message)?'Esa factura de ese proveedor ya está cargada':r.error);return null}
    if(!id){id=r.data.id;main.querySelector('.cno b').textContent='No. '+id}
    await sb.from('compra_items').delete().eq('compra_id',id);if(items.length){const r2=await sb.from('compra_items').insert(items.map(i=>({compra_id:id,producto_id:i.p.id,cantidad:i.cant,costo:i.costo,iva:i.iva,precio_nuevo:i.ed&&i.pr[0]||null,...(i.ed?{utilidad_nueva:i.ut,precios_nuevos:i.pr.map(x=>x||null)}:{})})));if(r2.error){err(r2.error);return null}}
    return id};
  $('#cS').onclick=async()=>{clearTimeout(auto);if(!items.length){ir('compras');return}if(await guardar()){toast('Compra guardada como borrador');ir('compras')}};
  $('#cGn').onclick=async()=>{if(!items.length)return toast('No hay artículos');if(!terceroId&&!(await guardar()))return;const sin=items.filter(i=>!(i.costo>0)),bajo=items.filter(i=>{const p=auto3(i)[0];return p>0&&p-(+i.p.ibua||0)-(+i.p.inc||0)<i.costo*(1+i.iva/100)});
    modal(`<h2>Generar documento por ${money(tot())}</h2><p>Bodega <b>${esc(bnom(+$('#cB').value))}</b> · ${items.length} artículo(s). Suma las existencias y actualiza costos${items.some(i=>i.ed)?' y los precios y utilidades que cambió':''}. No se puede deshacer.</p>${sin.length?`<p><span class="tag">${sin.length} artículo(s) sin costo</span> ${sin.map(i=>esc(i.p.nombre)).join(', ')}</p>`:''}${bajo.length?`<p><span class="tag w">${bajo.length} artículo(s) quedan con precio por debajo del costo</span> ${bajo.map(i=>esc(i.p.nombre)).join(', ')}</p>`:''}<div class="mfoot"><button class="btn" id="no">Cancelar</button><button class="btn p" id="ok">Sí, generar</button></div>`);
    $('#no').onclick=cerrar;$('#ok').onclick=async()=>{$('#ok').disabled=true;clearTimeout(auto);const cid=await guardar();if(!cid)return cerrar();const {data,error}=await sb.rpc('generar_compra',{p_compra:cid});cerrar();if(error)return err(error);toast('Compra '+cid+' generada por '+money(data.total));cargarCatalogo();ir('compras')}};
}

/* ================= EXISTENCIAS ================= */
V.existencias=async()=>{
  main.innerHTML=`<h1>Existencias · ${esc(bnom(bodega))}</h1><div class="row" style="margin-bottom:12px"><label style="flex:3">Filtrar por nombre<input id="xq"></label><label>Mostrar<select id="xf"><option value="">Todo</option><option value="bajo">Bajo el mínimo (pedir)</option><option value="neg">Negativos</option></select></label><button class="btn" id="xe">Exportar</button></div><div class="row" id="xk" style="align-items:stretch;margin-bottom:12px"></div><div class="card scroll"><table><thead><tr><th>Artículo</th><th class="r">Existencia</th><th class="r">Mínimo</th><th class="r">Valor al costo</th><th></th><th></th></tr></thead><tbody id="xl"></tbody></table></div>`;
  let all=[],i=0;for(;;){const {data}=await sb.from('existencias').select('cantidad,productos(id,nombre,stock_min,costo,iva)').eq('bodega_id',bodega).range(i,i+999);all=all.concat(data||[]);if(!data||data.length<1000)break;i+=1000}
  all=all.filter(x=>x.productos).sort((a,b)=>a.productos.nombre.localeCompare(b.productos.nombre));
  const val=x=>x.cantidad*x.productos.costo*(1+x.productos.iva/100);
  $('#xk').innerHTML=[['Referencias',all.length],['Inventario al costo',money(all.reduce((s,x)=>s+Math.max(0,val(x)),0))],['Por pedir',all.filter(x=>x.cantidad<x.productos.stock_min).length],['Negativos',all.filter(x=>x.cantidad<0).length]].map(([k,v])=>`<div class="card kpi"><span class="muted">${k}</span><b>${v}</b></div>`).join('');
  const pinta=()=>{const q=$('#xq').value.toLowerCase(),f=$('#xf').value;const r=all.filter(x=>x.productos.nombre.toLowerCase().includes(q)&&(!f||(f==='neg'?x.cantidad<0:x.cantidad<x.productos.stock_min)));
    $('#xl').innerHTML=r.slice(0,400).map(x=>`<tr><td>${esc(x.productos.nombre)}</td><td class="num">${+x.cantidad}</td><td class="num">${+x.productos.stock_min}</td><td class="num">${money(val(x))}</td><td>${x.cantidad<0?'<span class="tag">Negativo</span>':x.cantidad<x.productos.stock_min?'<span class="tag w">Pedir</span>':''}</td><td><button class="btn s" data-k="${x.productos.id}">Kardex</button>${tiene('inventario')?` <button class="btn s" data-a="${x.productos.id}">Ajustar</button>`:''}</td></tr>`).join('')||'<tr><td colspan="6" class="muted">Sin datos. Las existencias aparecen al generar compras y ventas.</td></tr>';
    $('#xl').querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>kardex(+b.dataset.k));
    $('#xl').querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{const x=all.find(y=>y.productos.id==b.dataset.a);modal(`<h2>Ajustar ${esc(x.productos.nombre)}</h2><p>Existencia en sistema: <b>${+x.cantidad}</b></p><div class="row"><label>Cantidad real contada<input id="aq" type="number" step="any" value="${+x.cantidad}"></label><label style="flex:2">Motivo<input id="am" placeholder="Conteo físico, vencido, daño…"></label></div><button class="btn p gap" id="ag">Ajustar</button>`);$('#aq').select();
      $('#ag').onclick=async()=>{if(!$('#am').value)return toast('Escriba el motivo');const {error}=await sb.rpc('ajustar',{p_producto:x.productos.id,p_bodega:bodega,p_nueva:+$('#aq').value,p_motivo:$('#am').value});if(error)return err(error);cerrar();V.existencias()}})};
  $('#xq').oninput=pinta;$('#xf').onchange=pinta;pinta();
  $('#xe').onclick=()=>csv('existencias_'+bnom(bodega),[['producto','existencia','minimo','valor_costo'],...all.map(x=>[x.productos.nombre,x.cantidad,x.productos.stock_min,Math.round(val(x))])]);
};
async function kardex(pid){const {data}=await sb.from('movimientos').select('*').eq('producto_id',pid).eq('bodega_id',bodega).order('id',{ascending:false}).limit(200);
  modal(`<h2>Kardex · ${esc(cat.prods.get(pid)?.nombre||'')}</h2><div class="scroll"><table><thead><tr><th>Fecha</th><th>Movimiento</th><th>Referencia</th><th class="r">Cantidad</th></tr></thead>${(data||[]).map(m=>`<tr><td>${fecha(m.fecha)}</td><td>${esc(m.tipo)}</td><td>${esc(m.referencia)}</td><td class="num">${m.cantidad>0?'+':''}${+m.cantidad}</td></tr>`).join('')||'<tr><td class="muted">Sin movimientos</td></tr>'}</table></div>`)}

/* ================= TRASLADOS ================= */

/* ================= TERCEROS ================= */

/* ================= INFORMES ================= */
const INF=[['resumen','Resumen del día'],['dia','Ventas por día'],['articulo','Ventas por artículo'],['categoria','Ventas por categoría'],['cajero','Ventas por cajero'],['hora','Ventas por hora'],['iva','Informe de IVA'],['ventas','Facturas realizadas'],['compras','Compras por proveedor'],['utilidad','Utilidad'],['inventario','Inventario valorizado'],['ajustes','Ajustes de inventario'],['vendedor','Ventas por vendedor'],['medios','Ventas por medio de pago'],['precios','Cambio de precios'],['traslados','Traslados realizados'],['kardex','Kardex general'],['vencer','Próximos a vencer'],['sugerido','Sugerido de compra'],['margen','Alertas de margen']];
let infSel='resumen';
V.informes=async()=>{
  const GR={Facturación:['resumen','dia','articulo','categoria','cajero','vendedor','medios','hora','iva','ventas','utilidad'],Compras:['compras','sugerido'],Inventario:['inventario','ajustes','kardex','traslados','vencer'],Precios:['precios','margen']};
  let grp=Object.keys(GR).find(g=>GR[g].includes(infSel))||'Facturación';
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#avx"/></svg><h1>Informes</h1></div><div class="inf"><div class="tree"><b>INFORMES</b>${Object.keys(GR).map(g=>`<button data-g="${g}" class="${g===grp?'on':''}">${g}</button>`).join('')}</div>
  <div><div class="bots" id="bots"></div><div class="card gap"><div class="row"><label>Desde<input id="iD" type="date" value="${hoy()}"></label><label>Hasta<input id="iH" type="date" value="${hoy()}"></label><label>Sede<select id="iB"><option value="">Todas</option>${bodegas.map(b=>`<option value="${b.id}" ${b.id===bodega?'selected':''}>${esc(b.nombre)}</option>`).join('')}</select></label><button class="btn p" id="iG">Consultar</button><button class="btn" id="iX">Exportar a Excel</button></div></div><div id="iR" class="gap"></div></div></div>`;
  const pintaB=()=>{const bs=$('#bots');bs.dataset.t=grp.toUpperCase();let n=0;Object.entries(GR).forEach(([g,l])=>l.forEach(k=>{n++;if(g===grp)bs.insertAdjacentHTML('beforeend',`<button data-t="${k}" class="${k===infSel?'on':''}">${n}. ${INF.find(x=>x[0]===k)[1]}</button>`)}));
    bs.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{infSel=b.dataset.t;bs.querySelectorAll('[data-t]').forEach(x=>x.classList.toggle('on',x===b));$('#iG').click()})};
  main.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{grp=b.dataset.g;main.querySelectorAll('[data-g]').forEach(x=>x.classList.toggle('on',x===b));$('#bots').innerHTML='';pintaB()});pintaB();
  let filas=[];
  const tabla=(cab,rows,num=[])=>{filas=[cab,...rows];return `<div class="card scroll"><table><thead><tr>${cab.map((c,i)=>`<th class="${num.includes(i)?'r':''}">${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td class="${num.includes(i)?'num':''}">${num.includes(i)&&typeof c==='number'?money(c):esc(c)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${cab.length}" class="muted">Sin datos en el periodo.</td></tr>`}</tbody></table></div>`};
  const barras=(rows)=>{const m=Math.max(1,...rows.map(r=>r[1]));return `<div class="card">${rows.map(([n,v,x])=>`<div style="margin:6px 0"><div style="display:flex;justify-content:space-between;gap:8px"><span>${esc(n)} <span class="muted">${esc(x??'')}</span></span><b class="num">${money(v)}</b></div><div style="height:6px;background:var(--line);border-radius:3px"><div style="height:6px;width:${v/m*100}%;background:var(--acc);border-radius:3px"></div></div></div>`).join('')||'<p class="muted">Sin datos.</p>'}</div>`};
  async function todas(q){let all=[],i=0;for(;;){const {data,error}=await q().range(i,i+999);if(error)throw error;all=all.concat(data);if(data.length<1000)break;i+=1000}return all}
  $('#iG').onclick=async()=>{const d=new Date($('#iD').value+'T00:00').toISOString(),h=new Date($('#iH').value+'T23:59:59').toISOString(),b=+$('#iB').value||null;$('#iR').innerHTML='<p class="muted">Calculando…</p>';
    const ventas=()=>{let q=sb.from('ventas').select('id,consecutivo,fecha,total,subtotal,iva,descuento,forma_pago,bodega_id,cajero,estado,vendedor_id,venta_pagos(medio,valor),venta_items(producto_id,nombre,cantidad,precio,costo,iva)').gte('fecha',d).lte('fecha',h).order('id');if(b)q=q.eq('bodega_id',b);return q};
    const vsAll=['resumen','dia','articulo','categoria','cajero','hora','iva','ventas','utilidad','vendedor','medios','sugerido'].includes(infSel)?await todas(ventas):[];const vs=vsAll.filter(v=>v.estado==='activa');
    const items=vs.flatMap(v=>v.venta_items.map(i=>({...i,v})));const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
    const agrupa=(arr,k,f)=>{const m={};arr.forEach(x=>{const kk=k(x);m[kk]=(m[kk]||0)+f(x)});return Object.entries(m)};
    let h2='';
    if(infSel==='resumen'){const tot=sum(vs,v=>+v.total),costo=sum(items,i=>i.cantidad*(i.costo||0)*(1+i.iva/100));const {data:cs}=await (b?sb.from('compras').select('total').eq('estado','generada').eq('bodega_id',b):sb.from('compras').select('total').eq('estado','generada')).gte('generado',d).lte('generado',h);
      h2=`<div class="row" style="align-items:stretch">${[['Ventas',money(tot)],['Facturas',vs.length],['Ticket promedio',money(vs.length?tot/vs.length:0)],['Utilidad aprox.',money(tot-costo)],['Compras',money(sum(cs||[],c=>+c.total))],['Anuladas',vsAll.length-vs.length]].map(([k,v])=>`<div class="card kpi"><span class="muted">${k}</span><b>${v}</b></div>`).join('')}</div><div class="row gap" style="align-items:start"><div style="flex:2 1 340px"><h2>Más vendidos</h2>${barras(agrupa(items,i=>i.nombre,i=>i.cantidad*i.precio).sort((a,b)=>b[1]-a[1]).slice(0,15))}</div><div style="flex:1 1 260px"><h2>Formas de pago</h2>${barras(agrupa(vs,v=>v.forma_pago,v=>+v.total).sort((a,b)=>b[1]-a[1]))}</div></div>`;
      filas=[['concepto','valor'],['ventas',tot],['facturas',vs.length],['utilidad',tot-costo]]}
    if(infSel==='dia'){const r=agrupa(vs,v=>iso(new Date(v.fecha)),v=>+v.total).sort();h2=tabla(['Día','Ventas','Facturas'],r.map(([k,v])=>[k,v,vs.filter(x=>iso(new Date(x.fecha))===k).length+'']),[1])}
    if(infSel==='hora'){const r=agrupa(vs,v=>String(new Date(v.fecha).getHours()).padStart(2,'0')+':00',v=>+v.total).sort();h2=barras(r.map(([k,v])=>[k,v]));filas=[['hora','ventas'],...r]}
    if(infSel==='articulo'){const m={};items.forEach(i=>{const a=m[i.producto_id]||(m[i.producto_id]={n:i.nombre,q:0,t:0,c:0});a.q+= +i.cantidad;a.t+=i.cantidad*i.precio;a.c+=i.cantidad*(i.costo||0)*(1+i.iva/100)});h2=tabla(['Artículo','Cantidad','Ventas','Costo','Utilidad'],Object.values(m).sort((a,b)=>b.t-a.t).map(a=>[a.n,String(Math.round(a.q*1000)/1000),a.t,a.c,a.t-a.c]),[1,2,3,4])}
    if(infSel==='categoria'){const r=agrupa(items,i=>cats.find(c=>c.id===cat.prods.get(i.producto_id)?.categoria_id)?.nombre||'Sin categoría',i=>i.cantidad*i.precio).sort((a,b)=>b[1]-a[1]);h2=barras(r);filas=[['categoria','ventas'],...r]}
    if(infSel==='cajero'){const {data:us}=await sb.from('perfiles').select('id,nombre');const r=agrupa(vs,v=>us?.find(u=>u.id===v.cajero)?.nombre||'—',v=>+v.total).sort((a,b)=>b[1]-a[1]);h2=barras(r);filas=[['cajero','ventas'],...r]}
    if(infSel==='iva'){const r=[0,5,19].map(t=>{const it=items.filter(i=>+i.iva===t),tot=sum(it,i=>i.cantidad*i.precio),base=tot/(1+t/100);return [t?'IVA '+t+'%':'Excluido',base,tot-base,tot]});h2=tabla(['Tarifa','Base','IVA','Total'],r,[1,2,3])}
    if(infSel==='ventas'){h2=tabla(['No.','Fecha','Sede','Forma de pago','Total','Estado'],vsAll.map(v=>[v.consecutivo,fecha(v.fecha),bnom(v.bodega_id),v.forma_pago,+v.total,v.estado]),[4]);
      h2+='<p class="muted">Clic en una factura para verla, reimprimirla o anularla.</p>';setTimeout(()=>$('#iR tbody').onclick=async e=>{const tr=e.target.closest('tr');if(!tr)return;const v=vsAll[tr.rowIndex-1];const {data}=await sb.from('ventas').select('*,venta_items(*)').eq('id',v.id).single();verVenta(data)})}
    if(infSel==='utilidad'){const tot=sum(items,i=>i.cantidad*i.precio),costo=sum(items,i=>i.cantidad*(i.costo||0)*(1+i.iva/100));h2=tabla(['Concepto','Valor'],[['Ventas',tot],['Costo de lo vendido',costo],['Utilidad bruta',tot-costo],['Margen',tot?((tot-costo)/tot*100).toFixed(1)+'%':'—']],[1])}
    if(infSel==='compras'){const cs=await todas(()=>{let q=sb.from('compras').select('id,tipo,numero_factura,total,generado,bodega_id,terceros(nombre)').eq('estado','generada').gte('generado',d).lte('generado',h).order('id');if(b)q=q.eq('bodega_id',b);return q});
      h2=barras(agrupa(cs,c=>c.terceros?.nombre||'—',c=>+c.total).sort((a,b)=>b[1]-a[1]))+'<div class="gap"></div>'+tabla(['No.','Tipo','Factura','Proveedor','Sede','Fecha','Total'],cs.map(c=>[c.id,c.tipo,c.numero_factura||'',c.terceros?.nombre||'',bnom(c.bodega_id),fecha(c.generado),+c.total]),[6])}
    if(infSel==='inventario'){const ex=await todas(()=>{let q=sb.from('existencias').select('bodega_id,cantidad,productos(nombre,costo,iva,precios)');if(b)q=q.eq('bodega_id',b);return q});const r=agrupa(ex,x=>bnom(x.bodega_id),x=>Math.max(0,x.cantidad)*x.productos.costo*(1+x.productos.iva/100));
      h2=tabla(['Sede','Valor al costo','Valor a precio 1'],r.map(([k,v])=>[k,v,sum(ex.filter(x=>bnom(x.bodega_id)===k),x=>Math.max(0,x.cantidad)*x.productos.precios[0])]),[1,2])}
    if(infSel==='ajustes'){let q=sb.from('ajustes').select('*,productos(nombre)').gte('fecha',d).lte('fecha',h).order('id');if(b)q=q.eq('bodega_id',b);const {data:aj}=await q;h2=tabla(['Fecha','Sede','Artículo','Antes','Después','Diferencia','Motivo'],(aj||[]).map(a=>[fecha(a.fecha),bnom(a.bodega_id),a.productos?.nombre,String(+a.anterior),String(+a.nueva),String(a.nueva-a.anterior),a.motivo]))}
    if(infSel==='vendedor'){const vn=v=>vendedores.find(x=>x.id===v.vendedor_id)?.nombre||'Sin vendedor';const r=agrupa(vs,vn,v=>+v.total).sort((a,b)=>b[1]-a[1]);h2=barras(r)+'<div class="gap"></div>'+tabla(['Vendedor','Facturas','Ventas','Comisión'],r.map(([k,v])=>[k,vs.filter(x=>vn(x)===k).length+'',v,v*(+vendedores.find(x=>x.nombre===k)?.comision||0)/100]),[2,3])}
    if(infSel==='medios'){const pg=vs.flatMap(v=>v.venta_pagos?.length?v.venta_pagos:[{medio:v.forma_pago,valor:v.total}]);const r=agrupa(pg,p=>p.medio,p=>+p.valor).sort((a,b)=>b[1]-a[1]);h2=barras(r)+'<div class="gap"></div>'+tabla(['Medio de pago','Valor'],r,[1])}
    if(infSel==='precios'){const {data:ph}=await sb.from('precio_historial').select('*,productos(nombre)').gte('fecha',d).lte('fecha',h).order('id',{ascending:false}).limit(3000);
      h2=tabla(['Fecha','Artículo','Origen','Costo antes','Costo ahora','Precio 1 antes','Precio 1 ahora','Variación'],(ph||[]).map(x=>[fecha(x.fecha),x.productos?.nombre||'',x.origen||'',+x.costo_ant,+x.costo_nuevo,+(x.precios_ant?.[0]||0),+(x.precios_nuevos?.[0]||0),+x.precios_ant?.[0]?pct((x.precios_nuevos[0]-x.precios_ant[0])/x.precios_ant[0]*100):'']),[3,4,5,6])+'<button class="btn gap" id="iEt">Imprimir etiquetas de los cambios pendientes</button>';setTimeout(()=>$('#iEt')&&($('#iEt').onclick=()=>ir('etiquetas')))}
    if(infSel==='traslados'){const {data:tr}=await sb.from('traslado_docs').select('*,traslados(id)').gte('fecha',d).lte('fecha',h).order('id');const f=(tr||[]).filter(t=>!b||t.origen===b||t.destino===b);h2=tabla(['No.','Fecha','Origen','Destino','Artículos','Valor'],f.map(t=>[t.id+'',fecha(t.fecha),bnom(t.origen),bnom(t.destino),t.traslados.length+'',+t.valor]),[5])}
    if(infSel==='kardex'){let q=sb.from('movimientos').select('fecha,tipo,cantidad,referencia,bodega_id,productos(nombre)').gte('fecha',d).lte('fecha',h).order('id').limit(5000);if(b)q=q.eq('bodega_id',b);const {data:mv}=await q;h2=tabla(['Fecha','Sede','Artículo','Movimiento','Referencia','Cantidad'],(mv||[]).map(m=>[fecha(m.fecha),bnom(m.bodega_id),m.productos?.nombre||'',m.tipo,m.referencia||'',(+m.cantidad>0?'+':'')+(+m.cantidad)]))}
    if(infSel==='vencer'){const lim=iso(new Date(Date.now()+30*864e5));const ps=[...cat.prods.values()].filter(p=>p.vence&&p.vence<=lim).sort((x,y)=>x.vence.localeCompare(y.vence));const {data:ex}=ps.length?await sb.from('existencias').select('producto_id,cantidad,bodega_id').in('producto_id',ps.map(p=>p.id)):{data:[]};
      const st=id=>(ex||[]).filter(x=>x.producto_id===id&&(!b||x.bodega_id===b)).reduce((s,x)=>s+ +x.cantidad,0);h2=tabla(['Vence','Días','Artículo','Ubicación','Existencia','Valor al costo'],ps.map(p=>[p.vence,Math.round((new Date(p.vence)-new Date(hoy()))/864e5)+'',p.nombre,p.ubicacion||'',st(p.id)+'',st(p.id)*p.costo*(1+p.iva/100)]),[5])}
    if(infSel==='sugerido'){const dias=Math.max(1,Math.round((new Date(h)-new Date(d))/864e5));const vend={};items.forEach(i=>vend[i.producto_id]=(vend[i.producto_id]||0)+ +i.cantidad);
      const ex=await todas(()=>{let q=sb.from('existencias').select('producto_id,cantidad');if(b)q=q.eq('bodega_id',b);return q});const st={};ex.forEach(x=>st[x.producto_id]=(st[x.producto_id]||0)+ +x.cantidad);
      const r=[...cat.prods.values()].map(p=>{const rot=(vend[p.id]||0)/dias,s=st[p.id]||0,obj=Math.max(+p.stock_min||0,Math.ceil(rot*15)),mx=+p.stock_max||0;return {p,rot,s,sug:s>=obj?0:Math.max(0,Math.ceil((mx>obj?mx:obj)-s))}}).filter(x=>x.sug>0).sort((x,y)=>y.sug*y.p.costo-x.sug*x.p.costo);
      h2=`<p class="muted">Rotación con las ventas del ${$('#iD').value} al ${$('#iH').value} (${dias} días). Sugiere lo necesario para 15 días de venta o hasta el stock máximo, sin bajar del mínimo.</p>`+tabla(['Artículo','Vendido por día','Existencia','Mínimo','Sugerido','Embalajes','Costo aprox.'],r.map(x=>[x.p.nombre,(Math.round(x.rot*100)/100)+'',x.s+'',(+x.p.stock_min||0)+'',x.sug+'',x.p.embalaje_cant>1?Math.ceil(x.sug/x.p.embalaje_cant)+' '+(x.p.embalaje_unidad||'emb.'):'',x.sug*x.p.costo*(1+x.p.iva/100)]),[6])}
    if(infSel==='margen'){const r=[...cat.prods.values()].map(p=>{const cd=p.costo*(1+p.iva/100),pr=+p.precios?.[0]-(+p.ibua||0)-(+p.inc||0);return {p,cd,m:pr?(pr-cd)/pr*100:0}}).filter(x=>+x.p.precios?.[0]&&x.m<10).sort((x,y)=>x.m-y.m);
      h2=tabla(['Artículo','Costo + IVA','Precio 1','Margen'],r.map(x=>[x.p.nombre,x.cd,+x.p.precios[0],pct(x.m)]),[1,2])+'<p class="muted">Artículos con margen menor al 10% o vendidos por debajo del costo.</p>'}
    $('#iR').innerHTML=h2};
  $('#iX').onclick=()=>filas.length?csv('informe_'+infSel,filas):toast('Consulte primero');$('#iG').click();
};

/* ================= BANDEJA PRINCIPAL (administración) ================= */
V.bandeja=async()=>{
  const d=new Date(hoy()+'T00:00').toISOString();
  const [{data:vs},{data:bor},{data:ult},{data:tur}]=await Promise.all([sb.from('ventas').select('total,bodega_id').eq('estado','activa').gte('fecha',d),sb.from('compras').select('id,numero_factura,total,creado,terceros(nombre),bodegas(nombre)').eq('estado','borrador').order('id',{ascending:false}).limit(10),sb.from('compras').select('id,numero_factura,total,generado,terceros(nombre),bodegas(nombre)').eq('estado','generada').order('id',{ascending:false}).limit(10),sb.from('turnos').select('id,bodega_id,abierto,base').eq('estado','abierto')]);
  const porS={};(vs||[]).forEach(v=>porS[v.bodega_id]=(porS[v.bodega_id]||0)+ +v.total);const tot=Object.values(porS).reduce((a,b)=>a+b,0);
  main.innerHTML=`<div class="row" style="align-items:stretch;margin-bottom:14px"><div class="card kpi"><span class="muted">Ventas de hoy · todas las sedes</span><b>${money(tot)}</b></div><div class="card kpi"><span class="muted">Facturas de hoy</span><b>${(vs||[]).length}</b></div><div class="card kpi"><span class="muted">Cajas abiertas</span><b>${(tur||[]).length}</b></div><div class="card kpi"><span class="muted">Compras en borrador</span><b>${(bor||[]).length}</b></div><div class="card kpi"><span class="muted">Productos en catálogo</span><b>${cat.prods.size}</b></div></div>
  <div class="row" style="align-items:start"><div class="card" style="flex:1 1 300px"><h2>Ventas de hoy por sede</h2><table>${bodegas.filter(b=>b.activa).map(b=>`<tr><td>${esc(b.nombre)}</td><td>${(tur||[]).some(t=>t.bodega_id===b.id)?'<span class="tag ok">Caja abierta</span>':''}</td><td class="num">${money(porS[b.id]||0)}</td></tr>`).join('')}</table></div>
  <div class="card" style="flex:2 1 420px"><h2>Compras en borrador</h2><table><thead><tr><th>No.</th><th>Proveedor</th><th>Factura</th><th>Bodega</th><th class="r">Valor</th></tr></thead>${(bor||[]).map(c=>`<tr data-c="${c.id}" style="cursor:pointer"><td>${c.id}</td><td>${esc(c.terceros?.nombre)}</td><td>${esc(c.numero_factura||'')}</td><td>${esc(c.bodegas?.nombre)}</td><td class="num">${money(c.total)}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">No hay borradores.</td></tr>'}</table>
  <h2 class="gap">Últimas compras generadas</h2><table><thead><tr><th>No.</th><th>Proveedor</th><th>Factura</th><th>Bodega</th><th>Fecha</th><th class="r">Valor</th></tr></thead>${(ult||[]).map(c=>`<tr data-c="${c.id}" style="cursor:pointer"><td>${c.id}</td><td>${esc(c.terceros?.nombre)}</td><td>${esc(c.numero_factura||'')}</td><td>${esc(c.bodegas?.nombre)}</td><td>${fecha(c.generado)}</td><td class="num">${money(c.total)}</td></tr>`).join('')||'<tr><td colspan="6" class="muted">Sin compras.</td></tr>'}</table></div></div>`;
  main.querySelectorAll('[data-c]').forEach(r=>r.onclick=()=>{vista='compras';compra(+r.dataset.c)});
};
/* ================= CONSULTAR PRECIO (POS) ================= */
V.precios=async()=>{main.innerHTML=`<div class="card" style="max-width:640px"><h2>Consulta de precio</h2><label>Escanee o escriba el código<input id="qc" autocomplete="off"></label><div id="qr" class="gap"></div><button class="btn gap" id="qn">Buscar por nombre (F3)</button></div>`;
  const ver=p=>{$('#qr').innerHTML=p?`<div style="font-size:22px;font-weight:700">${esc(p.nombre)}</div>${[0,1,2,3,4,5].filter(i=>+p.precios[i]).map(i=>`<div>Precio ${i+1}: <b style="font-size:20px">${money(p.precios[i])}</b></div>`).join('')}${cat.promos.has(p.id)?`<div class="tag ok">Promoción: ${money(precioDe(p))}</div>`:''}`:'<p class="muted">No existe.</p>';$('#qc').value='';$('#qc').focus()};
  $('#qc').focus();$('#qc').onkeydown=async e=>{if(e.key==='Enter')ver(await porCodigo($('#qc').value))};$('#qn').onclick=()=>buscador(ver)};

/* ================= USUARIOS ================= */
V.usuarios=async()=>{if(!puede('admin'))return ir('caja');
  const {data}=await sb.from('perfiles').select('*').order('nombre');
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#avx"/></svg><h1>Usuarios</h1></div><p class="muted">Cada persona se registra en la pantalla de entrada con "Crear usuario". Aquí le da el permiso y la sede. <b>cajero</b>: vende, cierra turno, devoluciones, gastos, abonos. <b>compras</b>: además compras, productos, ajustes y promociones. <b>admin</b>: todo, incluso anular ventas, descuentos y cambiar precios en caja.</p><div class="card scroll"><table><thead><tr><th>Nombre</th><th>Permiso</th><th>Sede por defecto</th></tr></thead><tbody>${data.map(u=>`<tr><td>${esc(u.nombre)}</td><td><select data-r="${u.id}" ${u.id===yo.id?'disabled':''}>${['pendiente','cajero','compras','admin'].map(r=>`<option ${r===u.rol?'selected':''}>${r}</option>`).join('')}</select></td><td><select data-b="${u.id}"><option value="">—</option>${bodegas.map(b=>`<option value="${b.id}" ${b.id===u.bodega_id?'selected':''}>${esc(b.nombre)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`;
  main.querySelectorAll('[data-r]').forEach(s=>s.onchange=async()=>{const {error}=await sb.from('perfiles').update({rol:s.value}).eq('id',s.dataset.r);error?err(error):toast('Permiso actualizado')});
  main.querySelectorAll('[data-b]').forEach(s=>s.onchange=async()=>{const {error}=await sb.from('perfiles').update({bodega_id:+s.value||null}).eq('id',s.dataset.b);error?err(error):toast('Sede actualizada')});
};

/* ================= CONFIGURACIÓN ================= */
V.config=async()=>{if(!tiene('config'))return ir('caja');
  const campos=[['empresa','Nombre de la empresa'],['nit','NIT'],['regimen_txt','Texto junto al NIT (ej. Somos responsables del impuesto sobre las ventas - IVA)'],['direccion','Dirección'],['telefono','Teléfono'],['logo','Enlace (URL) de la imagen del logo'],['resolucion','Texto de resolución DIAN en el tiquete'],['pie','Mensaje al pie del tiquete'],['bascula_prefijo','Prefijo de códigos de báscula'],['bascula_modo','Báscula: el código trae "peso" o "precio"'],['fe_proveedor','Proveedor de facturación electrónica']];
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#avx"/></svg><h1>Configuración</h1></div><div class="card"><h2>Empresa y tiquete</h2><div class="row">${campos.map(([k,n])=>`<label style="flex:1 1 260px">${n}<input data-c="${k}" value="${esc(cfg[k]||'')}"></label>`).join('')}</div><button class="btn p gap" id="gc">Guardar</button>
  <p class="muted" style="font-size:13px">Facturación electrónica DIAN: se conecta con un proveedor autorizado (Siigo, Alegra, Facture, etc.) usando sus datos de acceso. Cuando lo contrate, escriba aquí el nombre y se activa el envío.</p></div>
  <div class="row gap" style="align-items:start"><div class="card" style="flex:1 1 320px"><h2>Sedes / bodegas</h2><table>${bodegas.map(b=>`<tr><td><input data-bn="${b.id}" value="${esc(b.nombre)}"></td><td><input data-bd="${b.id}" value="${esc(b.direccion||'')}" placeholder="Dirección"></td><td><input type="checkbox" data-ba="${b.id}" ${b.activa?'checked':''} style="width:auto;min-height:0" aria-label="Activa"></td></tr>`).join('')}</table><div class="row gap"><label style="flex:2"><input id="nb" placeholder="Nueva sede"></label><button class="btn" id="ab">Agregar</button></div><button class="btn p gap" id="gb">Guardar sedes</button></div>
  <div class="card" style="flex:1 1 280px"><h2>Categorías</h2><div style="max-height:300px;overflow:auto">${cats.map(c=>`<div class="muted">${esc(c.nombre)}</div>`).join('')}</div><div class="row gap"><label style="flex:2"><input id="nc" placeholder="Nueva categoría"></label><button class="btn" id="ac">Agregar</button></div></div></div>`;
  $('#gc').onclick=async()=>{const rows=[...main.querySelectorAll('[data-c]')].map(i=>({clave:i.dataset.c,valor:i.value}));const {error}=await sb.from('config').upsert(rows);if(error)return err(error);rows.forEach(r=>cfg[r.clave]=r.valor);toast('Guardado')};
  $('#ab').onclick=async()=>{const n=$('#nb').value.trim().toUpperCase();if(!n)return;const {data,error}=await sb.from('bodegas').insert({nombre:n}).select().single();if(error)return err(error);bodegas.push(data);V.config()};
  $('#gb').onclick=async()=>{for(const b of bodegas){const r={nombre:main.querySelector(`[data-bn="${b.id}"]`).value.toUpperCase(),direccion:main.querySelector(`[data-bd="${b.id}"]`).value,activa:main.querySelector(`[data-ba="${b.id}"]`).checked};const {error}=await sb.from('bodegas').update(r).eq('id',b.id);if(error)return err(error);Object.assign(b,r)}toast('Sedes guardadas')};
  $('#ac').onclick=async()=>{const n=$('#nc').value.trim().toUpperCase();if(!n)return;const {data,error}=await sb.from('categorias').insert({nombre:n}).select().single();if(error)return err(error);cats.push(data);cats.sort((a,b)=>a.nombre.localeCompare(b.nombre));V.config()};
};

/* ================= VYNTARA 2 · lo de Starlap y más ================= */
let medios=[],vendedores=[],cajas=[],tarifas=[],retenciones=[],pedidoActual=null,vendedorSel=store.get('avx_vend'),modoPedido=false,canal=null;
const cajaId=()=>+store.get('avx_caja')||null;
const num=v=>+String(v??'').replace(/[^\d.,-]/g,'').replace(/\./g,'').replace(',','.')||0;
const pct=n=>(Math.round(n*10)/10).toLocaleString('es-CO')+'%';
const medio=n=>medios.find(m=>m.nombre===n)||{};
const esCredito=n=>medio(n).tipo==='credito'||n==='Crédito';
async function cargarExtras(){
  $('#avatar')&&yo&&($('#avatar').textContent=String(yo.nombre||'?').trim().split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase());
  try{const [m,v,c,t,r]=await Promise.all([sb.from('medios_pago').select('*').eq('activo',true).order('orden'),sb.from('vendedores').select('*').order('nombre'),sb.from('cajas').select('*').order('numero'),sb.from('tarifas').select('*').order('porcentaje'),sb.from('retenciones').select('*').order('id')]);
    if(m.error)throw m.error;medios=m.data;vendedores=v.data||[];cajas=c.data||[];tarifas=t.data||[];retenciones=r.data||[];store.set('avx_extra',{medios,vendedores,cajas,tarifas,retenciones})}
  catch(e){const x=store.get('avx_extra');if(x)({medios,vendedores,cajas,tarifas,retenciones}=x)}
  if(!medios.length)medios=[{nombre:'Efectivo',tecla:'E',tipo:'efectivo',permite_cambio:true,visible:true},{nombre:'Tarjeta',tecla:'T',tipo:'otro',visible:true},{nombre:'Transferencia',tecla:'R',tipo:'otro',visible:true},{nombre:'Crédito',tecla:'C',tipo:'credito',visible:true}];
  if(!tarifas.some(t=>t.tipo==='iva'))tarifas=[{descripcion:'Excluido',tipo:'iva',porcentaje:0},{descripcion:'IVA 5%',tipo:'iva',porcentaje:5},{descripcion:'IVA 19%',tipo:'iva',porcentaje:19}];
  pintaPedidos()}

/* ---------- tiquete con pagos, IVA discriminado y resolución de la caja ---------- */
function imprimir(v){const b=bodegas.find(x=>x.id===bodega),cj=cajas.find(c=>c.id===cajaId());const t=$('#ticket');t.hidden=false;t.className='';
  const its=v.items||[],ivas={};its.forEach(i=>{const r=+i.iva||0,tt=i.cantidad*i.precio;ivas[r]=(ivas[r]||0)+tt});
  const disc=its.length&&v.total?'<hr>'+Object.entries(ivas).map(([r,tt])=>`${+r?'IVA '+r+'%':'Excluido'}: base ${money(tt/(1+r/100))} imp ${money(tt-tt/(1+r/100))}`).join('<br>'):'';
  const pg=v.pagos?v.pagos.map(p=>esc(p.medio)+' '+money(p.valor)).join('<br>')+(v.recibido?'<br>Recibido '+money(v.recibido)+'<br>Cambio '+money(v.cambio||0):''):(v.fp?esc(v.fp)+' '+money(v.recibido)+'<br>Cambio '+money(Math.max(0,v.recibido-v.total)):'');
  t.innerHTML=`<div style="text-align:center"><b>${esc(cfg.empresa)}</b><br>NIT ${esc(cfg.nit)}<br>${esc(b?.nombre)} ${esc(b?.direccion||'')}<br>${esc(v.titulo)}<br>${new Date().toLocaleString('es-CO')}${cj?'<br>Caja '+cj.numero:''}${v.cliente?'<br>Cliente: '+esc(v.cliente):''}</div><hr>${its.map(i=>`${i.cantidad} x ${esc(i.nombre)}<br><span style="float:right">${money(i.cantidad*i.precio)}</span><br>`).join('')}<hr>${v.descuento?'Descuento '+money(v.descuento)+'<br>':''}<b>TOTAL ${money(v.total)}</b><br>${pg}${disc}${v.vendedor?'<br>Vendedor: '+esc(v.vendedor):''}${v.extra||''}<br><br><div style="text-align:center">${esc(cj?.resolucion||cfg.resolucion||'')}<br>${esc(cfg.pie||'')}</div>`;
  try{window.print()}catch{}setTimeout(()=>t.hidden=true,600)}

/* ---------- apertura de turno eligiendo la caja de este equipo ---------- */
function abrirTurno(){const cs=cajas.filter(c=>c.activa&&(!c.bodega_id||c.bodega_id===bodega));
  modal(`<h2>Apertura de caja · ${esc(bnom(bodega))}</h2><p>Escriba la base (el dinero con el que inicia la caja) y presione Enter.</p><div class="row">${cs.length?`<label>Caja de este equipo<select id="cj">${cs.map(c=>`<option value="${c.id}" ${c.id===cajaId()?'selected':''}>Caja ${c.numero}${c.equipo?' · '+esc(c.equipo):''}${c.prefijo?' · '+esc(c.prefijo):''}</option>`).join('')}</select></label>`:''}<label>Base en efectivo<input id="base" type="number" value="0"></label></div><div class="row gap"><button class="btn p" id="ab">Abrir caja</button></div>`);
  $('#base').select();const go=async()=>{if($('#cj'))store.set('avx_caja',+$('#cj').value);const {data,error}=await sb.from('turnos').insert({bodega_id:bodega,base:+$('#base').value}).select().single();if(error)return err(/turno_abierto/.test(error.message)?'Ya tiene una caja abierta en otra sede: ciérrela primero':error);turno=data;store.set('avx_turno',data);cerrar();V.caja()};$('#ab').onclick=go;$('#base').onkeydown=e=>{if(e.key==='Enter')go()}}

/* ---------- cobro con pago mixto, teclas de medios de pago, vendedor y cupo ---------- */
function cobrar(){if(!carrito.length)return toast('No hay artículos');if(modoPedido)return guardarPedido();if(!turno&&enLinea())return abrirTurno();
  const bruto=carrito.reduce((s,i)=>s+i.cant*i.precio,0),vis=medios.filter(m=>m.visible!==false);
  const efeN=vis.find(m=>m.permite_cambio)?.nombre||vis[0].nombre;let pagos=[{medio:efeN,valor:Math.round(bruto)}],efeManual=false;if(pedidoActual?.tipo==='apartado'&&+pedidoActual.abonado>0){const a=Math.min(Math.round(bruto),+pedidoActual.abonado);pagos=[{medio:'Abono apartado',valor:a,fijo:true},{medio:efeN,valor:Math.max(0,Math.round(bruto)-a)}]}
  const ivaT=carrito.reduce((a,i)=>{const v=i.cant*i.precio;return a+v*(1-1/(1+i.p.iva/100))},0);
  modal(`<h2>Pago${pedidoActual?' · pedido #'+pedidoActual.consecutivo:''}</h2><div class="pg">
  <div class="pgT"><b>TOTAL: <span id="mt"></span></b><span>IVA <b>${money(ivaT)}</b></span></div>
  <div class="pgC"><span>Cliente (Ctrl+L):</span><b id="pcli">${esc(cliente?.nombre||'CONSUMIDOR FINAL')}</b><button class="btn s" id="pcb">Cambiar</button></div>
  <div class="pgP"><div class="pgPa"><label>Paga<input id="paga" inputmode="numeric" autocomplete="off"></label><small>Escriba el valor y oprima la letra del medio.<br>"+" pone el saldo.</small></div>
    <div class="pgM">${vis.map(m=>`<button data-m="${esc(m.nombre)}"><span>${esc(m.nombre)}</span>${m.tecla?`<kbd>${esc(m.tecla)}</kbd>`:''}</button>`).join('')}</div>
    <div class="pgL"><table><thead><tr><th class="r">Valor</th><th>Forma pago</th><th></th></tr></thead><tbody id="pl"></tbody></table>
      <div class="pgR"><div><small>Recibo</small><b id="rcb"></b></div><div><small>Saldo</small><b id="fal"></b></div><div><small>Cambio</small><b id="cmb"></b></div></div></div></div>
  <p class="muted" id="cr"></p>
  <div class="pgF"><label>Vendedor<select id="vd"><option value="">— sin vendedor —</option>${vendedores.filter(v=>v.activo).map(v=>`<option value="${v.id}" ${v.id==(pedidoActual?.vendedor_id||vendedorSel)?'selected':''}>${esc(v.nombre)}</option>`).join('')}</select></label><label style="max-width:150px">Descuento ($)<input id="dsc" inputmode="numeric" value="0"></label>
    <div class="pgB"><button class="btn" id="f10" title="Registra la venta sin imprimir">F10 Sin tiquete</button><button class="btn" id="fgr" title="Factura en hoja carta">F.Grande</button><button class="btn p" id="ok">F12 Factura</button></div></div></div>`);
  const dsc=$('#dsc'),tot=()=>Math.round(bruto-num(dsc.value)),suma=()=>pagos.reduce((s,p)=>s+p.valor,0);
  const ajusta=()=>{if(efeManual)return;const e=pagos.find(p=>p.medio===efeN);if(!e)return;e.valor=Math.max(0,tot()-pagos.filter(p=>p!==e).reduce((s,p)=>s+p.valor,0))};
  const upd=()=>{const t=tot(),s=suma(),efe=pagos.filter(p=>medio(p.medio).permite_cambio).reduce((a,p)=>a+p.valor,0);
    $('#mt').textContent=money(t);$('#rcb').textContent=money(s);$('#fal').textContent=money(Math.max(0,t-s));$('#cmb').textContent=money(Math.max(0,s-t));
    const cred=pagos.some(p=>esCredito(p.medio)&&p.valor>0);$('#cr').textContent=cred?(cliente?'A crédito de '+cliente.nombre:'Elija un cliente con F2 para vender a crédito'):(s-t>efe?'Solo el efectivo puede dar cambio':'')};
  const pinta=foco=>{$('#pl').innerHTML=pagos.map((p,i)=>`<tr><td><input data-i="${i}" inputmode="numeric" value="${p.valor}" class="pval" ${p.fijo?'readonly tabindex="-1"':''}></td><td>${esc(p.medio)}</td><td>${p.fijo?'':`<button class="btn s" data-x="${i}" aria-label="Quitar">✕</button>`}</td></tr>`).join('');
    const ins=[...$('#pl').querySelectorAll('[data-i]:not([readonly])')];
    ins.forEach(n=>{n.onfocus=()=>n.select();n.oninput=()=>{const p=pagos[n.dataset.i];p.valor=num(n.value);if(p.medio===efeN)efeManual=true;else{ajusta();const e=pagos.findIndex(x=>x.medio===efeN),ie=$('#pl').querySelector(`[data-i="${e}"]`);if(e>-1&&ie&&ie!==n)ie.value=pagos[e].valor}upd()}});
    $('#pl').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{pagos.splice(b.dataset.x,1);if(!pagos.some(p=>!p.fijo))pagos.push({medio:efeN,valor:0});efeManual=false;ajusta();pinta()});
    upd();(foco==='paga'?$('#paga'):ins[foco??ins.length-1]||$('#ok')).focus()};
  const agregaMedio=n=>{let p=pagos.find(x=>x.medio===n);if(!p){p={medio:n,valor:0};pagos.push(p)}const pg=num($('#paga').value);if(pg>0){$('#paga').value='';if(n===efeN){p.valor=pg;efeManual=true}else{p.valor+=pg;ajusta()}return pinta('paga')}if(n!==efeN){p.valor+=Math.max(0,tot()-suma()+(efeManual?0:(pagos.find(x=>x.medio===efeN)?.valor||0)));efeManual=false;ajusta()}pinta(pagos.indexOf(p))};
  $('#mBody').querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>agregaMedio(b.dataset.m));
  dsc.onfocus=()=>dsc.select();dsc.oninput=()=>{if(num(dsc.value)>0&&!tiene('descuentos')){dsc.value=0;toast('Su usuario no tiene permiso para dar descuentos')}ajusta();pinta(0)};
  $('#pcb').onclick=()=>elegirCliente(c=>{cliente=c;const x=$('#cli');if(x)x.textContent=c.nombre;setTimeout(cobrar,60)});
  const ok=async(modo='tiquete')=>{const t=tot(),ps=pagos.filter(p=>p.valor>0),s=ps.reduce((a,p)=>a+p.valor,0),cambio=s-t;if(s<t)return toast('Falta '+money(t-s));
    const ei=ps.findIndex(p=>medio(p.medio).permite_cambio);if(cambio>0&&(ei<0||ps[ei].valor<cambio))return toast('Solo el efectivo puede dar cambio');
    if(ps.some(p=>esCredito(p.medio))&&!cliente)return toast('Elija el cliente (F2)');
    const aplicados=ps.map((p,i)=>({medio:p.medio,valor:i===ei?p.valor-cambio:p.valor})).filter(p=>p.valor>0);
    const vend=+$('#vd').value||null;if(vend){vendedorSel=vend;store.set('avx_vend',vend)}$('#ok').disabled=true;
    const items=carrito.map(i=>({producto_id:i.p.id,nombre:i.p.nombre,cantidad:i.cant,precio:i.precio,iva:i.p.iva}));
    const p={bodega_id:bodega,items,forma_pago:aplicados.length>1?'Mixto':aplicados[0].medio,pagos:aplicados,recibido:s,descuento:num(dsc.value),cliente_id:cliente?.id||'',vendedor_id:vend||'',pedido_id:pedidoActual?.id||'',caja_id:cajaId()||'',client_uuid:uuid(),fecha:new Date().toISOString()};
    let res,pend=false;try{if(!enLinea())throw 0;const r=await sb.rpc('registrar_venta',{p});if(r.error){if(fallaRed(r.error))throw r.error;$('#ok').disabled=false;return err(r.error)}res=r.data}
    catch{p.offline=true;store.set('avx_cola',[...cola(),p]);pend=true;if(enLinea())probarRed();res={consecutivo:'P-'+cola().length};pintaNet()}
    const nro=res.numero?((res.prefijo?res.prefijo+' ':'')+res.numero):'#'+res.consecutivo;
    store.set('avx_ultf',nro);const vta={titulo:'Factura de venta '+nro+(pend?' (pendiente de subir)':''),nro,items,total:t,descuento:num(dsc.value),recibido:s,cambio,pagos:aplicados,cliente,vendedor:vendedores.find(v=>v.id===vend)?.nombre};
    if(modo==='tiquete')imprimir({...vta,cliente:cliente?.nombre});if(modo==='grande')setTimeout(()=>facturaGrande(vta),50);
    carrito=[];clearTimeout(guardaCart);store.set('avx_carrito',null);cliente=null;pedidoActual=null;cerrar();V.caja();toast(pend?'Sin internet: venta guardada, se sube sola':'Venta '+nro+' registrada'+(cambio>0?' · cambio '+money(cambio):''))};
  $('#ok').onclick=()=>ok('tiquete');$('#f10').onclick=()=>ok('nada');$('#fgr').onclick=()=>ok('grande');
  $('#mBody').onkeydown=e=>{if(e.key==='Enter'&&e.target.id==='paga'&&num($('#paga').value)>0){e.preventDefault();return agregaMedio(efeN)}
    if(e.key==='Enter'||e.key==='F12'){e.preventDefault();e.stopPropagation();return ok('tiquete')}if(e.key==='F10'){e.preventDefault();e.stopPropagation();return ok('nada')}
    if(e.ctrlKey&&e.key.toLowerCase()==='l'){e.preventDefault();e.stopPropagation();return $('#pcb').click()}
    if(e.key==='+'){e.preventDefault();const otros=pagos.filter(p=>efeManual||p.medio!==efeN).reduce((a,p)=>a+p.valor,0);$('#paga').value=Math.max(0,tot()-otros);$('#paga').focus();return}
    if(e.ctrlKey||e.altKey||e.key.length!==1)return;const m=vis.find(x=>(x.tecla||'').toLowerCase()===e.key.toLowerCase());if(m){e.preventDefault();agregaMedio(m.nombre)}};
  pinta('paga')}
/* factura en hoja carta (F.Grande) */
function facturaGrande(v){const b=bodegas.find(x=>x.id===bodega),cj=cajas.find(c=>c.id===cajaId());
  verHoja({titulo:'Factura '+v.nro,nombre:'factura_'+String(v.nro).replace(/\W+/g,'_'),email:v.cliente?.email||'',filas:[['codigo','cantidad','articulo','iva','v unitario','total'],...v.items.map(i=>[codDe(cat.prods.get(i.producto_id)),i.cantidad,i.nombre,i.iva,i.precio,i.cantidad*i.precio])],
    html:encabezado('Factura de venta '+esc(v.nro))+`<div class="hdat"><span><b>Fecha:</b> ${new Date().toLocaleString('es-CO')}</span><span><b>Caja:</b> ${esc(cj?.numero??'')} · ${esc(b?.nombre||'')}</span><span><b>Cliente:</b> ${esc(v.cliente?.nombre||'CONSUMIDOR FINAL')}</span><span><b>Nit/C.C.:</b> ${esc(v.cliente?.nit||'222222222222')}</span>${v.vendedor?`<span><b>Vendedor:</b> ${esc(v.vendedor)}</span>`:''}</div>`+
      htabla([{t:'Código',w:'15%'},{t:'Cant',n:1,w:'7%'},{t:'Artículo'},{t:'IVA',n:1,w:'6%'},{t:'V. Unitario',n:1,m:1,w:'13%'},{t:'Total',n:1,m:1,w:'13%'}],v.items.map(i=>[codDe(cat.prods.get(i.producto_id)),i.cantidad,i.nombre,i.iva+'%',i.precio,i.cantidad*i.precio]),`<tfoot>${v.descuento?`<tr><td colspan="4"></td><td class="r">Descuento</td><td class="r">${money(v.descuento)}</td></tr>`:''}<tr><td colspan="4"></td><td class="r"><b>TOTAL</b></td><td class="r"><b>${money(v.total)}</b></td></tr></tfoot>`)+
      `<p><b>Forma de pago:</b> ${v.pagos.map(p=>esc(p.medio)+' '+money(p.valor)).join(' · ')}${v.cambio>0?' · Cambio '+money(v.cambio):''}</p><p class="muted">${esc(cj?.resolucion||cfg.resolucion||'')}</p><p style="text-align:center">${esc(cfg.pie||'')}</p>`})}

/* ---------- pedidos: el vendedor arma el pedido y la caja lo factura ---------- */
async function guardarPedido(){if(!enLinea())return toast('Para enviar pedidos a caja se necesita internet');
  const total=Math.round(carrito.reduce((s,i)=>s+i.cant*i.precio,0));
  modal(`<h2>Enviar pedido a caja</h2><p style="font-size:22px">Total <b>${money(total)}</b> · ${carrito.length} artículo(s) · ${esc(cliente?.nombre||'CONSUMIDOR FINAL')}</p><div class="row"><label style="flex:2">Vendedor<select id="pv"><option value="">—</option>${vendedores.filter(v=>v.activo).map(v=>`<option value="${v.id}" ${v.id==vendedorSel?'selected':''}>${esc(v.nombre)}</option>`).join('')}</select></label><label style="flex:3">Nota para caja<input id="pn"></label></div><div class="row gap"><button class="btn p" id="pg">Guardar pedido (Enter)</button><button class="btn" id="px">Cancelar</button></div>`);
  $('#px').onclick=cerrar;const go=async()=>{const vend=+$('#pv').value||null;if(vend){vendedorSel=vend;store.set('avx_vend',vend)}$('#pg').disabled=true;
    const {data:pd,error}=await sb.from('pedidos').insert({bodega_id:bodega,cliente_id:cliente?.id||null,vendedor_id:vend,total,nota:$('#pn').value.trim()||null}).select().single();if(error){$('#pg').disabled=false;return err(error)}
    const {error:e2}=await sb.from('pedido_items').insert(carrito.map(i=>({pedido_id:pd.id,producto_id:i.p.id,nombre:i.p.nombre,cantidad:i.cant,precio:i.precio,iva:i.p.iva})));if(e2)return err(e2);
    imprimir({titulo:'PEDIDO #'+pd.consecutivo,items:carrito.map(i=>({cantidad:i.cant,nombre:i.p.nombre,precio:i.precio,iva:i.p.iva})),total,vendedor:vendedores.find(v=>v.id===vend)?.nombre,extra:'<br><b>Pague este pedido en caja</b>'});
    carrito=[];clearTimeout(guardaCart);store.set('avx_carrito',null);cliente=null;cerrar();V.caja();toast('Pedido #'+pd.consecutivo+' enviado a caja')};
  $('#pg').onclick=go;$('#pn').focus();$('#pn').onkeydown=e=>{if(e.key==='Enter')go()}}
async function cargarPedido(){if(carrito.length)return toast('Termine o borre la factura actual antes de cargar un pedido');
  const {data,error}=await sb.from('pedidos').select('*,pedido_items(*),terceros(id,nit,nombre),vendedores(nombre)').eq('estado','pendiente').eq('tipo','pedido').eq('bodega_id',bodega).order('id');if(error)return err(error);
  modal(`<h2>Pedidos por facturar · ${esc(bnom(bodega))}</h2>${data.length?`<div class="scroll"><table><thead><tr><th>No.</th><th>Hora</th><th>Vendedor</th><th>Cliente</th><th>Nota</th><th class="r">Art.</th><th class="r">Valor</th></tr></thead><tbody id="pdl">${data.map((d,i)=>`<tr data-i="${i}" style="cursor:pointer"><td><b>#${d.consecutivo}</b></td><td>${fecha(d.fecha)}</td><td>${esc(d.vendedores?.nombre||'')}</td><td>${esc(d.terceros?.nombre||'CONSUMIDOR FINAL')}</td><td>${esc(d.nota||'')}</td><td class="num">${d.pedido_items.length}</td><td class="num">${money(d.total)}</td></tr>`).join('')}</tbody></table></div><p class="muted">Clic en el pedido (o escriba su número y Enter) para pasarlo a la factura.</p><input id="pdn" inputmode="numeric" placeholder="Número de pedido">`:'<p class="muted">No hay pedidos pendientes.</p>'}`);
  const usar=d=>{if(!d)return toast('Ese pedido no está pendiente');carrito=d.pedido_items.map(it=>({p:cat.prods.get(it.producto_id)||{id:it.producto_id,nombre:it.nombre,iva:+it.iva,precios:[+it.precio],utilidad:[]},cant:+it.cantidad,precio:+it.precio,manual:true}));cliente=d.terceros;pedidoActual=d;modoPedido=false;cerrar();V.caja();toast('Pedido #'+d.consecutivo+' cargado: presione F12 para cobrar')};
  $('#pdl')&&($('#pdl').onclick=e=>{const tr=e.target.closest('tr');if(tr)usar(data[+tr.dataset.i])});
  $('#pdn')&&($('#pdn').focus(),$('#pdn').onkeydown=e=>{if(e.key==='Enter')usar(data.find(d=>d.consecutivo==+e.target.value))})}
async function pintaPedidos(){const s=$('#stP');if(!s||!yo)return;try{const {count}=await sb.from('pedidos').select('id',{count:'exact',head:true}).eq('estado','pendiente').eq('tipo','pedido').eq('bodega_id',bodega);s.textContent='Pedidos por facturar: '+(count||0)+' (Ctrl+P)';s.style.background=count?'#ffd54a':''}catch{}
  if(!canal&&sb.channel){canal=sb.channel('avx-pedidos').on('postgres_changes',{event:'*',schema:'public',table:'pedidos'},()=>pintaPedidos()).subscribe()}}
const cajaBase=V.caja;V.caja=async()=>{recuperaCart();await cajaBase();const e=main.querySelector('.empresa');if(e){if(modoPedido)e.insertAdjacentHTML('beforeend',' <span class="tag w" style="font-size:14px;vertical-align:middle">MODO PEDIDO · F12 envía el pedido a caja · F6 vuelve a facturar</span>');if(pedidoActual)e.insertAdjacentHTML('beforeend',` <span class="tag ok" style="font-size:14px;vertical-align:middle">Pedido #${pedidoActual.consecutivo}</span>`)}
  pintaStatus();main.querySelectorAll('.kb').forEach(b=>b.onclick=()=>{const k=b.dataset.key,c=k.startsWith('c:');$('#cod')?.focus();document.dispatchEvent(new KeyboardEvent('keydown',{key:c?k.slice(2):k,ctrlKey:c,bubbles:true}))});const st=$('#stM');if(st)st.textContent=modoPedido?'MODO PEDIDO':'VENTA';pintaPedidos()};
function pintaStatus(){const t=(id,v)=>{const x=$('#'+id);if(x)x.textContent=v};const cj=cajas.find(c=>c.id===cajaId());
  t('stE',(cfg.empresa||'VYNTARA').toUpperCase());t('stC','CAJA: '+(cj?.numero??'—')+(cj?.equipo?' · '+cj.equipo:''));t('stU','Última Fact: '+(store.get('avx_ultf')||'—'))}
$('#mSal')&&($('#mSal').onclick=()=>$('#salir').click());$('#mFull')&&($('#mFull').onclick=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()});
$('#mUlt')&&($('#mUlt').onclick=async()=>{if(vista!=='caja')await ir('caja');setTimeout(()=>{$('#cod')?.focus();document.dispatchEvent(new KeyboardEvent('keydown',{key:'t',ctrlKey:true,bubbles:true}))},300)});
document.addEventListener('keydown',e=>{if(MODO!=='pos'||!yo||!e.ctrlKey)return;const k=e.key.toLowerCase();if(k==='x'&&!getSelection().toString()&&!/INPUT|TEXTAREA/.test(document.activeElement?.tagName||'')||k==='x'&&document.activeElement?.id==='cod'){e.preventDefault();ir('turno')}if(k==='l'&&vista==='caja'&&$('#bcli')){e.preventDefault();$('#bcli').click()}});
const modoPed=()=>{modoPedido=!modoPedido;pedidoActual=null;ir('caja');toast(modoPedido?'Modo pedido: F12 envía el pedido a la caja':'Modo facturación')};
document.addEventListener('keydown',e=>{if(MODO!=='pos'||!yo)return;const k=e.key.toLowerCase();if(e.ctrlKey&&k==='m'){e.preventDefault();const n=$('#nav');if(n){n.classList.toggle('ver');store.set('avx_menu',n.classList.contains('ver'))}return}if(e.key==='F6'){e.preventDefault();modoPed()}if(e.ctrlKey&&k==='p'){e.preventDefault();if(vista!=='caja')ir('caja');cargarPedido()}});
$('#mPed')&&($('#mPed').onclick=()=>modoPed());$('#mCar')&&($('#mCar').onclick=()=>{if(vista!=='caja')ir('caja');cargarPedido()});

/* ================= ADMINISTRACIÓN ================= */
const tabsUI=(id,nombres)=>`<div class="tabs" id="${id}">${nombres.map((n,i)=>`<button type="button" class="btn s${i?'':' on'}" data-tab="${i}">${n}</button>`).join('')}</div>`;
const tabsOn=(id,cb)=>{const t=$('#'+id);t.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{t.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll(`[data-panel^="${id}-"]`).forEach(p=>p.hidden=p.dataset.panel!==id+'-'+b.dataset.tab);cb&&cb(+b.dataset.tab)})};
const precioCalc=(costo,iva,u,ibua,inc,aprox)=>{const v=costo*(1+iva/100)*(1+u/100)+(+ibua||0)+(+inc||0);return aprox?Math.ceil(v/100)*100:Math.ceil(v)};

/* ---------- ficha completa del artículo ---------- */
function editarProducto(p,despues,codigoInicial){
  p={nombre:'',iva:19,costo:0,utilidad:[20,0,0,0,0,0],precios:[0,0,0,0,0,0],categoria_id:null,unidad:'Und',stock_min:0,stock_max:0,activo:true,pesado_plu:'',codigos:codigoInicial?[{codigo:codigoInicial}]:[],ibua:0,inc:0,aproxima:true,tipo_costo:'antes',ubicacion:'',vence:null,auditable:false,embalaje_unidad:'',embalaje_cant:1,peso_kg:0,codigo_visual:'',...(p||{})};
  let cods=p.codigos.map(c=>c.codigo),comps=[],provs=[];const auto=!p.id||p.utilidad.some(u=>+u>0);const ivas=tarifas.filter(t=>t.tipo==='iva');
  if(!ivas.some(t=>+t.porcentaje==+p.iva))ivas.push({descripcion:'IVA '+p.iva+'%',porcentaje:+p.iva});
  modal(`<h2>${p.id?'Datos del artículo':'Artículo nuevo'}</h2>
  <div class="row" style="justify-content:space-between;align-items:center"><label class="chk"><input id="eA" type="checkbox" ${p.activo?'checked':''}> Activo</label><span class="muted" style="font-size:12px">${p.id?'Código interno '+p.id+(p.actualizado?' · modificado '+fecha(p.actualizado):''):''}</span></div>
  ${tabsUI('pt',['Datos básicos','Precios','Códigos de barra','Proveedores','Compuesto','Existencias','Historial','Avanzada'])}
  <div data-panel="pt-0"><div class="row"><label style="flex:1 1 100%">Artículo *<input id="eN" value="${esc(p.nombre)}"></label>
   <label>Categoría *<select id="eC"><option value="">—</option>${cats.map(c=>`<option value="${c.id}" ${c.id===p.categoria_id?'selected':''}>${esc(c.nombre)}</option>`).join('')}</select></label>
   <label>Impuesto *<select id="eI">${ivas.map(t=>`<option value="${+t.porcentaje}" ${+t.porcentaje==+p.iva?'selected':''}>${esc(t.descripcion)}</option>`).join('')}</select></label>
   <label>IBUA ($ por unidad)<input id="eIb" type="number" step="any" value="${+p.ibua}"></label><label>INC licores / consumo ($)<input id="eIn" type="number" step="any" value="${+p.inc}"></label></div>
   <div class="row gap"><label>Unidad de venta *<input id="eU" value="${esc(p.unidad)}" list="dlU"><datalist id="dlU">${['Und','Kg','Lb','Gr','Lt','Ml','Paquete','Caja','Bulto','Docena'].map(u=>`<option>${u}</option>`).join('')}</datalist></label>
   <label>Stock mínimo<input id="eS" type="number" step="any" value="${+p.stock_min}"></label><label>Stock máximo<input id="eSx" type="number" step="any" value="${+p.stock_max}"></label>
   <label>PLU báscula (pesados)<input id="eP" value="${esc(p.pesado_plu||'')}"></label><label>Peso en kg<input id="ePk" type="number" step="any" value="${+p.peso_kg}"></label></div></div>
  <div data-panel="pt-1" hidden><div class="row" style="align-items:center"><label class="chk"><input id="eAu" type="checkbox" ${auto?'checked':''}> Cálculo automático del precio (costo + impuesto + utilidad)</label><label class="chk"><input id="eAp" type="checkbox" ${p.aproxima?'checked':''}> Aproximar a la centena</label></div>
   <div class="row gap"><label>Tipo de costo<select id="eTc"><option value="antes" ${p.tipo_costo!=='despues'?'selected':''}>Antes de impuestos</option><option value="despues" ${p.tipo_costo==='despues'?'selected':''}>Después de impuestos</option></select></label><label>Costo antes de impuestos *<input id="eCo" type="number" step="any" value="${+p.costo}"></label><label>Costo después de impuestos<input id="eCd" type="number" step="any"></label></div>
   <table class="gap"><thead><tr><th>Lista</th><th>% Utilidad</th><th class="r">Precio de venta con impuestos</th><th class="r">Margen real</th></tr></thead><tbody>${[0,1,2,3,4,5].map(i=>`<tr><td>Precio ${i+1}</td><td><input class="eUt" type="number" step="any" value="${+p.utilidad[i]||0}" style="max-width:110px"></td><td class="num"><input class="ePr" type="number" step="any" value="${+p.precios[i]||0}" style="max-width:150px;text-align:right"></td><td class="num eMg"></td></tr>`).join('')}</tbody></table><p id="eWarn"></p></div>
  <div data-panel="pt-2" hidden><input id="eNc" placeholder="Escanee o escriba un código y Enter"><div id="eCs" class="gap"></div><p class="muted" style="font-size:13px">Marque el código que se imprime en etiquetas y tiquetes.</p></div>
  <div data-panel="pt-3" hidden><div class="row"><label style="flex:3">Proveedor (NIT o nombre)<input id="ePv" list="dlPv"><datalist id="dlPv"></datalist></label><button class="btn" id="ePa" type="button">Agregar</button></div><div id="ePl" class="gap"></div></div>
  <div data-panel="pt-4" hidden><p class="muted" style="margin-top:0">Para canastas, combos o paquetes: al vender este artículo se descuentan del inventario los componentes.</p><div class="row"><label style="flex:3">Código del componente<input id="eKc"></label><label>Cantidad<input id="eKq" type="number" step="any" value="1"></label><button class="btn" id="eKa" type="button">Agregar</button></div><div id="eKl" class="gap"></div></div>
  <div data-panel="pt-5" hidden><div id="eEx" class="muted">Cargando…</div></div>
  <div data-panel="pt-6" hidden><div id="eHi" class="muted">Cargando…</div></div>
  <div data-panel="pt-7" hidden><div class="row"><label>Embalaje (unidad de compra)<input id="eEu" value="${esc(p.embalaje_unidad||'')}" placeholder="Caja, paca, bulto"></label><label>Unidades por embalaje<input id="eEc" type="number" step="any" value="${+p.embalaje_cant||1}"></label><label>Ubicación en bodega / góndola<input id="eUb" value="${esc(p.ubicacion||'')}"></label><label>Fecha de vencimiento<input id="eVe" type="date" value="${p.vence||''}"></label></div><label class="chk gap"><input id="eAd" type="checkbox" ${p.auditable?'checked':''}> Artículo auditable (se revisa en cada conteo de inventario)</label></div>
  <div class="row gap"><button class="btn p" id="eG">Guardar</button><button class="btn" id="eX" type="button">Cancelar</button></div>`);
  tabsOn('pt',i=>{if(i===5)verEx();if(i===6)verHi()});
  const ivaV=()=>+$('#eI').value,aprox=()=>$('#eAp').checked,ib=()=>+$('#eIb').value||0,inc=()=>+$('#eIn').value||0;
  const calc=()=>{const c=+$('#eCo').value,iva=ivaV(),aut=$('#eAu').checked,cd=c*(1+iva/100);
    document.querySelectorAll('.eUt').forEach((u,i)=>{const pr=document.querySelectorAll('.ePr')[i];u.disabled=!aut;if(aut&&+u.value>0)pr.value=precioCalc(c,iva,+u.value,ib(),inc(),aprox());const v=+pr.value;document.querySelectorAll('.eMg')[i].innerHTML=v?(v-ib()-inc()<cd?'<span class="tag">Bajo costo</span>':pct((v-ib()-inc()-cd)/(v-ib()-inc())*100)):'—'});
    const p1=+document.querySelector('.ePr').value;$('#eWarn').innerHTML=p1&&p1-ib()-inc()<cd?'<span class="tag">El precio 1 está por debajo del costo con impuestos</span>':''};
  const sync=()=>{$('#eCd').value=Math.round($('#eCo').value*(1+ivaV()/100)*100)/100;calc()};sync();
  $('#eCo').oninput=sync;$('#eI').onchange=sync;$('#eIb').oninput=calc;$('#eIn').oninput=calc;$('#eAp').onchange=calc;$('#eAu').onchange=calc;
  $('#eCd').oninput=()=>{$('#eCo').value=Math.round($('#eCd').value/(1+ivaV()/100)*100)/100;calc()};
  document.querySelectorAll('.eUt').forEach(u=>u.oninput=calc);
  document.querySelectorAll('.ePr').forEach((x,i)=>x.oninput=()=>{const cd=+$('#eCo').value*(1+ivaV()/100);if(cd>0&&$('#eAu').checked)document.querySelectorAll('.eUt')[i].value=Math.round(((+x.value-ib()-inc())/cd-1)*1000)/10;const v=+x.value;document.querySelectorAll('.eMg')[i].innerHTML=v?(v-ib()-inc()<cd?'<span class="tag">Bajo costo</span>':pct((v-ib()-inc()-cd)/(v-ib()-inc())*100)):'—'});
  let visual=p.codigo_visual||cods[0]||'';
  const pc=()=>{$('#eCs').innerHTML=cods.map((c,i)=>`<div class="row" style="align-items:center;gap:8px;margin:4px 0"><label class="chk" style="flex:1"><input type="radio" name="cv" value="${esc(c)}" ${c===visual?'checked':''}> ${esc(c)}</label><button class="btn s" type="button" data-i="${i}">Quitar</button></div>`).join('')||'<p class="muted">Sin códigos.</p>';
    $('#eCs').querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{cods.splice(b.dataset.i,1);pc()});$('#eCs').querySelectorAll('[name=cv]').forEach(r=>r.onchange=()=>visual=r.value)};pc();
  $('#eNc').onkeydown=async e=>{if(e.key!=='Enter')return;e.preventDefault();const c=e.target.value.trim();if(!c)return;const x=await porCodigo(c);if(x&&x.id!==p.id)return toast('Ese código ya es de: '+x.nombre);if(!cods.includes(c))cods.push(c);if(!visual)visual=c;e.target.value='';pc()};
  const pk=()=>{$('#eKl').innerHTML=comps.length?`<table><thead><tr><th>Componente</th><th class="r">Cantidad</th><th></th></tr></thead>${comps.map((c,i)=>`<tr><td>${esc(c.nombre)}</td><td class="num">${c.cantidad}</td><td><button class="btn s" type="button" data-k="${i}">Quitar</button></td></tr>`).join('')}</table>`:'<p class="muted">No es un artículo compuesto.</p>';$('#eKl').querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{comps.splice(b.dataset.k,1);pk()})};
  const pp=()=>{$('#ePl').innerHTML=provs.length?`<table><thead><tr><th>NIT</th><th>Proveedor</th><th class="r">Último costo</th><th>Última compra</th></tr></thead>${provs.map(x=>`<tr><td>${esc(x.terceros?.nit||'')}</td><td>${esc(x.terceros?.nombre||'')}</td><td class="num">${x.ultimo_costo?money(x.ultimo_costo):'—'}</td><td>${x.ultima_compra?fecha(x.ultima_compra):'—'}</td></tr>`).join('')}</table>`:'<p class="muted">Sin proveedores. Se agregan solos al liquidar compras.</p>'};
  if(p.id){Promise.all([sb.from('producto_componentes').select('componente_id,cantidad,productos!producto_componentes_componente_id_fkey(nombre)').eq('kit_id',p.id),sb.from('producto_proveedor').select('*,terceros(nit,nombre)').eq('producto_id',p.id)]).then(([k,v])=>{comps=(k.data||[]).map(x=>({componente_id:x.componente_id,cantidad:+x.cantidad,nombre:x.productos?.nombre||''}));provs=v.data||[];pk();pp()})}else{pk();pp()}
  $('#eKa').onclick=async()=>{const x=await porCodigo($('#eKc').value);if(!x)return toast('Código no existe');if(x.id===p.id)return toast('No puede ser componente de sí mismo');comps.push({componente_id:x.id,cantidad:+$('#eKq').value||1,nombre:x.nombre});$('#eKc').value='';pk()};
  $('#eKc').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#eKa').click()}};
  $('#ePv').oninput=async e=>{const q=e.target.value.split(' - ')[0].trim().replace(/[,()%]/g,'');if(q.length<2)return;const {data}=await sb.from('terceros').select('id,nit,nombre').or(`nit.ilike.%${q}%,nombre.ilike.%${q}%`).limit(20);$('#dlPv').innerHTML=(data||[]).map(t=>`<option value="${esc(t.nit+' - '+t.nombre)}">`).join('');e.target._d=data};
  $('#ePa').onclick=async()=>{if(!p.id)return toast('Guarde primero el artículo');const t=($('#ePv')._d||[]).find(t=>t.nit+' - '+t.nombre===$('#ePv').value);if(!t)return toast('Elija un proveedor de la lista');const {error}=await sb.from('producto_proveedor').upsert({producto_id:p.id,tercero_id:t.id});if(error)return err(error);provs.push({terceros:t});$('#ePv').value='';pp()};
  const verEx=async()=>{if(!p.id)return $('#eEx').textContent='Guarde primero el artículo.';const {data}=await sb.from('existencias').select('bodega_id,cantidad').eq('producto_id',p.id);const m=Object.fromEntries((data||[]).map(x=>[x.bodega_id,+x.cantidad]));$('#eEx').outerHTML=`<table id="eEx"><thead><tr><th>Bodega</th><th class="r">Stock</th></tr></thead>${bodegas.map(b=>`<tr><td>${esc(b.nombre)}</td><td class="num">${m[b.id]<0?'<span class="tag">'+m[b.id]+'</span>':(m[b.id]||0)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="num"><b>${Object.values(m).reduce((a,b)=>a+b,0)}</b></td></tr></table>`};
  const verHi=async()=>{if(!p.id)return $('#eHi').textContent='Sin historial.';const {data}=await sb.from('precio_historial').select('*').eq('producto_id',p.id).order('id',{ascending:false}).limit(50);$('#eHi').outerHTML=`<div id="eHi" class="scroll">${data?.length?`<table><thead><tr><th>Fecha</th><th>Origen</th><th class="r">Costo</th><th class="r">Precio 1</th></tr></thead>${data.map(h=>`<tr><td>${fecha(h.fecha)}</td><td>${esc(h.origen||'')}</td><td class="num">${money(h.costo_ant)} → ${money(h.costo_nuevo)}</td><td class="num">${money(h.precios_ant?.[0])} → <b>${money(h.precios_nuevos?.[0])}</b></td></tr>`).join('')}</table>`:'<p class="muted">Sin cambios registrados.</p>'}</div>`};
  $('#eX').onclick=cerrar;(p.id?$('#eCo'):$('#eN')).focus();
  $('#eG').onclick=async()=>{const aut=$('#eAu').checked;const row={nombre:$('#eN').value.trim(),categoria_id:+$('#eC').value||null,iva:ivaV(),ibua:ib(),inc:inc(),unidad:$('#eU').value,stock_min:+$('#eS').value||0,stock_max:+$('#eSx').value||0,costo:+$('#eCo').value||0,
      utilidad:aut?[...document.querySelectorAll('.eUt')].map(u=>+u.value||0):[0,0,0,0,0,0],precios:[...document.querySelectorAll('.ePr')].map(x=>+x.value||0),aproxima:aprox(),tipo_costo:$('#eTc').value,activo:$('#eA').checked,pesado_plu:$('#eP').value.trim()||null,peso_kg:+$('#ePk').value||0,
      embalaje_unidad:$('#eEu').value.trim()||null,embalaje_cant:+$('#eEc').value||1,ubicacion:$('#eUb').value.trim()||null,vence:$('#eVe').value||null,auditable:$('#eAd').checked,codigo_visual:visual||null};
    if(!row.nombre)return toast('Falta el nombre');if(!row.categoria_id)return toast('Elija la categoría');if(!cods.length&&!row.pesado_plu)return toast('Agregue al menos un código (pestaña Códigos de barra)');
    let id=p.id;const r=id?await sb.from('productos').update(row).eq('id',id):await sb.from('productos').insert(row).select('id').single();if(r.error)return err(r.error);id=id||r.data.id;
    await sb.from('codigos').delete().eq('producto_id',id);if(cods.length){const c2=await sb.from('codigos').insert(cods.map(c=>({codigo:c,producto_id:id,principal:c===visual})));if(c2.error)return err(c2.error)}
    await sb.from('producto_componentes').delete().eq('kit_id',id);if(comps.length){const c3=await sb.from('producto_componentes').insert(comps.map(c=>({kit_id:id,componente_id:c.componente_id,cantidad:c.cantidad})));if(c3.error)return err(c3.error)}
    const {data:np}=await sb.from('productos').select(SELP).eq('id',id).single();cat.prods.set(id,np);cods.forEach(c=>cat.porCod.set(c,np));if(np.pesado_plu)cat.porPlu.set(String(+np.pesado_plu),np);
    cerrar();toast('Artículo guardado');despues&&despues(id)}}

/* ---------- pedidos (vista de administración, como la bandeja de Starlap) ---------- */
V.pedidos=async()=>{
  main.innerHTML=`<div class="card"><h2>Filtrar pedidos</h2><div class="row"><label style="flex:2">Vendedor asignado<select id="fv"><option value="">Todos</option>${vendedores.map(v=>`<option value="${v.id}">${esc(v.nombre)}</option>`).join('')}</select></label><label>Sede<select id="fb"><option value="">Todas</option>${bodegas.map(b=>`<option value="${b.id}">${esc(b.nombre)}</option>`).join('')}</select></label><label>Estado<select id="fe"><option value="">Todos</option><option value="pendiente">Pendiente</option><option value="facturado">Facturado</option><option value="anulado">Anulado</option></select></label><label>Desde<input id="fd" type="date" value="${hoy()}"></label><label>Hasta<input id="fh" type="date" value="${hoy()}"></label><button class="btn p" id="fg">Buscar</button></div></div>
  <div class="row gap" id="fk" style="align-items:stretch"></div><div class="card scroll gap"><table><thead><tr><th>No. pedido</th><th>Sede</th><th>NIT</th><th>Tercero</th><th>Fecha</th><th class="r">Valor</th><th>Vendedor</th><th>Estado</th></tr></thead><tbody id="fl"></tbody></table></div>`;
  const go=async()=>{let q=sb.from('pedidos').select('*,terceros(nit,nombre,email),vendedores(nombre),pedido_items(*),ventas(consecutivo,prefijo,numero)').gte('fecha',new Date($('#fd').value+'T00:00').toISOString()).lte('fecha',new Date($('#fh').value+'T23:59:59').toISOString()).order('id',{ascending:false}).limit(1000);
    if($('#fv').value)q=q.eq('vendedor_id',+$('#fv').value);if($('#fb').value)q=q.eq('bodega_id',+$('#fb').value);if($('#fe').value)q=q.eq('estado',$('#fe').value);const {data,error}=await q;if(error)return err(error);
    const st={pendiente:'w',facturado:'ok',anulado:''};
    $('#fk').innerHTML=[['Pedidos',data.length],['Valor',money(data.filter(d=>d.estado!=='anulado').reduce((s,d)=>s+ +d.total,0))],['Por facturar',data.filter(d=>d.estado==='pendiente').length],['Facturados',data.filter(d=>d.estado==='facturado').length]].map(([k,v])=>`<div class="card kpi"><span class="muted">${k}</span><b>${v}</b></div>`).join('');
    $('#fl').innerHTML=data.map((d,i)=>`<tr data-i="${i}" style="cursor:pointer"><td>${d.consecutivo}</td><td>${esc(bnom(d.bodega_id))}</td><td>${esc(d.terceros?.nit||'')}</td><td>${esc(d.terceros?.nombre||'CONSUMIDOR FINAL')}</td><td>${fecha(d.fecha)}</td><td class="num">${money(d.total)}</td><td>${esc(d.vendedores?.nombre||'')}</td><td><span class="tag ${st[d.estado]}">${d.estado}</span></td></tr>`).join('')||'<tr><td colspan="8" class="muted">Sin pedidos en ese rango.</td></tr>';
    $('#fl').onclick=e=>{const tr=e.target.closest('tr[data-i]');if(!tr)return;const d=data[+tr.dataset.i];
      modal(`<h2>Pedido #${d.consecutivo} · ${money(d.total)}</h2><p class="muted">${fecha(d.fecha)} · ${esc(d.vendedores?.nombre||'sin vendedor')} · ${esc(d.terceros?.nombre||'CONSUMIDOR FINAL')}${d.ventas?' · Factura '+esc((d.ventas.prefijo||'')+(d.ventas.numero||'#'+d.ventas.consecutivo)):''}${d.nota?'<br>Nota: '+esc(d.nota):''}</p><table><thead><tr><th>Artículo</th><th class="r">Cant</th><th class="r">Precio</th><th class="r">Total</th></tr></thead>${d.pedido_items.map(i=>`<tr><td>${esc(i.nombre)}</td><td class="num">${+i.cantidad}</td><td class="num">${money(i.precio)}</td><td class="num">${money(i.cantidad*i.precio)}</td></tr>`).join('')}</table><div class="row gap"><button class="btn" id="pi">Imprimir</button>${d.estado==='pendiente'?'<button class="btn" id="pa">Anular pedido</button>':''}</div>`);
      $('#pi').onclick=()=>imprimir({titulo:'PEDIDO #'+d.consecutivo,items:d.pedido_items,total:d.total,vendedor:d.vendedores?.nombre,cliente:d.terceros?.nombre});
      $('#pa')&&($('#pa').onclick=async()=>{const {error}=await sb.from('pedidos').update({estado:'anulado'}).eq('id',d.id).eq('estado','pendiente');if(error)return err(error);cerrar();toast('Pedido anulado');go()})}};
  $('#fg').onclick=go;go()};

/* ---------- traslados como documento numerado ---------- */
V.traslados=async()=>{
  const {data}=await sb.from('traslado_docs').select('*,traslados(cantidad,costo,productos(nombre))').order('id',{ascending:false}).limit(80);
  main.innerHTML=`<div class="card"><h2>Nuevo traslado</h2><div class="row"><label>Bodega origen<select id="tO">${bodegas.map(b=>`<option value="${b.id}" ${b.id===bodega?'selected':''}>${esc(b.nombre)}</option>`).join('')}</select></label><label>Bodega destino<select id="tD">${bodegas.map(b=>`<option value="${b.id}">${esc(b.nombre)}</option>`).join('')}</select></label><label style="flex:2">Nota<input id="tNt" placeholder="Motivo, quién lleva…"></label></div>
  <div class="row gap"><label style="flex:2">Código<input id="tC" autocomplete="off"></label><label>Cantidad<input id="tQ" type="number" step="any" value="1"></label><button class="btn" id="tA">Agregar</button><button class="btn" id="tB">Buscar nombre (F3)</button></div>
  <div class="scroll gap"><table><thead><tr><th>Artículo</th><th class="r">Cant</th><th class="r">Stock origen</th><th class="r">Valor al costo</th><th></th></tr></thead><tbody id="tL"></tbody></table></div><div class="row gap" style="justify-content:space-between"><b id="tV"></b><button class="btn p" id="tG">Generar traslado</button></div></div>
  <h2 class="gap">Traslados realizados</h2><div class="card scroll"><table><thead><tr><th>No. traslado</th><th>Fecha</th><th>Bodega origen</th><th>Bodega destino</th><th class="r">Artículos</th><th class="r">Valor</th><th>Nota</th></tr></thead><tbody id="tH">${(data||[]).map((t,i)=>`<tr data-i="${i}" style="cursor:pointer"><td>${t.id}</td><td>${fecha(t.fecha)}</td><td>${esc(bnom(t.origen))}</td><td>${esc(bnom(t.destino))}</td><td class="num">${t.traslados.length}</td><td class="num">${money(t.valor)}</td><td>${esc(t.nota||'')}</td></tr>`).join('')||'<tr><td colspan="7" class="muted">Sin traslados.</td></tr>'}</tbody></table></div>`;
  const lst=[];let p=null;const st={};
  const pinta=()=>{$('#tL').innerHTML=lst.map((x,i)=>`<tr><td>${esc(x.p.nombre)}</td><td class="num">${x.q}</td><td class="num">${st[x.p.id]??'…'}</td><td class="num">${money(x.q*x.p.costo*(1+x.p.iva/100))}</td><td><button class="btn s" data-i="${i}">✕</button></td></tr>`).join('');$('#tV').textContent='Valor: '+money(lst.reduce((s,x)=>s+x.q*x.p.costo*(1+x.p.iva/100),0))};
  const stock=async x=>{const {data}=await sb.from('existencias').select('cantidad').eq('producto_id',x.id).eq('bodega_id',+$('#tO').value).maybeSingle();st[x.id]=+(data?.cantidad||0);pinta()};
  $('#tL').onclick=e=>{const b=e.target.closest('[data-i]');if(b){lst.splice(b.dataset.i,1);pinta()}};
  const usar=x=>{p=x;$('#tC').value=x.nombre;$('#tQ').select();$('#tQ').focus()};
  $('#tC').focus();$('#tC').onkeydown=async e=>{if(e.key==='F3'){e.preventDefault();return buscador(usar)}if(e.key==='Enter'){const x=await porCodigo($('#tC').value);if(!x)return toast('Código no existe');usar(x)}};$('#tB').onclick=()=>buscador(usar);
  const add=()=>{if(!p)return toast('Escanee un código');const y=lst.find(z=>z.p.id===p.id);if(y)y.q+= +$('#tQ').value;else lst.push({p,q:+$('#tQ').value});stock(p);p=null;$('#tC').value='';$('#tQ').value=1;pinta();$('#tC').focus()};
  $('#tA').onclick=add;$('#tQ').onkeydown=e=>{if(e.key==='Enter')add()};$('#tO').onchange=()=>lst.forEach(x=>stock(x.p));
  $('#tG').onclick=async()=>{if(!lst.length)return toast('Lista vacía');if($('#tO').value===$('#tD').value)return toast('Elija bodegas distintas');$('#tG').disabled=true;
    const {data:r,error}=await sb.rpc('trasladar_doc',{p_origen:+$('#tO').value,p_destino:+$('#tD').value,p_items:lst.map(x=>({producto_id:x.p.id,cantidad:x.q})),p_nota:$('#tNt').value.trim()||null});if(error){$('#tG').disabled=false;return err(error)}
    toast('Traslado '+r.id+' generado');await V.traslados();const {data:td}=await sb.from('traslado_docs').select('*,traslados(producto_id,cantidad,costo,productos(nombre))').eq('id',r.id).single();if(td&&typeof hojaTraslado==='function')hojaTraslado(td)};
  $('#tH').onclick=e=>{const tr=e.target.closest('tr[data-i]');if(!tr)return;const t=data[+tr.dataset.i];modal(`<h2>Traslado ${t.id} · ${esc(bnom(t.origen))} → ${esc(bnom(t.destino))}</h2><p class="muted">${fecha(t.fecha)} ${esc(t.nota||'')}</p><table><thead><tr><th>Artículo</th><th class="r">Cant</th><th class="r">Costo</th></tr></thead>${t.traslados.map(x=>`<tr><td>${esc(x.productos?.nombre||'')}</td><td class="num">${+x.cantidad}</td><td class="num">${money(x.cantidad*(x.costo||0))}</td></tr>`).join('')}</table><button class="btn gap" id="tr">Reimprimir</button>`);
    $('#tr').onclick=()=>imprimir({titulo:'COPIA TRASLADO No. '+t.id,items:t.traslados.map(x=>({cantidad:x.cantidad,nombre:x.productos?.nombre,precio:x.costo||0})),total:t.valor,extra:'<br><br>Entrega: __________<br><br>Recibe: __________'})}};

/* ---------- terceros con datos DIAN, dígito de verificación y cupo de crédito ---------- */
const dv=nit=>{const w=[3,7,13,17,19,23,29,37,41,43,47,53,59,67,71],d=String(nit).replace(/\D/g,'').split('').reverse();if(!d.length)return '';const s=d.reduce((a,x,i)=>a+ +x*(w[i]||0),0)%11;return String(s>1?11-s:s)};
function formTercero(t,despues){t={tipo_doc:'CC',nit:'',dv:'',nombre:'',tipo_persona:'natural',tipo:'cliente',telefono:'',email:'',direccion:'',departamento:'',municipio:'',regimen:'',factura_electronica:false,cupo_credito:0,plazo_dias:30,...(t||{})};
  modal(`<h2>${t.id?'Editar '+esc(t.nombre):'Tercero nuevo'}</h2><div class="row"><label>Tipo de documento<select id="xTd">${['CC','NIT','CE','PP','TI','NIT extranjero','PEP'].map(x=>`<option ${x===t.tipo_doc?'selected':''}>${x}</option>`).join('')}</select></label><label style="flex:2">Número *<input id="xN" value="${esc(t.nit)}" ${t.id?'disabled':''}></label><label style="flex:0 1 70px">DV<input id="xDv" value="${esc(t.dv||'')}"></label><label>Tipo de persona<select id="xTp"><option value="natural" ${t.tipo_persona==='natural'?'selected':''}>Natural</option><option value="juridica" ${t.tipo_persona==='juridica'?'selected':''}>Jurídica</option></select></label></div>
  <div class="row gap"><label style="flex:3">Nombre o razón social *<input id="xO" value="${esc(t.nombre)}"></label><label>Es<select id="xT">${['cliente','proveedor','ambos'].map(x=>`<option ${x===t.tipo?'selected':''}>${x}</option>`).join('')}</select></label></div>
  <div class="row gap"><label>Teléfono<input id="xTe" value="${esc(t.telefono||'')}"></label><label style="flex:2">Correo (para factura electrónica)<input id="xE" type="email" value="${esc(t.email||'')}"></label><label style="flex:2">Dirección<input id="xDi" value="${esc(t.direccion||'')}"></label></div>
  <div class="row gap"><label>Departamento<input id="xDe" value="${esc(t.departamento||'')}"></label><label>Municipio<input id="xMu" value="${esc(t.municipio||'')}"></label><label>Régimen<select id="xRe">${['','No responsable de IVA','Responsable de IVA','Régimen simple','Gran contribuyente'].map(x=>`<option ${x===t.regimen?'selected':''}>${x}</option>`).join('')}</select></label></div>
  <div class="row gap"><label>Cupo de crédito ($, 0 = sin límite)<input id="xCu" type="number" value="${+t.cupo_credito}"></label><label>Plazo (días)<input id="xPl" type="number" value="${+t.plazo_dias}"></label><label class="chk" style="align-self:center"><input id="xFe" type="checkbox" ${t.factura_electronica?'checked':''}> Pide factura electrónica</label></div>
  <button class="btn p gap" id="xG">Guardar</button>`);
  const cdv=()=>{if($('#xTd').value==='NIT')$('#xDv').value=dv($('#xN').value)};$('#xN').oninput=cdv;$('#xTd').onchange=()=>{cdv();$('#xTp').value=$('#xTd').value==='NIT'?'juridica':'natural'};
  $('#xG').onclick=async()=>{const r={tipo_doc:$('#xTd').value,dv:$('#xDv').value||null,tipo_persona:$('#xTp').value,nombre:$('#xO').value.trim().toUpperCase(),tipo:$('#xT').value,telefono:$('#xTe').value,email:$('#xE').value.trim()||null,direccion:$('#xDi').value,departamento:$('#xDe').value.trim().toUpperCase()||null,municipio:$('#xMu').value.trim().toUpperCase()||null,regimen:$('#xRe').value||null,factura_electronica:$('#xFe').checked,cupo_credito:+$('#xCu').value||0,plazo_dias:+$('#xPl').value||0};
    if(!t.id)r.nit=$('#xN').value.replace(/[^\dA-Za-z]/g,'');if(!t.id&&!r.nit||!r.nombre)return toast('Número y nombre son obligatorios');if(r.factura_electronica&&!r.email)return toast('Para factura electrónica escriba el correo');
    const q=t.id?sb.from('terceros').update(r).eq('id',t.id).select().single():sb.from('terceros').insert(r).select().single();const {data,error}=await q;if(error)return err(/duplicate/.test(error.message)?'Ese número ya existe':error);cerrar();toast('Guardado');despues&&despues(data)}}
V.terceros=async()=>{
  const {data}=await sb.from('terceros').select('*').order('nombre').limit(5000);
  main.innerHTML=`<div class="row" style="margin-bottom:12px"><label style="flex:3"><input id="tq" placeholder="Buscar por nombre o NIT"></label><label><select id="tf"><option value="">Todos</option><option value="cliente">Clientes</option><option value="proveedor">Proveedores</option><option value="fe">Piden factura electrónica</option></select></label><button class="btn p" id="tn">Nuevo tercero</button></div>
  <div class="card scroll"><table><thead><tr><th>Nombre</th><th>NIT</th><th>Tipo persona</th><th>Es</th><th>Municipio</th><th>E-mail</th><th>Dirección</th><th class="r">Cupo</th></tr></thead><tbody id="tl"></tbody></table></div>`;
  const pinta=()=>{const q=$('#tq').value.toLowerCase(),f=$('#tf').value;$('#tl').innerHTML=data.filter(t=>(t.nit+t.nombre).toLowerCase().includes(q)&&(!f||(f==='fe'?t.factura_electronica:t.tipo===f||t.tipo==='ambos'))).slice(0,400).map(t=>`<tr data-e="${t.id}" style="cursor:pointer"><td>${esc(t.nombre)}</td><td>${esc(t.nit)}${t.dv?'-'+esc(t.dv):''}</td><td>${esc(t.tipo_persona||'')}</td><td>${esc(t.tipo)}</td><td>${esc(t.municipio||'')}</td><td>${esc(t.email||'')}</td><td>${esc(t.direccion||'')}</td><td class="num">${+t.cupo_credito?money(t.cupo_credito):'—'}</td></tr>`).join('')||'<tr><td colspan="8" class="muted">Sin registros.</td></tr>';
    $('#tl').querySelectorAll('[data-e]').forEach(r=>r.onclick=()=>formTercero(data.find(x=>x.id==r.dataset.e),()=>V.terceros()))};
  $('#tq').oninput=pinta;$('#tf').onchange=pinta;pinta();$('#tn').onclick=()=>formTercero(null,()=>V.terceros())};

/* ---------- cartera con cupo y pagos mixtos ---------- */
V.cartera=async()=>{
  const {data}=await sb.from('cartera').select('*').order('nombre');const ds=(data||[]).map(c=>({...c,saldo:c.debe-c.abonado})).filter(c=>c.debe>0||c.abonado>0);
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#avx"/></svg><h1>Cartera de clientes</h1></div><div class="row" style="align-items:stretch;margin-bottom:12px"><div class="card kpi"><span class="muted">Total por cobrar</span><b>${money(ds.reduce((s,c)=>s+Math.max(0,c.saldo),0))}</b></div><div class="card kpi"><span class="muted">Clientes con saldo</span><b>${ds.filter(c=>c.saldo>0).length}</b></div><div class="card kpi"><span class="muted">Sobre el cupo</span><b>${ds.filter(c=>+c.cupo_credito&&c.saldo>c.cupo_credito).length}</b></div></div>
  <div class="card scroll"><table><thead><tr><th>NIT</th><th>Cliente</th><th>Teléfono</th><th class="r">Cupo</th><th class="r">Fiado</th><th class="r">Abonado</th><th class="r">Saldo</th><th></th></tr></thead><tbody>${ds.map(c=>`<tr><td>${esc(c.nit)}</td><td>${esc(c.nombre)}</td><td>${esc(c.telefono||'')}${c.telefono?` <a href="https://wa.me/57${esc(String(c.telefono).replace(/\D/g,'').slice(-10))}?text=${encodeURIComponent('Hola '+c.nombre+', le recordamos su saldo pendiente de '+money(c.saldo)+' con '+(cfg.empresa||'nosotros')+'.')}" target="_blank" rel="noopener">WhatsApp</a>`:''}</td><td class="num">${+c.cupo_credito?money(c.cupo_credito):'—'}</td><td class="num">${money(c.debe)}</td><td class="num">${money(c.abonado)}</td><td class="num"><b>${money(c.saldo)}</b>${+c.cupo_credito&&c.saldo>c.cupo_credito?' <span class="tag">Sobre cupo</span>':''}</td><td><button class="btn s" data-a="${c.cliente_id}">Abonar</button> <button class="btn s" data-h="${c.cliente_id}">Historial</button></td></tr>`).join('')||'<tr><td colspan="8" class="muted">Nadie debe. Las ventas pagadas con Crédito aparecen aquí.</td></tr>'}</tbody></table></div>`;
  main.querySelectorAll('[data-a]').forEach(b=>b.onclick=async()=>{const c=ds.find(x=>x.cliente_id==b.dataset.a);const t=await miTurno();
    modal(`<h2>Abono de ${esc(c.nombre)}</h2><p>Saldo: <b>${money(c.saldo)}</b></p><div class="row"><label>Valor<input id="av" type="number" value="${Math.round(c.saldo)}"></label><label>Forma de pago<select id="af">${medios.filter(m=>!esCredito(m.nombre)).map(m=>`<option>${esc(m.nombre)}</option>`).join('')}</select></label></div><button class="btn p gap" id="ag">Registrar abono</button>`);
    $('#ag').onclick=async()=>{const v=+$('#av').value;if(!v)return;const {error}=await sb.from('abonos').insert({cliente_id:c.cliente_id,valor:v,forma_pago:$('#af').value,bodega_id:bodega,turno_id:t?.id||null});if(error)return err(error);imprimir({titulo:'RECIBO DE ABONO',items:[],total:v,extra:`<br>Cliente ${esc(c.nombre)}<br>Saldo anterior ${money(c.saldo)}<br>Nuevo saldo ${money(c.saldo-v)}`});cerrar();V.cartera()}});
  main.querySelectorAll('[data-h]').forEach(b=>b.onclick=async()=>{const id=+b.dataset.h;const [{data:vs},{data:ab}]=await Promise.all([sb.from('ventas').select('consecutivo,prefijo,numero,fecha,total,forma_pago,venta_pagos(medio,valor)').eq('cliente_id',id).eq('estado','activa'),sb.from('abonos').select('fecha,valor,forma_pago').eq('cliente_id',id)]);
    const cargo=v=>v.venta_pagos?.length?v.venta_pagos.filter(p=>esCredito(p.medio)).reduce((s,p)=>s+ +p.valor,0):(esCredito(v.forma_pago)?+v.total:0);
    const mov=[...vs.filter(v=>cargo(v)>0).map(v=>({f:v.fecha,d:'Venta '+(v.numero?(v.prefijo||'')+v.numero:'#'+v.consecutivo),c:cargo(v),a:0})),...ab.map(a=>({f:a.fecha,d:'Abono '+a.forma_pago,c:0,a:+a.valor}))].sort((a,b)=>a.f.localeCompare(b.f));let s=0;
    modal(`<h2>Historial</h2><table><thead><tr><th>Fecha</th><th>Detalle</th><th class="r">Cargo</th><th class="r">Abono</th><th class="r">Saldo</th></tr></thead>${mov.map(m=>{s+=m.c-m.a;return `<tr><td>${fecha(m.f)}</td><td>${esc(m.d)}</td><td class="num">${m.c?money(m.c):''}</td><td class="num">${m.a?money(m.a):''}</td><td class="num">${money(s)}</td></tr>`}).join('')}</table>`)})};

/* ---------- parámetros: vendedores, medios de pago, cajas/resoluciones, impuestos y retenciones ---------- */
async function crud(box,tabla,campos,orden='id',despues){const {data,error}=await sb.from(tabla).select('*').order(orden);if(error)return box.innerHTML='<p class="tag">'+esc(error.message)+'</p>';
  const inp=(c,v,id)=>c.t==='bool'?`<input type="checkbox" data-f="${c.k}" ${v?'checked':''} style="width:auto;min-height:0">`:c.t==='sel'?`<select data-f="${c.k}">${c.o.map(o=>`<option value="${o[0]}" ${String(o[0])===String(v??'')?'selected':''}>${esc(o[1])}</option>`).join('')}</select>`:`<input data-f="${c.k}" type="${c.t||'text'}" ${c.t==='number'?'step="any"':''} value="${esc(v??'')}" style="${c.w?'min-width:'+c.w+'px':''}">`;
  box.innerHTML=`<div class="scroll"><table><thead><tr>${campos.map(c=>`<th>${c.n}</th>`).join('')}<th></th></tr></thead><tbody>${[...data,{}].map(r=>`<tr data-id="${r.id||''}">${campos.map(c=>`<td>${inp(c,r.id?r[c.k]:c.d)}</td>`).join('')}<td><button class="btn s ${r.id?'':'p'}" data-g>${r.id?'Guardar':'Agregar'}</button></td></tr>`).join('')}</tbody></table></div>`;
  box.querySelectorAll('[data-g]').forEach(b=>b.onclick=async()=>{const tr=b.closest('tr'),row={};tr.querySelectorAll('[data-f]').forEach(i=>{const c=campos.find(x=>x.k===i.dataset.f);row[c.k]=c.t==='bool'?i.checked:c.t==='number'?(i.value===''?null:+i.value):c.t==='sel'&&c.num?(+i.value||null):(i.value.trim()||null)});
    if(campos.some(c=>c.req&&(row[c.k]==null||row[c.k]==='')))return toast('Complete: '+campos.filter(c=>c.req).map(c=>c.n).join(', '));
    const id=+tr.dataset.id;const {error}=id?await sb.from(tabla).update(row).eq('id',id):await sb.from(tabla).insert(row);if(error)return err(error);toast('Guardado');await cargarExtras();despues&&despues();crud(box,tabla,campos,orden,despues)})}
V.parametros=async()=>{if(!tiene('config'))return ir('bandeja');
  main.innerHTML=`${tabsUI('pa',['Vendedores','Medios de pago','Cajas y resoluciones DIAN','Impuestos','Retenciones'])}${[0,1,2,3,4].map(i=>`<div class="card" data-panel="pa-${i}" ${i?'hidden':''}><div id="pa${i}"></div></div>`).join('')}
  <p class="muted" style="font-size:13px">Cajas: cada computador elige su caja al abrir el turno. El sistema numera las facturas con el prefijo y rango de la resolución y avisa en la bandeja principal cuando la resolución está por vencer o quedan pocos números.</p>`;
  const B=bodegas.map(b=>[b.id,b.nombre]);
  const T=[()=>crud($('#pa0'),'vendedores',[{k:'nombre',n:'Nombre',req:1,w:220},{k:'documento',n:'Documento'},{k:'telefono',n:'Teléfono'},{k:'comision',n:'% Comisión',t:'number',d:0},{k:'activo',n:'Activo',t:'bool',d:true}],'nombre'),
    ()=>crud($('#pa1'),'medios_pago',[{k:'nombre',n:'Descripción',req:1,w:180},{k:'tecla',n:'Tecla de acceso'},{k:'tipo',n:'Tipo',t:'sel',o:[['efectivo','Efectivo'],['otro','Otro (tarjeta, transferencia…)'],['credito','Crédito / fiado']],d:'otro'},{k:'permite_cambio',n:'Da cambio',t:'bool'},{k:'visible',n:'Visible en pantalla',t:'bool',d:true},{k:'orden',n:'Orden',t:'number',d:10},{k:'activo',n:'Activo',t:'bool',d:true}],'orden'),
    ()=>crud($('#pa2'),'cajas',[{k:'numero',n:'No. caja',t:'number',req:1},{k:'equipo',n:'Equipo'},{k:'bodega_id',n:'Sede',t:'sel',num:1,o:[['','Todas'],...B]},{k:'prefijo',n:'Prefijo'},{k:'resolucion',n:'Texto de la resolución',w:260},{k:'vigencia',n:'Vigencia hasta',t:'date'},{k:'rango_desde',n:'Rango desde',t:'number'},{k:'rango_hasta',n:'Rango hasta',t:'number'},{k:'actual',n:'Última factura',t:'number'},{k:'activa',n:'Activa',t:'bool',d:true}],'numero'),
    ()=>crud($('#pa3'),'tarifas',[{k:'descripcion',n:'Descripción',req:1,w:180},{k:'tipo',n:'Tipo',t:'sel',o:[['iva','IVA'],['inc','INC consumo'],['ibua','IBUA bebidas azucaradas'],['icui','ICUI ultraprocesados']],d:'iva'},{k:'porcentaje',n:'Porcentaje',t:'number',req:1},{k:'visible',n:'Visible en artículo',t:'bool',d:true}],'porcentaje'),
    ()=>crud($('#pa4'),'retenciones',[{k:'descripcion',n:'Descripción',req:1,w:200},{k:'tipo',n:'Tipo',t:'sel',o:[['fuente','Retención en la fuente'],['ica','ReteICA'],['iva','ReteIVA']],d:'fuente'},{k:'porcentaje',n:'Porcentaje',t:'number',req:1},{k:'base_minima',n:'Base mínima gravable',t:'number',d:0},{k:'activa',n:'Activa',t:'bool',d:true}])];
  T[0]();const hechos=new Set([0]);tabsOn('pa',i=>{if(!hechos.has(i)){hechos.add(i);T[i]()}})};

/* ---------- etiquetas de góndola para los precios que cambiaron ---------- */
V.etiquetas=async()=>{
  const {data}=await sb.from('precio_historial').select('id,producto_id,fecha,precios_ant,precios_nuevos').eq('etiqueta_impresa',false).order('id',{ascending:false}).limit(2000);
  const por=new Map();(data||[]).forEach(h=>{if(!por.has(h.producto_id))por.set(h.producto_id,{...h,ids:[h.id]});else por.get(h.producto_id).ids.push(h.id)});
  let sel=[...por.values()].filter(h=>+h.precios_ant?.[0]!==+h.precios_nuevos?.[0]).map(h=>({p:cat.prods.get(h.producto_id),h})).filter(x=>x.p);
  main.innerHTML=`<div class="card"><p style="margin-top:0">Aquí aparecen solos los artículos a los que les <b>cambió el precio 1</b> (por compras o por edición) y aún no tienen etiqueta nueva. También puede agregar cualquier artículo.</p><div class="row"><label style="flex:3">Agregar por código<input id="gq" autocomplete="off"></label><button class="btn" id="gn">Buscar nombre (F3)</button><label>Tamaño<select id="gt"><option value="3">3 por fila (góndola)</option><option value="4">4 por fila</option><option value="2">2 por fila (grande)</option></select></label></div></div>
  <div class="card scroll gap"><table><thead><tr><th><input type="checkbox" id="ga" checked style="width:auto;min-height:0" aria-label="Todos"></th><th>Código</th><th>Artículo</th><th class="r">Antes</th><th class="r">Ahora</th><th>Cambió</th></tr></thead><tbody id="gl"></tbody></table></div>
  <div class="row gap"><button class="btn p" id="gi">Imprimir etiquetas</button><span class="muted" id="gc"></span></div>`;
  const pinta=()=>{$('#gl').innerHTML=sel.map((x,i)=>`<tr><td><input type="checkbox" data-i="${i}" ${x.no?'':'checked'} style="width:auto;min-height:0"></td><td>${esc(x.p.codigo_visual||x.p.codigos?.[0]?.codigo||'')}</td><td>${esc(x.p.nombre)}</td><td class="num">${x.h?money(x.h.precios_ant?.[0]):''}</td><td class="num"><b>${money(precioDe(x.p))}</b></td><td>${x.h?fecha(x.h.fecha):''}</td></tr>`).join('')||'<tr><td colspan="6" class="muted">No hay cambios de precio pendientes de etiqueta.</td></tr>';
    $('#gl').querySelectorAll('[data-i]').forEach(c=>c.onchange=()=>{sel[c.dataset.i].no=!c.checked;cuenta()});cuenta()};
  const cuenta=()=>$('#gc').textContent=sel.filter(x=>!x.no).length+' etiqueta(s)';
  $('#ga').onchange=e=>{sel.forEach(x=>x.no=!e.target.checked);pinta()};
  const add=p=>{if(p&&!sel.some(x=>x.p.id===p.id)){sel.unshift({p});pinta()}$('#gq').value='';$('#gq').focus()};
  $('#gq').onkeydown=async e=>{if(e.key==='F3'){e.preventDefault();return buscador(add)}if(e.key==='Enter'){const p=await porCodigo($('#gq').value);p?add(p):toast('Código no existe')}};$('#gn').onclick=()=>buscador(add);
  $('#gi').onclick=async()=>{const ps=sel.filter(x=>!x.no);if(!ps.length)return toast('Nada para imprimir');const n=+$('#gt').value,t=$('#ticket');t.hidden=false;t.className='hoja';
    t.innerHTML=`<div class="etqs" style="grid-template-columns:repeat(${n},1fr)">${ps.map(x=>{const pr=precioDe(x.p),pm=cat.promos.has(x.p.id);return `<div class="etq"><div class="en">${esc(x.p.nombre)}</div><div class="ep">${money(pr)}</div>${pm?`<div class="eo">PROMOCIÓN · antes ${money(x.p.precios[0])}</div>`:''}<div class="ec">${esc(x.p.codigo_visual||x.p.codigos?.[0]?.codigo||'')} · ${esc(x.p.unidad||'')}${x.p.peso_kg>0&&x.p.unidad!=='Kg'?' · '+money(pr/x.p.peso_kg)+'/kg':''}<span>${new Date().toLocaleDateString('es-CO')}</span></div></div>`}).join('')}</div>`;
    try{window.print()}catch{}setTimeout(()=>{t.hidden=true;t.className=''},800);
    const ids=ps.flatMap(x=>x.h?.ids||[]);if(ids.length){await sb.from('precio_historial').update({etiqueta_impresa:true}).in('id',ids);toast('Etiquetas marcadas como impresas')}};
  pinta()};

/* ---------- cuentas por pagar a proveedores ---------- */
V.cxp=async()=>{
  const {data,error}=await sb.from('compras').select('id,numero_factura,fecha_factura,vence,total,retefuente,reteica,reteiva,pagado,bodega_id,generado,terceros(nit,nombre),pagos_proveedor(fecha,valor,medio,nota)').eq('estado','generada').order('vence',{ascending:true,nullsFirst:false}).limit(2000);if(error)return err(error);
  const ds=data.map(c=>({...c,neto:+c.total-c.retefuente-c.reteica-c.reteiva})).map(c=>({...c,saldo:c.neto-c.pagado})).filter(c=>c.saldo>0.5),h=hoy();
  const venc=ds.filter(c=>c.vence&&c.vence<h),sem=ds.filter(c=>c.vence&&c.vence>=h&&(new Date(c.vence)-new Date(h))/864e5<=7);
  main.innerHTML=`<div class="row" style="align-items:stretch;margin-bottom:12px">${[['Total por pagar',money(ds.reduce((s,c)=>s+c.saldo,0))],['Vencido',money(venc.reduce((s,c)=>s+c.saldo,0))],['Vence en 7 días',money(sem.reduce((s,c)=>s+c.saldo,0))],['Facturas',ds.length]].map(([k,v])=>`<div class="card kpi"><span class="muted">${k}</span><b>${v}</b></div>`).join('')}</div>
  <div class="card scroll"><table><thead><tr><th>Compra</th><th>Proveedor</th><th>Factura</th><th>Fecha</th><th>Vence</th><th class="r">Neto</th><th class="r">Pagado</th><th class="r">Saldo</th><th></th></tr></thead><tbody>${ds.map(c=>`<tr><td>${c.id}</td><td>${esc(c.terceros?.nombre||'')}</td><td>${esc(c.numero_factura||'')}</td><td>${c.fecha_factura||fecha(c.generado)}</td><td>${c.vence?(c.vence<h?'<span class="tag">'+c.vence+'</span>':c.vence):'—'}</td><td class="num">${money(c.neto)}</td><td class="num">${money(c.pagado)}</td><td class="num"><b>${money(c.saldo)}</b></td><td><button class="btn s" data-p="${c.id}">Pagar</button></td></tr>`).join('')||'<tr><td colspan="9" class="muted">No hay cuentas por pagar.</td></tr>'}</tbody></table></div>`;
  main.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{const c=ds.find(x=>x.id==b.dataset.p);
    modal(`<h2>Pago a ${esc(c.terceros?.nombre||'')} · compra ${c.id}</h2><p>Saldo <b>${money(c.saldo)}</b>${c.pagos_proveedor.length?' · pagos anteriores: '+c.pagos_proveedor.map(p=>money(p.valor)+' '+esc(p.medio)).join(', '):''}</p><div class="row"><label>Valor<input id="yv" type="number" value="${Math.round(c.saldo)}"></label><label>Medio<select id="ym"><option>Transferencia</option><option>Efectivo</option><option>Cheque</option><option>Consignación</option></select></label><label style="flex:2">Nota / comprobante<input id="yn"></label></div><button class="btn p gap" id="yg">Registrar pago</button>`);
    $('#yg').onclick=async()=>{const v=+$('#yv').value;if(!v||v>c.saldo+1)return toast('Valor inválido');$('#yg').disabled=true;const {error}=await sb.from('pagos_proveedor').insert({compra_id:c.id,valor:v,medio:$('#ym').value,nota:$('#yn').value||null});if(error)return err(error);const {error:e2}=await sb.from('compras').update({pagado:+c.pagado+v}).eq('id',c.id);if(e2)return err(e2);cerrar();toast('Pago registrado');V.cxp()}})};

/* ---------- bandeja principal con alertas inteligentes ---------- */
const bandejaBase=V.bandeja;V.bandeja=async()=>{await bandejaBase();const h=hoy(),en=d=>(new Date(d)-new Date(h))/864e5,al=[];
  try{const [{count:pp},{data:cx},{count:et}]=await Promise.all([sb.from('pedidos').select('id',{count:'exact',head:true}).eq('estado','pendiente'),sb.from('compras').select('total,retefuente,reteica,reteiva,pagado,vence').eq('estado','generada').lt('vence',h),sb.from('precio_historial').select('id',{count:'exact',head:true}).eq('etiqueta_impresa',false)]);
    if(pp)al.push(['w',`${pp} pedido(s) por facturar`,'pedidos']);
    const venc=(cx||[]).filter(c=>c.total-c.retefuente-c.reteica-c.reteiva-c.pagado>0.5);if(venc.length)al.push(['',`${venc.length} factura(s) de proveedor vencida(s)`,'cxp']);
    if(et)al.push(['w',`${et} cambio(s) de precio sin etiqueta nueva`,'etiquetas'])}catch{}
  cajas.filter(c=>c.activa).forEach(c=>{if(c.vigencia&&en(c.vigencia)<=30)al.push([en(c.vigencia)<0?'':'w',`Resolución de la caja ${c.numero} ${en(c.vigencia)<0?'VENCIDA':'vence el '+c.vigencia}`,'parametros']);if(c.rango_hasta&&c.rango_hasta-(c.actual||c.rango_desde||0)<=500)al.push(['w',`Caja ${c.numero}: quedan ${c.rango_hasta-(c.actual||c.rango_desde||0)} números de factura`,'parametros'])});
  const ps=[...cat.prods.values()],bajo=ps.filter(p=>+p.precios?.[0]&&+p.precios[0]-(+p.ibua||0)-(+p.inc||0)<p.costo*(1+p.iva/100)),vence=ps.filter(p=>p.vence&&en(p.vence)<=15);
  if(bajo.length)al.push(['',`${bajo.length} artículo(s) con precio por debajo del costo`,'informes:margen']);if(vence.length)al.push(['w',`${vence.length} artículo(s) vencen en 15 días o menos`,'informes:vencer']);
  main.insertAdjacentHTML('afterbegin',`<div class="card" style="margin-bottom:14px"><h2>Alertas</h2>${al.length?al.map(([c,t,v])=>`<div class="row" style="align-items:center;justify-content:space-between;border-bottom:1px solid #eef0f3;padding:6px 0"><span><span class="tag ${c}">${c===''?'Urgente':'Revisar'}</span> ${esc(t)}</span><button class="btn s" data-ir="${v}">Ver</button></div>`).join(''):'<p class="muted" style="margin:0">Todo en orden.</p>'}</div>`);
  main.querySelectorAll('[data-ir]').forEach(b=>b.onclick=()=>{const [v,s]=b.dataset.ir.split(':');if(s)infSel=s;ir(v)})};


/* ---------- código de verificación en cada ingreso (app autenticadora) ---------- */
async function segundoPaso(){
  try{const {data:a,error}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();if(error)throw error;if(a.currentLevel==='aal2')return true;
    const {data:f,error:e1}=await sb.auth.mfa.listFactors();if(e1)throw e1;const t=(f.totp||[]).find(x=>x.status==='verified');
    if(t)return await pedirCodigo(t.id,null);
    for(const x of (f.all||[]).filter(x=>x.status!=='verified'))await sb.auth.mfa.unenroll({factorId:x.id});
    const {data:en,error:e2}=await sb.auth.mfa.enroll({factorType:'totp',friendlyName:'VYNTARA '+new Date().toISOString()});if(e2)throw e2;
    return await pedirCodigo(en.id,en.totp)}
  catch(e){await sb.auth.signOut().catch(()=>{});mostrarLogin();$('#lMsg').textContent='No se pudo verificar: '+(e.message||e);return false}}
function pedirCodigo(factorId,totp){return new Promise(res=>{$('#app').hidden=true;$('#login').hidden=true;let w=$('#mfa');if(!w){w=document.createElement('section');w.id='mfa';document.body.appendChild(w)}w.hidden=false;
  w.innerHTML=`<div class="card mfa"><div class="mlg"><svg aria-hidden="true"><use href="#avx"/></svg><b>VYNTARA</b></div><h2>${totp?'Active el código de verificación':'Código de verificación'}</h2>
  ${totp?`<ol><li>Instale <b>Google Authenticator</b> o <b>Microsoft Authenticator</b> en su celular.</li><li>Toque <b>+</b> y escanee este código.</li><li>Escriba aquí el código de 6 dígitos que aparece.</li></ol><img src="${esc(totp.qr_code)}" alt="Código QR para la app autenticadora" width="190" height="190"><p class="muted" style="font-size:12px;word-break:break-all">¿No puede escanear? Escriba esta clave en la app: <b>${esc(totp.secret)}</b></p>`:'<p>Abra su app autenticadora y escriba el código de 6 dígitos de VYNTARA. Cambia cada 30 segundos.</p>'}
  <input id="mfaC" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="Código de 6 dígitos"><button class="btn p" id="mfaB">Verificar</button><button type="button" class="lnk" id="mfaS">Salir</button><p id="mfaM" class="muted"></p></div>`;
  const c=$('#mfaC');c.focus();let ocupado=false;
  const ok=async()=>{const code=c.value.replace(/\D/g,'');if(code.length!==6)return $('#mfaM').textContent='Escriba los 6 dígitos';if(ocupado)return;ocupado=true;$('#mfaB').disabled=true;
    const {error}=await sb.auth.mfa.challengeAndVerify({factorId,code});ocupado=false;$('#mfaB').disabled=false;
    if(error){c.value='';c.focus();return $('#mfaM').textContent='Código incorrecto o vencido. Escriba el código que muestra ahora la app.'}w.hidden=true;res(true)};
  $('#mfaB').onclick=ok;c.oninput=()=>{if(c.value.replace(/\D/g,'').length===6)ok()};c.onkeydown=e=>{if(e.key==='Enter')ok()};
  $('#mfaS').onclick=async()=>{await sb.auth.signOut();w.hidden=true;res(false);mostrarLogin()}})}


/* ---------- olvidé mi clave ---------- */
$('#lOlv')&&($('#lOlv').onclick=async()=>{const email=$('#lEmail').value.trim();if(!email)return $('#lMsg').textContent='Escriba su correo arriba y vuelva a tocar "¿Olvidó su clave?"';
  $('#lMsg').textContent='Enviando…';const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
  $('#lMsg').textContent=error?'No se pudo enviar: '+error.message:'Listo. Revise su correo (también la carpeta de spam) y abra el enlace para poner una clave nueva.'});
function nuevaClave(){return new Promise(res=>{$('#app').hidden=true;$('#login').hidden=true;let w=$('#mfa');if(!w){w=document.createElement('section');w.id='mfa';document.body.appendChild(w)}w.hidden=false;
  w.innerHTML=`<div class="card mfa"><div class="mlg"><svg aria-hidden="true"><use href="#avx"/></svg><b>VYNTARA</b></div><h2>Ponga su clave nueva</h2><label style="text-align:left">Clave nueva (mínimo 8 caracteres)<input id="nc1" type="password" autocomplete="new-password" style="font:inherit;letter-spacing:0;min-height:40px;margin:4px 0 8px;text-align:left"></label><label style="text-align:left">Repita la clave<input id="nc2" type="password" autocomplete="new-password" style="font:inherit;letter-spacing:0;min-height:40px;margin:4px 0 12px;text-align:left"></label><button class="btn p" id="ncB">Guardar clave</button><p id="ncM" class="muted"></p></div>`;
  $('#nc1').focus();$('#ncB').onclick=async()=>{const a=$('#nc1').value,b=$('#nc2').value;if(a.length<8)return $('#ncM').textContent='Mínimo 8 caracteres';if(a!==b)return $('#ncM').textContent='Las dos claves no coinciden';
    $('#ncB').disabled=true;let {error}=await sb.auth.updateUser({password:a});
    if(error&&/aal|assurance/i.test(error.message)){w.hidden=true;if(await segundoPaso()){w.hidden=false;({error}=await sb.auth.updateUser({password:a}))}}
    $('#ncB').disabled=false;if(error)return $('#ncM').textContent='No se pudo guardar: '+error.message;recuperando=false;history.replaceState(null,'',location.pathname);w.hidden=true;toast('Clave cambiada');res(true)}})}

/* ================= ADMINISTRACIÓN CON LA FORMA DE TRABAJO DE STARLAP ================= */
const ico=n=>`<span class="mi" aria-hidden="true">${n}</span>`;
const filtroUI=(titulo,campos,extra='')=>`<div class="fcard"><fieldset><legend>${titulo}</legend><div class="row">${campos}</div></fieldset><div style="display:flex;flex-direction:column;gap:8px">${extra}<button class="btn p nuevo" id="bNuevo">${ico('add')}Nuevo</button></div></div><div class="card gcard" id="grid"></div>`;
function grilla(box,{cols,rows,edit,ver,del,porPag=30,vacio='No hay registros.'}){let q='',pag=0;
  const txt=r=>cols.map(c=>c.v(r)).join(' ').toLowerCase();
  const pinta=()=>{const f=rows.filter(r=>!q||txt(r).includes(q)),n=f.length;if(pag*porPag>=n)pag=0;const ini=pag*porPag,vis=f.slice(ini,ini+porPag),ac=edit||ver;
    box.innerHTML=`<div class="gbar"><label class="gq">${ico('search')}<input placeholder="Buscar..." value="${esc(q)}" aria-label="Buscar en la tabla"></label><span class="gpag">${n?ini+1:0}–${Math.min(ini+porPag,n)} de ${n}<button class="gnav" data-p="-1" ${pag?'':'disabled'} aria-label="Anterior">${ico('chevron_left')}</button><button class="gnav" data-p="1" ${ini+porPag<n?'':'disabled'} aria-label="Siguiente">${ico('chevron_right')}</button></span></div>
    <div class="gwrap"><table class="grid"><thead><tr>${ac?'<th class="gact"></th>':''}${cols.map(c=>`<th class="${c.n?'r':''}">${c.t}</th>`).join('')}${del?'<th class="gact"></th>':''}</tr></thead><tbody>${vis.map((r,i)=>`<tr data-i="${ini+i}">${ac?`<td class="gact">${edit?`<button class="gb" data-e title="Editar">${ico('edit')}</button>`:''}${ver?`<button class="gb" data-w title="Ver">${ico('pageview')}</button>`:''}</td>`:''}${cols.map(c=>`<td class="${c.n?'num':''}">${c.h?c.h(r):esc(c.v(r))}</td>`).join('')}${del?`<td class="gact"><button class="gb" data-d title="Eliminar">${ico('delete')}</button></td>`:''}</tr>`).join('')||`<tr><td colspan="${cols.length+2}" class="muted" style="padding:14px">${vacio}</td></tr>`}</tbody></table></div>`;
    const inp=box.querySelector('.gq input');inp.oninput=()=>{q=inp.value.toLowerCase();pag=0;pinta();const x=box.querySelector('.gq input');x.focus();x.setSelectionRange(x.value.length,x.value.length)};
    box.querySelectorAll('.gnav').forEach(b=>b.onclick=()=>{pag+= +b.dataset.p;pinta()});
    box.querySelectorAll('tbody tr[data-i]').forEach(tr=>{const r=f[+tr.dataset.i],e=tr.querySelector('[data-e]'),w=tr.querySelector('[data-w]'),d=tr.querySelector('[data-d]');if(e)e.onclick=()=>edit(r);if(w)w.onclick=()=>ver(r);if(d)d.onclick=()=>del(r);tr.ondblclick=()=>(edit||ver)&&(edit||ver)(r)})};
  pinta();return {set:r=>{rows=r;pag=0;pinta()}}}
const campoUI=(c,v)=>c.t==='bool'?`<label class="chk" style="flex:1 1 100%"><input type="checkbox" data-f="${c.k}" ${v?'checked':''}> ${c.n}</label>`
  :`<label style="flex:1 1 ${c.w||200}px">${c.n}${c.req?' *':''}${c.t==='sel'?`<select data-f="${c.k}">${c.o.map(o=>`<option value="${o[0]}" ${String(o[0])===String(v??'')?'selected':''}>${esc(o[1])}</option>`).join('')}</select>`:`<input data-f="${c.k}" type="${c.t||'text'}" ${c.t==='number'?'step="any"':''} value="${esc(v??'')}">`}</label>`;
const leerCampos=campos=>{const row={};$('#mBody').querySelectorAll('[data-f]').forEach(i=>{const c=campos.find(x=>x.k===i.dataset.f);if(!c)return;row[c.k]=c.t==='bool'?i.checked:c.t==='number'?(i.value===''?null:+i.value):c.t==='sel'&&c.num?(+i.value||null):(c.up?i.value.trim().toUpperCase():i.value.trim())||null});return row};
async function catalogo({tabla,titulo,cols,campos,orden='id',despues,filtro}){
  main.innerHTML=filtroUI('Buscar '+titulo,`<label style="flex:3">Nombre o descripción<input id="fq"></label><button class="btn o" id="fb">${ico('search')}Buscar</button>`);
  let q=sb.from(tabla).select('*').order(orden);if(filtro)q=filtro(q);const {data,error}=await q;if(error)return err(error);
  const forma=r=>{r=r||{};modal(`<h2>${r.id?'Datos: '+titulo.toLowerCase():'Nuevo: '+titulo.toLowerCase()}</h2><p class="obl">Los campos con (*) son obligatorios</p><div class="row">${campos.map(c=>campoUI(c,r.id?r[c.k]:c.d)).join('')}</div><div class="mfoot"><button class="btn p" id="fG">${ico('save')}Guardar</button></div>`);
    $('#mBody').querySelector('[data-f]')?.focus();
    $('#fG').onclick=async()=>{const row=leerCampos(campos);if(campos.some(c=>c.req&&(row[c.k]==null||row[c.k]==='')))return toast('Complete los campos con (*)');$('#fG').disabled=true;
      const {error}=r.id?await sb.from(tabla).update(row).eq('id',r.id):await sb.from(tabla).insert(row);$('#fG').disabled=false;if(error)return err(/duplicate/.test(error.message)?'Ya existe un registro igual':error);cerrar();toast('Guardado');await cargarExtras();if(despues)await despues();ir(vista)}};
  const g=grilla($('#grid'),{cols,rows:data,edit:forma});
  const fil=()=>{const t=$('#fq').value.toLowerCase();g.set(data.filter(r=>JSON.stringify(r).toLowerCase().includes(t)))};$('#fb').onclick=fil;$('#fq').onkeydown=e=>{if(e.key==='Enter')fil()};$('#bNuevo').onclick=()=>forma(null)}
const si=v=>v?'Sí':'No';
V.vendedores=()=>catalogo({tabla:'vendedores',titulo:'vendedores',orden:'nombre',cols:[{t:'Nombre',v:r=>r.nombre},{t:'Documento',v:r=>r.documento||''},{t:'Teléfono',v:r=>r.telefono||''},{t:'% Comisión',v:r=>+r.comision||0,n:1},{t:'Activo',v:r=>si(r.activo)}],
  campos:[{k:'nombre',n:'Nombre',req:1,w:320,up:1},{k:'documento',n:'Documento'},{k:'telefono',n:'Teléfono'},{k:'comision',n:'% Comisión sobre ventas',t:'number',d:0},{k:'activo',n:'Activo',t:'bool',d:true}]});
V.bodegas=()=>catalogo({tabla:'bodegas',titulo:'bodegas',cols:[{t:'Nombre',v:r=>r.nombre},{t:'Dirección',v:r=>r.direccion||''},{t:'Activa',v:r=>si(r.activa)}],
  campos:[{k:'nombre',n:'Nombre',req:1,w:320,up:1},{k:'direccion',n:'Dirección',w:320},{k:'activa',n:'Activa',t:'bool',d:true}],despues:async()=>{const {data}=await sb.from('bodegas').select('*').order('id');if(data)bodegas=data}});
V.categorias=()=>catalogo({tabla:'categorias',titulo:'categorías',orden:'nombre',cols:[{t:'Categoría',v:r=>r.nombre}],campos:[{k:'nombre',n:'Categoría',req:1,w:320,up:1}],despues:async()=>{const {data}=await sb.from('categorias').select('*').order('nombre');if(data)cats=data}});
V.medios=()=>catalogo({tabla:'medios_pago',titulo:'medios de pago',orden:'orden',cols:[{t:'Descripción',v:r=>r.nombre},{t:'Visible en pantalla',v:r=>si(r.visible)},{t:'Tecla de acceso',v:r=>r.tecla||''},{t:'Tipo',v:r=>({efectivo:'Efectivo',credito:'Crédito / fiado',otro:'Otro'})[r.tipo]||r.tipo},{t:'Da cambio',v:r=>si(r.permite_cambio)},{t:'Activo',v:r=>si(r.activo)}],
  campos:[{k:'nombre',n:'Descripción',req:1,w:260},{k:'tecla',n:'Tecla de acceso',w:120},{k:'tipo',n:'Tipo',t:'sel',o:[['efectivo','Efectivo'],['otro','Otro (tarjeta, transferencia, Nequi…)'],['credito','Crédito / fiado']],d:'otro'},{k:'orden',n:'Orden en pantalla',t:'number',d:10,w:120},{k:'visible',n:'Visible en pantalla de cobro',t:'bool',d:true},{k:'permite_cambio',n:'Da cambio (solo efectivo)',t:'bool'},{k:'activo',n:'Activo',t:'bool',d:true}]});
V.tarifas=()=>catalogo({tabla:'tarifas',titulo:'tarifas',orden:'porcentaje',cols:[{t:'Descripción',v:r=>r.descripcion},{t:'Tipo',v:r=>(r.tipo||'').toUpperCase()},{t:'Porcentaje',v:r=>+r.porcentaje,n:1},{t:'Visible en artículo',v:r=>si(r.visible)}],
  campos:[{k:'descripcion',n:'Descripción',req:1,w:260},{k:'tipo',n:'Tipo',t:'sel',o:[['iva','IVA'],['inc','INC consumo'],['ibua','IBUA bebidas azucaradas'],['icui','ICUI ultraprocesados']],d:'iva'},{k:'porcentaje',n:'Porcentaje',t:'number',req:1,w:120},{k:'visible',n:'Visible en artículo',t:'bool',d:true}]});
V.retenciones=()=>catalogo({tabla:'retenciones',titulo:'retenciones y deducciones',cols:[{t:'Descripción',v:r=>r.descripcion},{t:'Porcentaje',v:r=>+r.porcentaje,n:1},{t:'Base mínima gravable',v:r=>+r.base_minima,h:r=>money(r.base_minima),n:1},{t:'Tipo',v:r=>({fuente:'Retención en la fuente',ica:'ReteICA',iva:'ReteIVA'})[r.tipo]||r.tipo},{t:'Activa',v:r=>si(r.activa)}],
  campos:[{k:'descripcion',n:'Descripción',req:1,w:300},{k:'tipo',n:'Tipo',t:'sel',o:[['fuente','Retención en la fuente'],['ica','ReteICA'],['iva','ReteIVA']],d:'fuente'},{k:'porcentaje',n:'Porcentaje',t:'number',req:1,w:120},{k:'base_minima',n:'Base mínima gravable ($)',t:'number',d:0},{k:'activa',n:'Activa',t:'bool',d:true}]});
V.cajas=()=>catalogo({tabla:'cajas',titulo:'cajas y prefijos',orden:'numero',cols:[{t:'No. Caja',v:r=>r.numero},{t:'Equipo',v:r=>r.equipo||''},{t:'Sede',v:r=>bnom(r.bodega_id)||'Todas'},{t:'Prefijo',v:r=>r.prefijo||''},{t:'Fac. actual',v:r=>r.actual??''},{t:'Vigencia',v:r=>r.vigencia||''},{t:'Rango desde',v:r=>r.rango_desde??''},{t:'Rango hasta',v:r=>r.rango_hasta??''},{t:'Activa',v:r=>si(r.activa)}],
  campos:[{k:'numero',n:'No. caja',t:'number',req:1,w:110},{k:'equipo',n:'Equipo (nombre del computador)'},{k:'bodega_id',n:'Sede',t:'sel',num:1,o:[['','Todas'],...bodegas.map(b=>[b.id,b.nombre])]},{k:'prefijo',n:'Prefijo',w:110},{k:'resolucion',n:'Texto de la resolución DIAN (sale en el tiquete)',w:520},{k:'fecha_resolucion',n:'Fecha resolución',t:'date'},{k:'vigencia',n:'Vigencia hasta',t:'date'},{k:'rango_desde',n:'Rango desde',t:'number'},{k:'rango_hasta',n:'Rango hasta',t:'number'},{k:'actual',n:'Última factura emitida',t:'number'},{k:'activa',n:'Activa',t:'bool',d:true}]});

/* ---------- Tercero y Proveedores ---------- */
async function listaTerceros(prov){const {data,error}=await sb.from('terceros').select('*').order('nombre').limit(5000);if(error)return err(error);
  const ds=prov?data.filter(t=>t.tipo!=='cliente'):data;
  main.innerHTML=filtroUI(prov?'Buscar proveedor':'Buscar tercero',`<label style="flex:3">Nombre o NIT<input id="fq"></label>${prov?'':`<label>Tipo<select id="ft"><option value="">Todos</option><option value="cliente">Clientes</option><option value="proveedor">Proveedores</option><option value="fe">Piden factura electrónica</option></select></label>`}<button class="btn o" id="fb">${ico('search')}Buscar</button>`);
  const cols=prov?[{t:'Nombre',v:t=>t.nombre},{t:'Nit',v:t=>t.nit+(t.dv?'-'+t.dv:'')},{t:'E-Mail',v:t=>t.email||''},{t:'Teléfono',v:t=>t.telefono||''},{t:'Dirección',v:t=>t.direccion||''}]
    :[{t:'Nombre',v:t=>t.nombre},{t:'Nit',v:t=>t.nit+(t.dv?'-'+t.dv:'')},{t:'Tipo persona',v:t=>t.tipo_persona==='juridica'?'Jurídica':'Natural'},{t:'Municipio',v:t=>t.municipio||''},{t:'E-Mail',v:t=>t.email||''},{t:'Dirección',v:t=>t.direccion||''}];
  const g=grilla($('#grid'),{cols,rows:ds,edit:t=>formTercero(t,()=>ir(vista))});
  const fil=()=>{const q=$('#fq').value.toLowerCase(),f=$('#ft')?.value;g.set(ds.filter(t=>(t.nit+t.nombre).toLowerCase().includes(q)&&(!f||(f==='fe'?t.factura_electronica:t.tipo===f||t.tipo==='ambos'))))};
  $('#fb').onclick=fil;$('#fq').onkeydown=e=>{if(e.key==='Enter')fil()};$('#ft')&&($('#ft').onchange=fil);$('#bNuevo').onclick=()=>formTercero(prov?{tipo:'proveedor',tipo_doc:'NIT',tipo_persona:'juridica'}:null,()=>ir(vista))}
V.terceros=()=>listaTerceros(false);V.proveedores=()=>listaTerceros(true);

/* ---------- Usuarios ---------- */
V.usuarios=async()=>{if(!puede('admin'))return ir('bandeja');const {data,error}=await sb.from('perfiles').select('*').eq('empresa_id',yo.empresa_id).order('nombre');if(error)return err(error);
  const R={admin:'Administrador',compras:'Compras',cajero:'Cajero',pendiente:'Pendiente de aprobar'};
  main.innerHTML=filtroUI('Usuarios',`<p class="muted" style="margin:6px 0 0;flex:1 1 100%">Cada persona se registra en la entrada con "Crear usuario nuevo" y el código de su supermercado: <b>${esc(empresa?.codigo||'')}</b>. Aquí usted la aprueba, le da una sede y escoge qué puede hacer. Los cajeros quedan por defecto solo con la caja: no pueden entrar a la administración.</p>`).replace(/<button class="btn p nuevo"[^]*?<\/button>/,'');
  const resumen=u=>u.rol==='pendiente'?'—':u.rol==='admin'?'Todo':misPermisos(u).map(k=>({caja:'Caja',descuentos:'Descuentos',precio:'Cambiar precio',anular:'Anular',web:'Web admin',pedidos:'Pedidos',compras:'Compras',inventario:'Inventario',informes:'Informes',cartera:'Cartera',terceros:'Terceros',config:'Configuración'})[k]).filter(Boolean).join(', ');
  grilla($('#grid'),{cols:[{t:'Nombre',v:u=>u.nombre},{t:'Rol',v:u=>R[u.rol]||u.rol,h:u=>u.rol==='pendiente'?'<span class="tag w">Pendiente de aprobar</span>':esc(R[u.rol]||u.rol)},{t:'Sede',v:u=>bnom(u.bodega_id)||'Todas'},{t:'Puede',v:resumen}],rows:data,
    edit:u=>{const yoMismo=u.id===yo.id;
      modal(`<h2>Usuario y permisos</h2><p style="margin-top:0"><b>${esc(u.nombre)}</b>${yoMismo?' <span class="muted">(usted)</span>':''}</p><div class="row"><label>Rol<select id="uR" ${yoMismo?'disabled':''}>${Object.entries(R).map(([k,n])=>`<option value="${k}" ${k===u.rol?'selected':''}>${n}</option>`).join('')}</select></label><label>Sede<select id="uB"><option value="">Todas</option>${bodegas.map(b=>`<option value="${b.id}" ${b.id===u.bodega_id?'selected':''}>${esc(b.nombre)}</option>`).join('')}</select></label></div>
      <h3 style="margin:14px 0 6px">Qué puede hacer</h3><p class="muted" id="uNo" style="margin:0 0 6px"></p><div id="uP" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:4px 14px">${Object.entries(PERM).map(([k,n])=>`<label class="chk" style="font-weight:normal"><input type="checkbox" value="${k}"> ${esc(n)}</label>`).join('')}</div>
      <div class="mfoot"><button class="btn p" id="uG">${ico('save')}Guardar</button></div>`);
      const marca=lst=>$('#uP').querySelectorAll('input').forEach(x=>x.checked=lst.includes(x.value));
      const pinta=()=>{const r=$('#uR').value,adm=r==='admin',pen=r==='pendiente';$('#uP').querySelectorAll('input').forEach(x=>x.disabled=adm||pen);$('#uNo').textContent=adm?'El administrador puede hacer todo, incluido manejar usuarios.':pen?'Mientras esté pendiente no puede entrar.':'Marque o quite lo que esta persona puede hacer.';if(adm)marca(Object.keys(PERM))};
      marca(misPermisos(u));pinta();$('#uR').onchange=()=>{marca(PDEF[$('#uR').value]||[]);pinta()};
      $('#uG').onclick=async()=>{const rol=$('#uR').value,perm=[...$('#uP').querySelectorAll('input:checked')].map(x=>x.value);
        const row={rol,bodega_id:+$('#uB').value||null};if(rol!=='admin'&&rol!=='pendiente')row.permisos=perm;else row.permisos=null;
        let {error}=await sb.from('perfiles').update(row).eq('id',u.id);
        if(error&&/permisos/.test(error.message)){delete row.permisos;({error}=await sb.from('perfiles').update(row).eq('id',u.id));if(!error)toast('Rol guardado. Los permisos sueltos se activan al actualizar la base de datos.')}
        if(error)return err(error);cerrar();toast('Usuario actualizado');V.usuarios()}}})};

/* ---------- Administrar inventario ---------- */
async function todosProductos(){let all=[],i=0;for(;;){const {data,error}=await sb.from('productos').select(SELP).order('nombre').range(i,i+999);if(error)throw error;all=all.concat(data);if(data.length<1000)break;i+=1000}return all}
async function stockSede(){let all=[],i=0;for(;;){const {data}=await sb.from('existencias').select('producto_id,cantidad').eq('bodega_id',bodega).range(i,i+999);all=all.concat(data||[]);if(!data||data.length<1000)break;i+=1000}return Object.fromEntries(all.map(x=>[x.producto_id,+x.cantidad]))}
const filtroProd=()=>`<div class="rad"><label><input type="radio" name="fm" value="cod"> Por código</label><label><input type="radio" name="fm" value="nom" checked> Por nombre</label></div><label style="flex:1 1 220px">Categoría<select id="fc"><option value="">Todas</option>${cats.map(c=>`<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}</select></label><label style="flex:3 1 300px">Buscar artículo por nombre o código<input id="fq" placeholder="Digite el nombre o código"></label><button class="btn o" id="fb">${ico('search')}</button>`;
async function pantallaProductos(modoPrecios){
  main.innerHTML=(modoPrecios?'<div class="alertas" id="alr"></div>':'')+filtroUI('Buscar producto',filtroProd(),modoPrecios?'':`<button class="btn" id="bImp">${ico('upload')}Importar</button><button class="btn" id="bExp">${ico('download')}Exportar</button>`);
  $('#grid').innerHTML='<p class="muted" style="padding:14px">Cargando artículos…</p>';
  let ps=[],st={};try{[ps,st]=await Promise.all([todosProductos(),stockSede()])}catch(e){return err(e)}
  const cod=p=>p.codigo_visual||p.codigos?.[0]?.codigo||'',cn=id=>cats.find(c=>c.id===id)?.nombre||'',cd=p=>p.costo*(1+p.iva/100);
  const cols=modoPrecios?[{t:'Código',v:cod},{t:'Nombre',v:p=>p.nombre},{t:'Costo DI',v:p=>Math.round(cd(p)),h:p=>money(cd(p)),n:1},{t:'Precio 1',v:p=>+p.precios[0]||0,h:p=>money(p.precios[0]),n:1},{t:'Precio 2',v:p=>+p.precios[1]||0,h:p=>money(p.precios[1]),n:1},{t:'Precio 3',v:p=>+p.precios[2]||0,h:p=>money(p.precios[2]),n:1},{t:'Margen',v:p=>p.precios[0]?Math.round((p.precios[0]-cd(p))/p.precios[0]*100):0,h:p=>!+p.precios[0]?'—':+p.precios[0]<cd(p)?'<span class="tag">Bajo costo</span>':pct((p.precios[0]-cd(p))/p.precios[0]*100),n:1},{t:'Stock',v:p=>st[p.id]||0,n:1}]
    :[{t:'Código',v:cod},{t:'Categoría',v:p=>cn(p.categoria_id)},{t:'Nombre',v:p=>p.nombre,h:p=>esc(p.nombre)+(p.activo?'':' <span class="tag">Inactivo</span>')},{t:'Impuesto',v:p=>+p.iva,n:1},{t:'Und',v:p=>p.unidad||''},{t:'Costo AI',v:p=>Math.round(p.costo),h:p=>money(p.costo),n:1},{t:'Costo DI',v:p=>Math.round(cd(p)),h:p=>money(cd(p)),n:1},{t:'Precio 1',v:p=>+p.precios[0]||0,h:p=>money(p.precios[0]),n:1},{t:'Precio 2',v:p=>+p.precios[1]||0,h:p=>money(p.precios[1]),n:1},{t:'Precio 3',v:p=>+p.precios[2]||0,h:p=>money(p.precios[2]),n:1},{t:'Stock',v:p=>st[p.id]||0,n:1}];
  const refrescar=async id=>{const {data}=await sb.from('productos').select(SELP).eq('id',id).single();const k=ps.findIndex(x=>x.id===id);if(data){if(k>-1)ps[k]=data;else ps.unshift(data)}fil()};
  const g=grilla($('#grid'),{cols,rows:ps,edit:p=>{editarProducto(p,refrescar);if(modoPrecios)setTimeout(()=>$('#pt [data-tab="1"]')?.click(),50)},
    del:modoPrecios?null:p=>{modal(`<h2>${p.activo?'Inactivar':'Activar'} artículo</h2><p>${esc(p.nombre)}</p><p class="muted">${p.activo?'Deja de aparecer en la caja. No se borra su historial.':'Vuelve a aparecer en la caja.'}</p><div class="mfoot"><button class="btn" id="dN">Cancelar</button><button class="btn p" id="dS">${p.activo?'Inactivar':'Activar'}</button></div>`);$('#dN').onclick=cerrar;$('#dS').onclick=async()=>{const {error}=await sb.from('productos').update({activo:!p.activo}).eq('id',p.id);if(error)return err(error);cerrar();toast('Listo');refrescar(p.id);cargarCatalogo()}}});
  const fil=()=>{const q=$('#fq').value.trim().toLowerCase(),c=+$('#fc').value,m=document.querySelector('[name=fm]:checked').value,w=q.split(/\s+/).filter(Boolean);
    g.set(ps.filter(p=>(!c||p.categoria_id===c)&&(!q||(m==='cod'?(p.codigos||[]).some(x=>x.codigo.includes(q)):w.every(x=>p.nombre.toLowerCase().includes(x))))))};
  $('#fb').onclick=fil;$('#fq').onkeydown=e=>{if(e.key==='Enter')fil()};$('#fc').onchange=fil;$('#fq').focus();
  $('#bNuevo').onclick=()=>editarProducto(null,refrescar);$('#bImp')&&($('#bImp').onclick=importar);
  $('#bExp')&&($('#bExp').onclick=()=>csv('productos',[['codigo','nombre','categoria','iva','costo_antes_iva','precio1','precio2','precio3','stock'],...ps.map(p=>[cod(p),p.nombre,cn(p.categoria_id),p.iva,p.costo,p.precios[0],p.precios[1],p.precios[2],st[p.id]||0])]));
  if(modoPrecios)pintaAlertas()}
V.productos=()=>pantallaProductos(false);
/* bandeja principal: los traslados entre sedes (como Starlap). El inventario queda solo en "Administrar inventario" */
V.bandeja=async()=>{await V.traslados();if(vista!=='bandeja')return;main.insertAdjacentHTML('afterbegin','<div class="alertas" id="alr"></div>');pintaAlertas()};
async function pintaAlertas(){const box=$('#alr');if(!box)return;const h=hoy(),en=d=>(new Date(d)-new Date(h))/864e5,al=[];
  try{const [{count:pp},{data:cx},{count:et},{data:bo}]=await Promise.all([sb.from('pedidos').select('id',{count:'exact',head:true}).eq('estado','pendiente'),sb.from('compras').select('total,retefuente,reteica,reteiva,pagado,vence').eq('estado','generada').lt('vence',h),sb.from('precio_historial').select('id',{count:'exact',head:true}).eq('etiqueta_impresa',false),sb.from('compras').select('id',{count:'exact'}).eq('estado','borrador')]);
    if(pp)al.push(['',`${pp} pedido(s) por facturar`,'pedidos']);const v=(cx||[]).filter(c=>c.total-c.retefuente-c.reteica-c.reteiva-c.pagado>0.5);if(v.length)al.push(['u',`${v.length} factura(s) de proveedor vencida(s)`,'cxp']);
    if(et)al.push(['',`${et} cambio(s) de precio sin etiqueta`,'etiquetas']);if(bo?.length)al.push(['',`${bo.length} compra(s) en borrador`,'compras'])}catch{}
  cajas.filter(c=>c.activa).forEach(c=>{if(c.vigencia&&en(c.vigencia)<=30)al.push([en(c.vigencia)<0?'u':'',`Resolución caja ${c.numero} ${en(c.vigencia)<0?'VENCIDA':'vence '+c.vigencia}`,'cajas']);if(c.rango_hasta&&c.rango_hasta-(c.actual||c.rango_desde||0)<=500)al.push(['',`Caja ${c.numero}: quedan ${c.rango_hasta-(c.actual||c.rango_desde||0)} facturas`,'cajas'])});
  const ps=[...cat.prods.values()],bajo=ps.filter(p=>+p.precios?.[0]&&+p.precios[0]-(+p.ibua||0)-(+p.inc||0)<p.costo*(1+p.iva/100)).length,ve=ps.filter(p=>p.vence&&en(p.vence)<=15).length;
  if(bajo)al.push(['u',`${bajo} artículo(s) bajo el costo`,'informes:margen']);if(ve)al.push(['',`${ve} artículo(s) por vencer`,'informes:vencer']);
  box.innerHTML=al.map(([c,t,v])=>`<button class="${c}" data-ir="${v}">${ico(c?'error':'notifications')}${esc(t)}</button>`).join('');
  box.querySelectorAll('[data-ir]').forEach(b=>b.onclick=()=>{const [v,s]=b.dataset.ir.split(':');if(s)infSel=s;ir(v)})}

/* ---------- Pedidos ---------- */
V.pedidos=async()=>{
  main.innerHTML=filtroUI('Filtrar pedido por',`<label style="flex:2 1 260px">Vendedor asignado<select id="fv"><option value="">Todos</option>${vendedores.map(v=>`<option value="${v.id}">${esc(v.nombre)}</option>`).join('')}</select></label><label>Sede<select id="fbo"><option value="">Todas</option>${bodegas.map(b=>`<option value="${b.id}">${esc(b.nombre)}</option>`).join('')}</select></label><label>Tipo<select id="ftp"><option value="">Todos</option><option value="pedido">Pedidos</option><option value="cotizacion">Cotizaciones</option><option value="apartado">Apartados</option></select></label><label>Estado<select id="fe"><option value="">Todos</option><option value="pendiente">Pendiente</option><option value="facturado">Facturado</option><option value="anulado">Anulado</option></select></label><label>Fecha inicial<input id="fd" type="date" value="${hoy()}"></label><label>Fecha final<input id="fh" type="date" value="${hoy()}"></label><button class="btn o" id="fb">${ico('search')}Buscar</button>`);
  const g=grilla($('#grid'),{rows:[],cols:[{t:'No.',v:d=>d.consecutivo},{t:'Tipo',v:d=>({cotizacion:'Cotización',apartado:'Apartado'})[d.tipo]||'Pedido'},{t:'Sede',v:d=>bnom(d.bodega_id)},{t:'Nit',v:d=>d.terceros?.nit||''},{t:'Tercero',v:d=>d.terceros?.nombre||'CONSUMIDOR FINAL'},{t:'Fecha',v:d=>fecha(d.fecha)},{t:'Valor',v:d=>+d.total,h:d=>money(d.total),n:1},{t:'Vendedor',v:d=>d.vendedores?.nombre||''},{t:'Estado',v:d=>d.estado,h:d=>`<span class="tag ${({pendiente:'w',facturado:'ok'})[d.estado]||''}">${d.estado==='facturado'?'Trasladado a caja':d.estado}</span>`}],
    ver:d=>hojaPedido(d,d.estado==='pendiente'?[{t:'Anular pedido',i:'block',f:async()=>{if(!confirm('¿Anular el pedido #'+d.consecutivo+'?'))return;const {error}=await sb.from('pedidos').update({estado:'anulado'}).eq('id',d.id).eq('estado','pendiente');if(error)return err(error);$('#hojaV').style.display='none';toast('Pedido anulado');go()}}]:[])});
  const go=async()=>{let q=sb.from('pedidos').select('*,terceros(nit,nombre,email),vendedores(nombre),pedido_items(*),ventas(consecutivo,prefijo,numero)').gte('fecha',new Date($('#fd').value+'T00:00').toISOString()).lte('fecha',new Date($('#fh').value+'T23:59:59').toISOString()).order('id',{ascending:false}).limit(2000);
    if($('#fv').value)q=q.eq('vendedor_id',+$('#fv').value);if($('#fbo').value)q=q.eq('bodega_id',+$('#fbo').value);if($('#fe').value)q=q.eq('estado',$('#fe').value);if($('#ftp')?.value)q=q.eq('tipo',$('#ftp').value);const {data,error}=await q;if(error)return err(error);g.set(data)};
  $('#fb').onclick=go;$('#bNuevo').onclick=()=>{location.href='pos.html'};$('#bNuevo').title='Los pedidos se toman en la caja (P.O.S.) con F6';go()};

/* ---------- Compras ---------- */
V.compras=async()=>{
  main.innerHTML=filtroUI('Filtrar compras por',`<label style="flex:2 1 240px">Proveedor o No. factura<input id="fq"></label><label>Estado<select id="fe"><option value="">Todos</option><option value="borrador">Borrador</option><option value="generada">Aplicada</option></select></label><label>Fecha inicial<input id="fd" type="date" value="${iso(new Date(Date.now()-30*864e5))}"></label><label>Fecha final<input id="fh" type="date" value="${hoy()}"></label><button class="btn o" id="fb">${ico('search')}Buscar</button>`,`<button class="btn" id="bSop">${ico('description')}Doc. soporte</button>`);
  const g=grilla($('#grid'),{rows:[],cols:[{t:'No. Doc',v:c=>c.numero_factura||''},{t:'No. Compra',v:c=>c.id},{t:'Tipo documento',v:c=>c.tipo==='soporte'?'Documento soporte':'Factura de compra'},{t:'Nit',v:c=>c.terceros?.nit||''},{t:'Tercero',v:c=>c.terceros?.nombre||''},{t:'Fecha',v:c=>fecha(c.generado||c.creado)},{t:'Valor',v:c=>+c.total,h:c=>money(c.total),n:1},{t:'Bodega',v:c=>c.bodegas?.nombre||''},{t:'Tipo de costo',v:c=>c.tipo_costo==='antes'?'Antes de impuesto':'Después de impuesto'},{t:'AP',v:c=>c.estado==='generada'?'Sí':'No',h:c=>c.estado==='generada'?`<span class="mi" style="color:var(--ok)" title="Aplicada">check_circle</span>`:`<span class="tag w">Borrador</span>`}],
    edit:c=>{vista='compras';compra(c.id)}});
  const go=async()=>{let q=sb.from('compras').select('*,terceros(nit,nombre),bodegas(nombre)').gte('creado',new Date($('#fd').value+'T00:00').toISOString()).lte('creado',new Date($('#fh').value+'T23:59:59').toISOString()).order('id',{ascending:false}).limit(2000);if($('#fe').value)q=q.eq('estado',$('#fe').value);const {data,error}=await q;if(error)return err(error);
    const t=$('#fq').value.toLowerCase();g.set(data.filter(c=>!t||((c.terceros?.nombre||'')+(c.terceros?.nit||'')+(c.numero_factura||'')).toLowerCase().includes(t)))};
  $('#fb').onclick=go;$('#fq').onkeydown=e=>{if(e.key==='Enter')go()};$('#bNuevo').onclick=()=>compra(null,'compra');$('#bSop').onclick=()=>compra(null,'soporte');go()};

/* ---------- Traslados ---------- */
const trasladoForm=V.traslados;
V.traslados=async()=>{
  main.innerHTML=filtroUI('Filtrar traslados por',`<label>Bodega<select id="fbo"><option value="">Todas</option>${bodegas.map(b=>`<option value="${b.id}">${esc(b.nombre)}</option>`).join('')}</select></label><label>Fecha inicial<input id="fd" type="date" value="${iso(new Date(Date.now()-30*864e5))}"></label><label>Fecha final<input id="fh" type="date" value="${hoy()}"></label><button class="btn o" id="fb">${ico('search')}Buscar</button>`);
  const g=grilla($('#grid'),{rows:[],cols:[{t:'No. Traslado',v:t=>t.id},{t:'Bodega origen',v:t=>bnom(t.origen)},{t:'Bodega destino',v:t=>bnom(t.destino)},{t:'Fecha-hora',v:t=>fecha(t.fecha)},{t:'Artículos',v:t=>t.traslados.length,n:1},{t:'Valor',v:t=>+t.valor,h:t=>money(t.valor),n:1},{t:'Nota',v:t=>t.nota||''}],
    ver:t=>hojaTraslado(t)});
  const go=async()=>{const {data,error}=await sb.from('traslado_docs').select('*,traslados(producto_id,cantidad,costo,productos(nombre))').gte('fecha',new Date($('#fd').value+'T00:00').toISOString()).lte('fecha',new Date($('#fh').value+'T23:59:59').toISOString()).order('id',{ascending:false}).limit(2000);if(error)return err(error);const b=+$('#fbo').value;g.set(data.filter(t=>!b||t.origen===b||t.destino===b))};
  $('#fb').onclick=go;$('#bNuevo').onclick=async()=>{await trasladoForm();main.insertAdjacentHTML('afterbegin',`<button class="btn" id="tVol" style="margin-bottom:10px">${ico('arrow_back')}Volver a traslados realizados</button>`);$('#tVol').onclick=()=>V.traslados()};go()};

/* ================= DOCUMENTOS TAMAÑO CARTA E INFORMES (como Starlap) ================= */
const codDe=p=>p?.codigos?.[0]?.codigo||'';
const encabezado=titulo=>`<div class="hcab"><div class="hlogo">${cfg.logo?`<img src="${esc(cfg.logo)}" alt="">`:`<svg aria-hidden="true"><use href="#avx"/></svg><b>${esc(cfg.empresa||'VYNTARA')}</b>`}</div>
  <div class="hemp"><b>${esc(cfg.empresa||'')}</b><span>Nit. ${esc(cfg.nit||'')}${cfg.regimen_txt?' '+esc(cfg.regimen_txt):''}</span>${cfg.direccion?`<span>Dir. ${esc(cfg.direccion)}</span>`:''}${cfg.telefono?`<span>Teléfono ${esc(cfg.telefono)}</span>`:''}</div></div><div class="htit">${titulo}</div>`;
/* tabla del documento: cab=[{t,n(numérico),w}], filas=[[...]] */
const htabla=(cab,filas,pie='')=>`<table class="htab"><thead><tr>${cab.map(c=>`<th class="${c.n?'r':''}" ${c.w?`style="width:${c.w}"`:''}>${c.t}</th>`).join('')}</tr></thead><tbody>${filas.map(f=>f.sub?`<tr class="hsub"><td colspan="${cab.length}">${f.sub}</td></tr>`:`<tr>${f.map((v,i)=>`<td class="${cab[i]?.n?'r':''}">${cab[i]?.m&&v!==''?money(v):esc(v)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${cab.length}" class="muted">Sin datos para los filtros elegidos.</td></tr>`}</tbody>${pie}</table>`;
let hojaFilas=[];
/* visor: igual al de Starlap (Exportar a excel / Exportar a PDF / Cerrar) */
function verHoja({titulo='Informe documento',nombre='informe',html,filas,email,botones=[]}){hojaFilas=filas||[];
  let v=$('#hojaV');if(!v){document.body.insertAdjacentHTML('beforeend',`<div id="hojaV"><div class="hv"><div class="mh"><span id="hvT"></span><button id="hvX" aria-label="Cerrar">×</button></div><div class="hvb" id="hvB"></div><div class="hvp"><div class="hoja" id="hvH"></div></div><div class="mfoot"><button class="btn p" id="hvC">Cerrar</button></div></div></div>`);v=$('#hojaV');
    $('#hvX').onclick=$('#hvC').onclick=()=>v.style.display='none';v.addEventListener('click',e=>{if(e.target===v)v.style.display='none'});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&v.style.display==='grid')v.style.display='none'})}
  $('#hvT').textContent=titulo;$('#hvH').innerHTML=html;
  $('#hvB').innerHTML=(filas?`<button class="btn p" id="hvE">${ico('download')}Exportar a excel</button>`:'')+`<button class="btn p" id="hvP">${ico('picture_as_pdf')}Exportar a PDF</button>`+(email!==undefined?`<button class="btn p" id="hvM">${ico('send')}Enviar al email</button>`:'')+botones.map((b,i)=>`<button class="btn" data-hb="${i}">${ico(b.i)}${b.t}</button>`).join('');
  $('#hvB').querySelectorAll('[data-hb]').forEach(x=>x.onclick=()=>botones[+x.dataset.hb].f());
  $('#hvE')&&($('#hvE').onclick=()=>hojaFilas.length?csv(nombre,hojaFilas):toast('No hay datos'));
  $('#hvP').onclick=()=>{const t=$('#ticket');t.hidden=false;t.className='hoja';t.innerHTML=$('#hvH').innerHTML;const pg=document.createElement('style');pg.textContent='@page{size:letter;margin:12mm}';document.head.appendChild(pg);const tt=document.title;document.title=nombre;try{window.print()}catch{}setTimeout(()=>{t.hidden=true;t.className='';pg.remove();document.title=tt},800)};
  $('#hvM')&&($('#hvM').onclick=()=>{const a=prompt('Correo de destino',email||'');if(!a)return;location.href=`mailto:${encodeURIComponent(a)}?subject=${encodeURIComponent(titulo+' '+nombre)}&body=${encodeURIComponent('Adjunto '+nombre+'. Use "Exportar a PDF" para guardar el archivo y adjuntarlo.')}`});
  v.style.display='grid'}

/* documento de traslado (carta, valorizado y con firmas) */
function hojaTraslado(t){const its=t.traslados||[];const tot=its.reduce((s,x)=>s+x.cantidad*(x.costo||0),0);
  verHoja({titulo:'Traslado No. '+t.id,nombre:'traslado_'+t.id,email:'',filas:[['codigo','articulo','cantidad','valor unitario','total'],...its.map(x=>[codDe(cat.prods.get(x.producto_id)),x.productos?.nombre||'',+x.cantidad,+(x.costo||0),x.cantidad*(x.costo||0)])],
    html:encabezado('Traslado entre Bodegas')+`<div class="hdat"><span><b>No. Traslado:</b> ${t.id}</span><span><b>Fecha:</b> ${fecha(t.fecha)}</span><span><b>Bodega origen:</b> ${esc(bnom(t.origen))}</span><span><b>Bodega destino:</b> ${esc(bnom(t.destino))}</span>${t.nota?`<span style="grid-column:1/-1"><b>Observación:</b> ${esc(t.nota)}</span>`:''}</div>`+
      htabla([{t:'Código',w:'16%'},{t:'Artículo'},{t:'Cantidad',n:1,w:'10%'},{t:'Valor unitario',n:1,m:1,w:'14%'},{t:'Total',n:1,m:1,w:'14%'}],its.map(x=>[codDe(cat.prods.get(x.producto_id)),x.productos?.nombre||'',+x.cantidad,+(x.costo||0),x.cantidad*(x.costo||0)]),`<tfoot><tr><td colspan="3"></td><td class="r"><b>Total traslado</b></td><td class="r"><b>${money(tot)}</b></td></tr></tfoot>`)+
      `<div class="hfir"><div>Entrega<br><small>${esc(bnom(t.origen))}</small></div><div>Recibe<br><small>${esc(bnom(t.destino))}</small></div></div>`})}
/* orden de pedido en carta */
function hojaPedido(d,botones){const its=d.pedido_items||[];
  const tdoc=({cotizacion:'Cotización',apartado:'Apartado'})[d.tipo]||'Pedido';
  verHoja({botones,titulo:tdoc+' No. '+d.consecutivo,nombre:'pedido_'+d.consecutivo,email:d.terceros?.email||'',filas:[['codigo','cantidad','articulo','imp','v unitario','total'],...its.map(i=>[codDe(cat.prods.get(i.producto_id)),+i.cantidad,i.nombre,+i.iva||0,+i.precio,i.cantidad*i.precio])],
    html:encabezado(d.tipo==='cotizacion'?'Cotización':d.tipo==='apartado'?'Apartado':'Orden de pedido')+`<div class="hdat"><span><b>No.:</b> ${d.consecutivo}</span>${d.vence?`<span><b>${d.tipo==='apartado'?'Retirar antes de':'Válida hasta'}:</b> ${esc(d.vence)}</span>`:''}<span><b>Fecha:</b> ${fecha(d.fecha)}</span><span><b>Nombre:</b> ${esc(d.terceros?.nombre||'CONSUMIDOR FINAL')}</span><span><b>Cédula-Nit:</b> ${esc(d.terceros?.nit||'')}</span><span><b>Sede:</b> ${esc(bnom(d.bodega_id))}</span><span><b>Vendedor:</b> ${esc(d.vendedores?.nombre||'')}</span>${d.nota?`<span style="grid-column:1/-1"><b>Observación:</b> ${esc(d.nota)}</span>`:''}</div>`+
      htabla([{t:'Código',w:'16%'},{t:'Cantidad',n:1,w:'9%'},{t:'Nombre artículo'},{t:'Imp',n:1,w:'6%'},{t:'V. Unitario',n:1,m:1,w:'13%'},{t:'Total',n:1,m:1,w:'13%'}],its.map(i=>[codDe(cat.prods.get(i.producto_id)),+i.cantidad,i.nombre,+i.iva||0,+i.precio,i.cantidad*i.precio]),`<tfoot><tr><td colspan="4"></td><td class="r"><b>Total</b></td><td class="r"><b>${money(d.total)}</b></td></tr>${d.tipo==='apartado'?`<tr><td colspan="4"></td><td class="r">Abonado</td><td class="r">${money(d.abonado)}</td></tr><tr><td colspan="4"></td><td class="r"><b>Saldo</b></td><td class="r"><b>${money(d.total-d.abonado)}</b></td></tr>`:''}</tfoot>`)+(d.tipo==='cotizacion'?'<p class="muted">Precios sujetos a disponibilidad de inventario.</p>':'')})}

if(MODO==='admin'){
const infViejo=V.informes;
V.informes=async()=>{
  main.innerHTML=`<div class="fcard"><div class="ibots">${[['1- Documentos realizados','manage_search'],['2- Cambio de precios','currency_exchange'],['3-Existencias','inventory_2'],['4-Traslados realizados','move_down'],['5-Kardex','history']].map(([t,i],n)=>`<button class="btn p" data-r="${n+1}">${t}${ico(i)}</button>`).join('')}<button class="btn" data-r="0">${ico('insights')}Más informes y gráficas</button></div></div>`;
  main.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>+b.dataset.r?filtros(+b.dataset.r):infViejo())};
const ini=()=>iso(new Date(new Date().getFullYear(),new Date().getMonth(),1));
const bodOpts=(todas='Todas')=>`<option value="">${todas}</option>`+bodegas.map(b=>`<option value="${b.id}">${esc(b.nombre)}</option>`).join('');
const rango=()=>[new Date($('#rD').value+'T00:00').toISOString(),new Date($('#rH').value+'T23:59:59').toISOString()];
const fechas=`<div class="row"><label>Fecha inicial<input id="rD" type="date" value="${ini()}"></label><label>Fecha final<input id="rH" type="date" value="${hoy()}"></label></div>`;
const obl='<p class="obl">Los campos con (*) son obligatorios</p>';
async function todas(q){let all=[],i=0;for(;;){const {data,error}=await q().range(i,i+999);if(error)throw error;all=all.concat(data);if(data.length<1000||all.length>=50000)break;i+=1000}return all}
/* buscador de artículo dentro del filtro (0-Todos) */
function campoArticulo(){const l=$('#rA');let sel=null;const dl=$('#rAl');
  l.oninput=()=>{const q=l.value.trim().toLowerCase();sel=null;if(q.length<2){dl.innerHTML='';return}const r=[];for(const p of cat.prods.values()){if(p.nombre.toLowerCase().includes(q)||codDe(p).startsWith(q)){r.push(p);if(r.length>30)break}}dl.innerHTML=r.map(p=>`<option value="${esc(codDe(p)+' - '+p.nombre)}">`).join('')};
  l.onchange=()=>{const c=l.value.split(' - ')[0];sel=[...cat.prods.values()].find(p=>codDe(p)===c)||null};l.onfocus=()=>l.select();
  return ()=>l.value.trim()===''||l.value==='0-Todos'?null:sel}
const artUI=`<label style="flex:2">Artículo<input id="rA" value="0-Todos" list="rAl" autocomplete="off" placeholder="Código o nombre"><datalist id="rAl"></datalist></label>`;

function filtros(n){
  if(n===1){modal(`<h2>Informe documentos realizados</h2>${obl}${fechas}<div class="row gap"><label>Tipo de documento *<select id="rT"><option value="ventas">D.E. / P.O.S. (ventas de caja)</option><option value="devoluciones">NOTA CRÉDITO (devoluciones)</option><option value="compra">COMPRA</option><option value="soporte">DOCUMENTO SOPORTE</option><option value="borrador">BORRADOR COMPRA</option><option value="pedidos">PEDIDO</option><option value="anuladas">FACTURAS ANULADAS</option></select></label><label>Tercero<input id="rTe" placeholder="Nit o nombre (vacío = todos)"></label></div>
    <div class="row gap"><label class="chk"><input type="checkbox" id="rDa"> Detallado por artículo</label><label class="chk"><input type="checkbox" id="rDt"> Detallado por tarifas de IVA</label></div><div class="row gap"><label>Bodega *<select id="rB">${bodOpts()}</select></label><label>Categoría *<select id="rC"><option value="">Todas</option>${cats.map(c=>`<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}</select></label></div><div class="mfoot"><button class="btn p" id="rV">${ico('visibility')}Ver informe</button></div>`);$('#rV').onclick=()=>r1()}
  if(n===2){modal(`<h2>Informe cambio de precios</h2>${fechas}<div class="row gap">${artUI}<label>Tipo de precio<select id="rP"><option value="">Todos</option><option value="baja">$ anterior mayor a nuevo (bajó)</option><option value="sube">$ anterior menor a nuevo (subió)</option></select></label></div><div class="mfoot"><button class="btn p" id="rV">${ico('visibility')}Ver informe</button></div>`);const a=campoArticulo();$('#rV').onclick=()=>r2(a())}
  if(n===3){modal(`<h2>Informe de existencias</h2><div class="row"><label>Seleccione la bodega *<select id="rB">${bodOpts('Todas las bodegas')}</select></label><label>Categoría<select id="rC"><option value="">Todas</option>${cats.map(c=>`<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}</select></label></div><div class="row gap"><label class="chk"><input type="checkbox" id="rS" checked> Solo artículos con existencias</label><label class="chk"><input type="checkbox" id="rN"> Solo existencias negativas</label></div><div class="mfoot"><button class="btn p" id="rV">${ico('visibility')}Ver informe</button></div>`);$('#rB').value=bodega||'';$('#rV').onclick=()=>r3()}
  if(n===4){modal(`<h2>Informe Traslados</h2>${obl}${fechas}<div class="row gap"><label>Bodega origen *<select id="rO">${bodOpts()}</select></label><label>Bodega destino *<select id="rDe">${bodOpts()}</select></label></div><div class="row gap"><label class="chk"><input type="checkbox" id="rDa"> Detallado por artículo</label></div><div class="mfoot"><button class="btn p" id="rV">${ico('visibility')}Ver informe</button></div>`);$('#rV').onclick=()=>r4()}
  if(n===5){modal(`<h2>Informe Kardex</h2>${obl}${fechas}<div class="row gap"><label>Seleccione la bodega *<select id="rB">${bodOpts()}</select></label>${artUI}</div><div class="mfoot"><button class="btn p" id="rV">${ico('visibility')}Ver informe</button></div>`);$('#rB').value=bodega||'';const a=campoArticulo();$('#rV').onclick=()=>r5(a())}}
const cargando=async f=>{const b=$('#rV');b.disabled=true;b.innerHTML=ico('hourglass_top')+'Generando…';try{await f()}catch(e){err(e)}finally{b.disabled=false;b.innerHTML=ico('visibility')+'Ver informe'}};
const periodo=()=>`<div class="hper">Entre ${$('#rD').value} y ${$('#rH').value}</div>`;

/* 1 - documentos realizados */
const r1=()=>cargando(async()=>{const [d,h]=rango(),tipo=$('#rT').value,b=+$('#rB').value||null,cg=+$('#rC').value||null,te=$('#rTe').value.trim().toLowerCase(),det=$('#rDa').checked,tar=$('#rDt').checked;
  let docs=[];const tNom=$('#rT').selectedOptions[0].text;
  if(tipo==='ventas'||tipo==='anuladas'){const vs=await todas(()=>{let q=sb.from('ventas').select('id,consecutivo,prefijo,numero,fecha,total,cliente_id,bodega_id,estado,venta_items(producto_id,nombre,cantidad,precio,iva)').eq('estado',tipo==='ventas'?'activa':'anulada').gte('fecha',d).lte('fecha',h).order('id');if(b)q=q.eq('bodega_id',b);return q});
    const ids=[...new Set(vs.map(v=>v.cliente_id).filter(Boolean))];const ter={};for(let i=0;i<ids.length;i+=300){const {data}=await sb.from('terceros').select('id,nit,nombre').in('id',ids.slice(i,i+300));(data||[]).forEach(t=>ter[t.id]=t)}
    docs=vs.map(v=>({pre:v.prefijo||'POS',no:v.numero||v.consecutivo,f:v.fecha,nit:ter[v.cliente_id]?.nit||'222222222222',nom:ter[v.cliente_id]?.nombre||'CONSUMIDOR FINAL',its:v.venta_items.map(i=>({pid:i.producto_id,n:i.nombre,q:+i.cantidad,v:+i.precio,iva:+i.iva||0}))}))}
  if(tipo==='devoluciones'){const ds=await todas(()=>{let q=sb.from('devoluciones').select('*,ventas(consecutivo,prefijo,numero),devolucion_items(producto_id,cantidad,precio)').gte('fecha',d).lte('fecha',h).order('id');if(b)q=q.eq('bodega_id',b);return q});
    docs=ds.map(x=>({pre:'NC',no:x.id,f:x.fecha,nit:'',nom:'Devolución de la factura '+(x.ventas?.numero||x.ventas?.consecutivo||''),its:(x.devolucion_items||[]).map(i=>({pid:i.producto_id,n:cat.prods.get(i.producto_id)?.nombre||'#'+i.producto_id,q:+i.cantidad,v:+i.precio,iva:+cat.prods.get(i.producto_id)?.iva||0})),tot:+x.total}))}
  if(['compra','soporte','borrador'].includes(tipo)){const cs=await todas(()=>{let q=sb.from('compras').select('id,numero_factura,tipo,estado,total,creado,generado,bodega_id,terceros(nit,nombre),compra_items(producto_id,cantidad,costo,iva,productos(nombre))').order('id');
      q=tipo==='borrador'?q.eq('estado','borrador').gte('creado',d).lte('creado',h):q.eq('estado','generada').eq('tipo',tipo).gte('generado',d).lte('generado',h);if(b)q=q.eq('bodega_id',b);return q});
    docs=cs.map(c=>({pre:c.tipo==='soporte'?'DS':'C',no:c.numero_factura||c.id,f:c.generado||c.creado,nit:c.terceros?.nit||'',nom:c.terceros?.nombre||'',its:c.compra_items.map(i=>({pid:i.producto_id,n:i.productos?.nombre||'',q:+i.cantidad,v:+i.costo*(1+(+i.iva||0)/100),iva:+i.iva||0})),tot:+c.total}))}
  if(tipo==='pedidos'){const ps=await todas(()=>{let q=sb.from('pedidos').select('consecutivo,fecha,total,bodega_id,estado,terceros(nit,nombre),pedido_items(producto_id,nombre,cantidad,precio,iva)').gte('fecha',d).lte('fecha',h).neq('estado','anulado').order('id');if(b)q=q.eq('bodega_id',b);return q});
    docs=ps.map(p=>({pre:'PED',no:p.consecutivo,f:p.fecha,nit:p.terceros?.nit||'',nom:p.terceros?.nombre||'CONSUMIDOR FINAL',its:p.pedido_items.map(i=>({pid:i.producto_id,n:i.nombre,q:+i.cantidad,v:+i.precio,iva:+i.iva||0}))}))}
  if(te)docs=docs.filter(x=>(x.nit+' '+x.nom).toLowerCase().includes(te));
  if(cg)docs.forEach(x=>{x.its=x.its.filter(i=>cat.prods.get(i.pid)?.categoria_id===cg)});if(cg)docs=docs.filter(x=>x.its.length);
  docs.forEach(x=>{x.total=cg||x.tot===undefined?x.its.reduce((s,i)=>s+i.q*i.v,0):x.tot});
  const dt=x=>new Date(x.f),tot=docs.reduce((s,x)=>s+x.total,0);
  const cab=[{t:'Prefijo',w:'7%'},{t:'No. Doc',w:'8%'},{t:'Tipo'},{t:'Fecha',w:'9%'},{t:'Hora',w:'9%'},{t:'Nit',w:'11%'},{t:'Nombre cliente'},{t:'Total documento',n:1,m:1,w:'12%'}];
  const filas=[];const csvF=[['prefijo','no doc','tipo','fecha','hora','nit','nombre','total']];
  docs.forEach(x=>{const r=[x.pre,x.no,tNom.split(' (')[0],iso(dt(x)),dt(x).toLocaleTimeString('es-CO'),x.nit,x.nom,x.total];filas.push(r);csvF.push(r);
    if(det)x.its.forEach(i=>{filas.push({sub:`<span>${esc(codDe(cat.prods.get(i.pid)))}</span><span>${esc(i.n)}</span><span>${i.q} x ${money(i.v)}</span><span>IVA ${i.iva}%</span><b>${money(i.q*i.v)}</b>`});csvF.push(['','','','','','',' '+codDe(cat.prods.get(i.pid))+' '+i.n+' x'+i.q,i.q*i.v])})});
  let extra='';if(tar){const m={};docs.forEach(x=>x.its.forEach(i=>{const t=m[i.iva]||(m[i.iva]={b:0,t:0});const v=i.q*i.v;t.t+=v;t.b+=v/(1+i.iva/100)}));
    extra='<div class="htit s">Resumen por tarifas de IVA</div>'+htabla([{t:'Tarifa'},{t:'Base',n:1,m:1},{t:'IVA',n:1,m:1},{t:'Total',n:1,m:1}],Object.entries(m).sort((a,b)=>a[0]-b[0]).map(([k,v])=>[+k?'IVA '+k+'%':'Excluido / exento',v.b,v.t-v.b,v.t]))}
  verHoja({nombre:'documentos_realizados',filas:csvF,html:encabezado('Lista de documentos realizados — '+esc(tNom))+periodo()+htabla(cab,filas,`<tfoot><tr><td colspan="6"></td><td class="r"><b>${docs.length} documentos · Total</b></td><td class="r"><b>${money(tot)}</b></td></tr></tfoot>`)+extra})});

/* 2 - cambio de precios */
const r2=art=>cargando(async()=>{const [d,h]=rango(),tp=$('#rP').value;
  let ph=await todas(()=>{let q=sb.from('precio_historial').select('*').gte('fecha',d).lte('fecha',h).order('id');if(art)q=q.eq('producto_id',art.id);return q});
  const p1=(x,k)=>+(x[k]?.[0]||0);if(tp==='baja')ph=ph.filter(x=>p1(x,'precios_ant')>p1(x,'precios_nuevos'));if(tp==='sube')ph=ph.filter(x=>p1(x,'precios_ant')<p1(x,'precios_nuevos'));
  const falt=[...new Set(ph.map(x=>x.producto_id).filter(id=>!cat.prods.has(id)))];const otros={};for(let i=0;i<falt.length;i+=300){const {data}=await sb.from('productos').select('id,nombre,codigos(codigo)').in('id',falt.slice(i,i+300));(data||[]).forEach(p=>otros[p.id]=p)}
  const pr=id=>cat.prods.get(id)||otros[id]||{};const desc=o=>!o?'Cambio de precio':/compra/i.test(o)?o.replace(/^compra/i,'Cambio precio en Compra No.'):/manual|art/i.test(o)?'Cambio precio en datos del artículo':o;
  const util=(x,k,c)=>{const pv=p1(x,k),cs=+x[c]||0;return pv&&cs?Math.round((pv-cs)/pv*1000)/10:0};
  const rows=ph.map(x=>[codDe(pr(x.producto_id)),pr(x.producto_id).nombre||'',desc(x.origen),fecha(x.fecha),+(x.precios_ant?.[0]||0),+(x.precios_ant?.[1]||0),+(x.precios_ant?.[2]||0),+(x.precios_nuevos?.[0]||0),+(x.precios_nuevos?.[1]||0),+(x.precios_nuevos?.[2]||0),+x.costo_ant||0,+x.costo_nuevo||0]);
  verHoja({nombre:'cambio_de_precios',filas:[['codigo','articulo','descripcion','fecha y hora','precio ant 1','precio ant 2','precio ant 3','precio nuevo 1','precio nuevo 2','precio nuevo 3','costo ant','costo nuevo'],...rows],
    html:encabezado(`Lista de artículos con cambio de precio entre ${$('#rD').value} al ${$('#rH').value}`)+`<div class="hmini">`+htabla([{t:'Código'},{t:'Artículo'},{t:'Descripción'},{t:'Fecha y hora'},{t:'Precio Ant 1',n:1,m:1},{t:'Precio Ant 2',n:1,m:1},{t:'Precio Ant 3',n:1,m:1},{t:'Precio Nuevo 1',n:1,m:1},{t:'Precio Nuevo 2',n:1,m:1},{t:'Precio Nuevo 3',n:1,m:1},{t:'Costo Ant',n:1,m:1},{t:'Costo Nuevo',n:1,m:1}],rows)+`</div><p class="muted">${rows.length} cambios.</p>`})});

/* 3 - existencias */
const r3=()=>cargando(async()=>{const b=+$('#rB').value||null,cg=+$('#rC').value||null,solo=$('#rS').checked,neg=$('#rN').checked;
  const ex=await todas(()=>{let q=sb.from('existencias').select('producto_id,bodega_id,cantidad');if(b)q=q.eq('bodega_id',b);return q});
  const st={};ex.forEach(x=>st[x.producto_id]=(st[x.producto_id]||0)+ +x.cantidad);
  let ps=[...cat.prods.values()].filter(p=>!cg||p.categoria_id===cg);if(solo)ps=ps.filter(p=>(st[p.id]||0)!==0);if(neg)ps=ps.filter(p=>(st[p.id]||0)<0);ps.sort((a,c)=>a.nombre.localeCompare(c.nombre));
  const cn=id=>cats.find(c=>c.id===id)?.nombre||'';const cd=p=>p.costo*(1+p.iva/100);
  const rows=ps.map(p=>[codDe(p),p.nombre,cn(p.categoria_id),p.unidad||'Und',Math.round((st[p.id]||0)*1000)/1000,cd(p),(st[p.id]||0)*cd(p),+p.precios?.[0]||0,(st[p.id]||0)*(+p.precios?.[0]||0)]);
  const tc=rows.reduce((s,r)=>s+Math.max(0,r[6]),0),tv=rows.reduce((s,r)=>s+Math.max(0,r[8]),0);
  verHoja({nombre:'existencias_'+(bnom(b)||'todas'),filas:[['codigo','articulo','categoria','und','stock','costo con iva','total costo','precio 1','total precio'],...rows],
    html:encabezado('Informe de existencias — '+esc(bnom(b)||'Todas las bodegas'))+`<div class="hper">Generado ${new Date().toLocaleString('es-CO')}</div>`+htabla([{t:'Código',w:'13%'},{t:'Artículo'},{t:'Categoría'},{t:'Und',w:'5%'},{t:'Stock',n:1,w:'7%'},{t:'Costo',n:1,m:1},{t:'Total costo',n:1,m:1},{t:'Precio 1',n:1,m:1},{t:'Total precio',n:1,m:1}],rows,`<tfoot><tr><td colspan="5"><b>${rows.length} artículos</b></td><td></td><td class="r"><b>${money(tc)}</b></td><td></td><td class="r"><b>${money(tv)}</b></td></tr></tfoot>`)})});

/* 4 - traslados realizados */
const r4=()=>cargando(async()=>{const [d,h]=rango(),o=+$('#rO').value||null,de=+$('#rDe').value||null,det=$('#rDa').checked;
  const tr=await todas(()=>{let q=sb.from('traslado_docs').select('*,traslados(producto_id,cantidad,costo,productos(nombre))').gte('fecha',d).lte('fecha',h).order('id');if(o)q=q.eq('origen',o);if(de)q=q.eq('destino',de);return q});
  const filas=[],csvF=[['no','bodega origen','bodega destino','fecha','nota','valor']];
  tr.forEach(t=>{const r=[t.id,bnom(t.origen),bnom(t.destino),iso(new Date(t.fecha)),t.nota||'',+t.valor];filas.push(r);csvF.push(r);if(det)t.traslados.forEach(x=>{filas.push({sub:`<span>${esc(codDe(cat.prods.get(x.producto_id)))}</span><span>${esc(x.productos?.nombre||'')}</span><span>${+x.cantidad} x ${money(x.costo||0)}</span><span></span><b>${money(x.cantidad*(x.costo||0))}</b>`});csvF.push(['','','','',' '+(x.productos?.nombre||'')+' x'+(+x.cantidad),x.cantidad*(x.costo||0)])})});
  verHoja({nombre:'traslados_realizados',filas:csvF,html:encabezado('Informe de Traslados realizados')+`<div class="hper">Traslados entre bodega origen: ${esc(bnom(o)||'Todas')} a bodega destino: ${esc(bnom(de)||'Todas')} de ${$('#rD').value} a ${$('#rH').value}</div>`+
    htabla([{t:'No.',w:'8%'},{t:'Bodega origen'},{t:'Bodega destino'},{t:'Fecha',w:'11%'},{t:'Nota'},{t:'Valor',n:1,m:1,w:'13%'}],filas,`<tfoot><tr><td colspan="4"><b>${tr.length} traslados</b></td><td class="r"><b>Total</b></td><td class="r"><b>${money(tr.reduce((s,t)=>s+ +t.valor,0))}</b></td></tr></tfoot>`)})});

/* 5 - kardex con stock anterior y stock resultante */
const r5=art=>cargando(async()=>{const [d,h]=rango(),b=+$('#rB').value||null;
  if(!art&&!b)return toast('Elija una bodega o un artículo');
  const mv=await todas(()=>{let q=sb.from('movimientos').select('id,producto_id,bodega_id,fecha,tipo,cantidad,referencia').gte('fecha',d).order('id');if(b)q=q.eq('bodega_id',b);if(art)q=q.eq('producto_id',art.id);return q});
  const pids=[...new Set(mv.map(m=>m.producto_id))];const st={};
  for(let i=0;i<pids.length;i+=300){let q=sb.from('existencias').select('producto_id,bodega_id,cantidad').in('producto_id',pids.slice(i,i+300));if(b)q=q.eq('bodega_id',b);const {data}=await q;(data||[]).forEach(x=>st[x.producto_id+'_'+x.bodega_id]=+x.cantidad)}
  for(let i=mv.length-1;i>=0;i--){const m=mv[i],k=m.producto_id+'_'+m.bodega_id;m.desp=st[k]||0;m.ant=m.desp-(+m.cantidad);st[k]=m.ant}
  const hh=new Date(h);const nom={tipo:{venta:'Venta',compra:'Compra',traslado_sal:'Traslado salida',traslado_ent:'Traslado entrada',ajuste:'Ajuste',devolucion:'Devolución',anulacion:'Anulación'}};
  const rows=mv.filter(m=>new Date(m.fecha)<=hh).map(m=>{const p=cat.prods.get(m.producto_id)||{};const f=new Date(m.fecha);return [codDe(p),p.nombre||'#'+m.producto_id,Math.round(m.ant*1000)/1000,Math.round(m.desp*1000)/1000,(+m.cantidad>0?'+':'')+(+m.cantidad),iso(f),f.toLocaleTimeString('es-CO'),m.referencia||(nom.tipo[m.tipo]||(m.tipo||'').replace(/^./,c=>c.toUpperCase())),bnom(m.bodega_id)]});
  verHoja({nombre:'kardex',filas:[['codigo','articulo','stock ant','stock','cantidad','fecha','hora','observacion','bodega'],...rows],
    html:encabezado('Informe de kardex')+`<div class="hper">Generado: ${new Date().toLocaleString('es-CO')} · ${$('#rD').value} a ${$('#rH').value}${art?' · '+esc(art.nombre):''}</div>`+htabla([{t:'Código V',w:'12%'},{t:'Artículo'},{t:'Stock Ant',n:1},{t:'Stock',n:1},{t:'Cantidad',n:1},{t:'Fecha'},{t:'Hora'},{t:'Observación'},{t:'Bodega'}],rows)})});

}

/* ================= VYNTARA · DUEÑO: supermercados clientes ================= */
V.empresas=async()=>{if(!yo.dueno)return ir('bandeja');
  const [{data:es,error},{data:us}]=await Promise.all([sb.from('empresas').select('*').order('id'),sb.from('perfiles').select('id,nombre,rol,empresa_id,bodega_id,dueno')]);if(error)return err(error);
  const n=id=>(us||[]).filter(u=>u.empresa_id===id&&u.rol!=='pendiente').length,pe=id=>(us||[]).filter(u=>u.empresa_id===id&&u.rol==='pendiente').length;
  const sinEmp=(us||[]).filter(u=>!u.empresa_id&&!u.dueno);
  main.innerHTML=filtroUI('Supermercados clientes',`<p class="muted" style="margin:6px 0 0;flex:1 1 100%">Cada supermercado tiene un <b>código</b>. Su personal se registra en la entrada con "Crear usuario nuevo" y ese código; el administrador del supermercado (o usted) lo aprueba. Para dar soporte, use "Entrar" y verá el sistema como ese supermercado.</p>`)+(sinEmp.length?`<div class="alertas"><button class="w">${ico('warning')}${sinEmp.length} usuario(s) registrados sin código de supermercado: ${esc(sinEmp.map(u=>u.nombre).join(', '))}. Asígnelos desde "Usuarios" del supermercado.</button></div>`:'');
  grilla($('#grid'),{rows:es,cols:[{t:'No.',v:e=>e.id},{t:'Supermercado',v:e=>e.nombre,h:e=>`<b>${esc(e.nombre)}</b>${e.id===yo.empresa_id?' <span class="tag ok">Usted está aquí</span>':''}`},{t:'NIT',v:e=>e.nit||''},{t:'Código',v:e=>e.codigo,h:e=>`<code>${esc(e.codigo)}</code>`},{t:'Tipo',v:e=>e.tipo==='restaurante'?'Restaurante':'Supermercado'},{t:'Plan',v:e=>e.plan},{t:'Usuarios',v:e=>n(e.id),n:1},{t:'Por aprobar',v:e=>pe(e.id),h:e=>pe(e.id)?`<span class="tag w">${pe(e.id)}</span>`:'0',n:1},{t:'Contacto',v:e=>[e.contacto,e.telefono].filter(Boolean).join(' · ')},{t:'Estado',v:e=>e.activa?'Activo':'Suspendido',h:e=>e.activa?'<span class="tag ok">Activo</span>':'<span class="tag">Suspendido</span>'}],
    edit:e=>formEmpresa(e),ver:e=>usuariosEmpresa(e,us||[])});
  $('#bNuevo').onclick=()=>formEmpresa(null)};
function formEmpresa(e){const nuevo=!e;e=e||{plan:'supermercado',activa:true};
  modal(`<h2>${nuevo?'Supermercado nuevo':'Editar '+esc(e.nombre)}</h2><div class="row"><label style="flex:2 1 260px">Nombre *<input id="eN" value="${esc(e.nombre||'')}"></label><label>NIT<input id="eT" value="${esc(e.nit||'')}"></label><label>Código para registrarse *<input id="eC" value="${esc(e.codigo||'')}" ${nuevo?'':'disabled'} placeholder="Ej. LAESTRELLA"></label></div>
  <div class="row gap"><label>Tipo de negocio<select id="eTi">${[['supermercado','Supermercado / tienda'],['restaurante','Restaurante']].map(([k,t])=>`<option value="${k}" ${k===(e.tipo||'supermercado')?'selected':''}>${t}</option>`).join('')}</select></label><label>Plan<select id="eP">${[['basico','Básico'],['negocio','Negocio'],['supermercado','Supermercado']].map(([k,t])=>`<option value="${k}" ${k===e.plan?'selected':''}>${t}</option>`).join('')}</select></label><label>Contacto<input id="eK" value="${esc(e.contacto||'')}"></label><label>Teléfono<input id="eF" value="${esc(e.telefono||'')}"></label><label style="flex:2 1 220px">Correo<input id="eM" type="email" value="${esc(e.email||'')}"></label></div>
  <div class="row gap"><label style="flex:1 1 100%">Notas (contrato, pagos, etc.)<input id="eO" value="${esc(e.notas||'')}"></label>${nuevo?'':`<label class="chk"><input type="checkbox" id="eA" ${e.activa?'checked':''}> Servicio activo (si lo quita, nadie de ese supermercado puede entrar)</label>`}</div>
  <div class="mfoot">${nuevo?'':`<button class="btn" id="eE">${ico('login')}Entrar a este supermercado</button>`}<button class="btn p" id="eG">${ico('save')}Guardar</button></div>`);
  if(nuevo)$('#eN').oninput=()=>{$('#eC').value=$('#eN').value.toUpperCase().normalize('NFD').replace(/[^A-Z0-9]/g,'').slice(0,14)};
  $('#eG').onclick=async()=>{const nom=$('#eN').value.trim(),cod=$('#eC').value.trim().toUpperCase().replace(/\s+/g,'');if(!nom||!cod)return toast('Nombre y código son obligatorios');$('#eG').disabled=true;
    let id=e.id;if(nuevo){const {data,error}=await sb.rpc('crear_empresa',{p_nombre:nom,p_nit:$('#eT').value,p_codigo:cod,p_plan:$('#eP').value,p_tipo:$('#eTi').value});if(error){$('#eG').disabled=false;return err(/duplicate|unique/.test(error.message)?'Ese código ya existe, use otro':error)}id=data}
    const {error}=await sb.from('empresas').update({nombre:nom.toUpperCase(),nit:$('#eT').value.trim()||null,plan:$('#eP').value,tipo:$('#eTi').value,contacto:$('#eK').value.trim()||null,telefono:$('#eF').value.trim()||null,email:$('#eM').value.trim()||null,notas:$('#eO').value.trim()||null,...(nuevo?{}:{activa:$('#eA').checked})}).eq('id',id);if(error){$('#eG').disabled=false;return err(error)}
    cerrar();toast(nuevo?'Supermercado creado. Código para registrarse: '+cod:'Guardado');V.empresas()};
  $('#eE')&&($('#eE').onclick=()=>entrarEmpresa(e))}
async function entrarEmpresa(e){if(cola().length)return toast('Hay ventas sin subir en este equipo. Espere a tener internet.');
  const {error}=await sb.from('perfiles').update({empresa_id:e.id,bodega_id:null}).eq('id',yo.id);if(error)return err(error);toast('Entrando a '+e.nombre+'…');setTimeout(()=>{location.hash='bandeja';location.reload()},600)}
function usuariosEmpresa(e,us){const R={admin:'Administrador',compras:'Compras',cajero:'Cajero',pendiente:'Pendiente de aprobar'};const l=us.filter(u=>u.empresa_id===e.id||(!u.empresa_id&&!u.dueno));
  modal(`<h2>Usuarios de ${esc(e.nombre)}</h2><p class="muted">Código para registrarse: <b>${esc(e.codigo)}</b></p><table><thead><tr><th>Nombre</th><th>Rol</th><th></th></tr></thead>${l.map(u=>`<tr><td>${esc(u.nombre)}${u.empresa_id?'':' <span class="tag w">sin supermercado</span>'}${u.dueno?' <span class="tag ok">dueño</span>':''}</td><td><select data-u="${u.id}">${Object.entries(R).map(([k,n])=>`<option value="${k}" ${k===u.rol?'selected':''}>${n}</option>`).join('')}</select></td><td>${u.dueno?'':`<button class="btn s" data-g="${u.id}">Guardar</button>`}</td></tr>`).join('')||'<tr><td colspan="3" class="muted">Nadie se ha registrado con ese código todavía.</td></tr>'}</table>`);
  $('#mBody').querySelectorAll('[data-g]').forEach(b=>b.onclick=async()=>{const id=b.dataset.g,rol=$('#mBody').querySelector(`[data-u="${id}"]`).value;const {error}=await sb.from('perfiles').update({rol,empresa_id:e.id}).eq('id',id);if(error)return err(error);toast('Usuario actualizado');b.textContent='✓'})}

/* ================= MODO RESTAURANTE: solo para empresas con tipo de negocio "restaurante" =================
   Los supermercados no ven nada de esto. Mesas = pedidos pendientes con nota "MESA n"; la receta de cada plato
   es el artículo compuesto (al vender un plato se descuentan sus ingredientes). */
const esResto=()=>empresa?.tipo==='restaurante';
const esInsumo=p=>/INGREDIENTE|INSUMO/i.test(cats.find(c=>c.id===p.categoria_id)?.nombre||'');
if(MODO==='pos'){
  let mesaActual=null,mesaPed=null,ultVista=store.get('avx_ultf');
  const cajaR=V.caja;
  V.caja=async()=>{
    const uf=store.get('avx_ultf');if(uf!==ultVista){ultVista=uf;mesaActual=null;mesaPed=null}   // se cobró: la mesa queda libre
    if(mesaActual&&mesaPed&&!pedidoActual){mesaActual=null;mesaPed=null}
    await cajaR();if(!esResto())return;
    const e=main.querySelector('.empresa');if(e)e.insertAdjacentHTML('beforeend',` <button class="btn mesaB${mesaActual?' on':''}" id="bMesa">${mesaActual?'MESA '+mesaActual+' · cambiar':'Mesas (F7)'}</button>${mesaActual?` <button class="btn p mesaB" id="bComanda">Guardar mesa y comanda (F8)</button>`:''}`);
    $('#bMesa').onclick=mesas;$('#bComanda')&&($('#bComanda').onclick=guardarMesa);
    const k=main.querySelector('.keys');if(k)k.insertAdjacentHTML('afterbegin','<button class="kb" id="kF7"><b>F7</b>Mesas</button><button class="kb" id="kF8"><b>F8</b>Enviar a cocina</button><i class="ksep"></i>');
    $('#kF7')&&($('#kF7').onclick=mesas);$('#kF8')&&($('#kF8').onclick=guardarMesa);
    const cab=main.querySelector('.fact .cab');if(!cab)return;
    const ps=[...cat.prods.values()].filter(p=>!esInsumo(p)&&precioDe(p,1)>0);
    const orden=n=>/PLATO|ALMUERZO|MENU|MENÚ/i.test(n)?0:/BEBIDA|JUGO/i.test(n)?1:/ADICION/i.test(n)?2:3;const cs=cats.filter(c=>ps.some(p=>p.categoria_id===c.id)).sort((a,b)=>orden(a.nombre)-orden(b.nombre)||a.nombre.localeCompare(b.nombre));
    cab.insertAdjacentHTML('afterend',`<div class="platos"><div class="ptabs">${cs.map((c,i)=>`<button data-c="${c.id}" class="${i?'':'on'}">${esc(c.nombre)}</button>`).join('')}</div><div class="pbots" id="pbots"></div></div>`);
    const pinta=cid=>{$('#pbots').innerHTML=ps.filter(p=>p.categoria_id===cid).sort((a,b)=>a.nombre.localeCompare(b.nombre)).map(p=>`<button data-p="${p.id}"><b>${esc(p.nombre)}</b><span>${money(precioDe(p,lista))}</span></button>`).join('')};
    if(cs.length)pinta(cs[0].id);else $('#pbots').innerHTML='<p class="muted" style="padding:8px">Cree sus platos en Administración → Administrar inventario (categoría PLATOS o BEBIDAS) y aparecerán aquí como botones.</p>';
    main.querySelector('.ptabs').onclick=ev=>{const b=ev.target.closest('[data-c]');if(!b)return;main.querySelectorAll('.ptabs button').forEach(x=>x.classList.toggle('on',x===b));pinta(+b.dataset.c)};
    $('#pbots').onclick=ev=>{const b=ev.target.closest('[data-p]');if(!b)return;agregar(cat.prods.get(+b.dataset.p),1);$('#cod')?.focus()}};
  async function mesas(){if(!enLinea())return toast('Para manejar mesas se necesita internet');
    const n=Math.max(1,Math.min(80,+(cfg.mesas||12)));
    const {data,error}=await sb.from('pedidos').select('*,pedido_items(*),terceros(id,nit,nombre)').eq('estado','pendiente').eq('bodega_id',bodega).like('nota','MESA %');if(error)return err(error);
    const oc={};(data||[]).forEach(d=>{const m=parseInt(d.nota.slice(5));if(m)oc[m]=d});
    const min=f=>f?Math.max(0,Math.round((Date.now()-new Date(f))/60000)):0;
    modal(`<h2>Mesas</h2><div class="mesas">${Array.from({length:n},(_,i)=>i+1).map(m=>`<button data-m="${m}" class="${oc[m]?'oc':''}${m===mesaActual?' act':''}"><b>${m}</b><span>${oc[m]?money(oc[m].total)+'<br>'+min(oc[m].fecha)+' min':'Libre'}</span></button>`).join('')}</div>
      <p class="muted">Mesa libre: empiece a tomar el pedido. Mesa ocupada (amarilla): siga agregando o cobre con F12.</p><div class="mfoot"><label style="max-width:170px">Número de mesas<input id="nMes" type="number" min="1" max="80" value="${n}"></label>${mesaActual?'<button class="btn" id="sinMesa">Venta de mostrador (sin mesa)</button>':''}</div>`);
    $('#nMes').onchange=async ev=>{const v=String(Math.max(1,Math.min(80,+ev.target.value||12)));const {error}=await sb.from('config').upsert({clave:'mesas',valor:v});if(error)return err(error);cfg.mesas=v;cerrar();mesas()};
    $('#sinMesa')&&($('#sinMesa').onclick=()=>{if(carrito.length&&!confirm('Lo que está en pantalla queda sin guardar en la mesa. ¿Seguir?'))return;carrito=[];clearTimeout(guardaCart);store.set('avx_carrito',null);pedidoActual=null;mesaActual=null;mesaPed=null;cerrar();V.caja()});
    $('#mBody').querySelector('.mesas').onclick=async ev=>{const b=ev.target.closest('[data-m]');if(!b)return;const m=+b.dataset.m,d=oc[m];if(d&&!Array.isArray(d.pedido_items)){const {data:its}=await sb.from('pedido_items').select('*').eq('pedido_id',d.id);d.pedido_items=its||[]}
      if(carrito.length&&(!mesaActual||m!==mesaActual)&&!confirm(mesaActual?'Hay platos sin guardar en la mesa '+mesaActual+'. ¿Cambiar de mesa y perderlos?':'Hay una venta en pantalla. ¿Dejarla y pasar a la mesa '+m+'?'))return;
      if(d){carrito=d.pedido_items.map(it=>({p:cat.prods.get(it.producto_id)||{id:it.producto_id,nombre:it.nombre,iva:+it.iva,precios:[+it.precio],utilidad:[]},cant:+it.cantidad,precio:+it.precio,manual:true}));
        d._base={};d.pedido_items.forEach(it=>d._base[it.producto_id]=(d._base[it.producto_id]||0)+ +it.cantidad);cliente=d.terceros;pedidoActual=d;mesaPed=d.id}
      else{carrito=[];pedidoActual=null;mesaPed=null}
      clearTimeout(guardaCart);store.set('avx_carrito',null);mesaActual=m;cerrar();V.caja();toast(d?'Mesa '+m+': agregue platos, F8 guarda y manda a cocina, F12 cobra':'Mesa '+m+': tome el pedido y oprima F8 para mandarlo a cocina')}}
  async function guardarMesa(){if(!esResto())return;if(!mesaActual)return mesas();if(!enLinea())return toast('Para guardar la mesa se necesita internet');
    let id=pedidoActual?.id;
    if(!carrito.length){if(!id)return toast('Agregue platos a la mesa');if(!confirm('La mesa '+mesaActual+' quedó sin platos. ¿Liberarla?'))return;
      const {error}=await sb.from('pedidos').update({estado:'anulado'}).eq('id',id).eq('estado','pendiente');if(error)return err(error);pedidoActual=null;mesaActual=null;mesaPed=null;V.caja();return toast('Mesa liberada')}
    const total=Math.round(carrito.reduce((s,i)=>s+i.cant*i.precio,0));const base=pedidoActual?._base||{},cur={},nom={};
    carrito.forEach(i=>{cur[i.p.id]=(cur[i.p.id]||0)+i.cant;nom[i.p.id]=i.p.nombre});
    const cambios=[...new Set([...Object.keys(cur),...Object.keys(base)])].map(k=>({nombre:nom[k]||cat.prods.get(+k)?.nombre||'',cant:Math.round(((cur[k]||0)-(base[k]||0))*1000)/1000})).filter(x=>x.cant);
    $('#bComanda')&&($('#bComanda').disabled=true);
    if(id){const {error}=await sb.from('pedidos').update({total,cliente_id:cliente?.id||null}).eq('id',id).eq('estado','pendiente');if(error)return err(error);
      const {error:e1}=await sb.from('pedido_items').delete().eq('pedido_id',id);if(e1)return err(e1)}
    else{const {data:pd,error}=await sb.from('pedidos').insert({bodega_id:bodega,cliente_id:cliente?.id||null,total,estado:'pendiente',nota:'MESA '+mesaActual}).select().single();if(error)return err(error);id=pd.id}
    const {error:e2}=await sb.from('pedido_items').insert(carrito.map(i=>({pedido_id:id,producto_id:i.p.id,nombre:i.p.nombre,cantidad:i.cant,precio:i.precio,iva:i.p.iva})));if(e2)return err(e2);
    if(cambios.length)comanda(mesaActual,cambios);
    const m=mesaActual;carrito=[];clearTimeout(guardaCart);store.set('avx_carrito',null);cliente=null;pedidoActual=null;mesaActual=null;mesaPed=null;V.caja();toast('Mesa '+m+' guardada'+(cambios.length?' y comanda enviada a cocina':''))}
  function comanda(m,its){const t=$('#ticket');t.hidden=false;t.className='';
    t.innerHTML=`<div style="text-align:center;font:700 20px monospace">COMANDA · MESA ${m}</div><div style="text-align:center">${new Date().toLocaleString('es-CO')} · ${esc(yo.nombre)}</div><hr>${its.map(i=>`<div style="font:700 18px monospace;margin:4px 0">${i.cant<0?'QUITAR ':''}${Math.abs(i.cant)} x ${esc(i.nombre)}</div>`).join('')}<hr>`;
    try{window.print()}catch{}setTimeout(()=>{t.hidden=true;t.innerHTML=''},800)}
  document.addEventListener('keydown',e=>{if(!yo||!esResto()||vista!=='caja'||$('#modal').style.display==='grid')return;if(e.key==='F7'){e.preventDefault();mesas()}if(e.key==='F8'){e.preventDefault();guardarMesa()}});
}
if(MODO==='admin'){
  const infR=V.informes;
  V.informes=async()=>{await infR();if(!esResto())return;const b=main.querySelector('.ibots');if(!b)return;
    b.insertAdjacentHTML('beforeend',`<button class="btn p" id="rIng">6-Consumo de ingredientes${ico('restaurant')}</button><button class="btn p" id="rCos">7-Costo de platos${ico('price_check')}</button>`);
    $('#rIng').onclick=filtroIng;$('#rCos').onclick=costoPlatos};
  const todasR=async q=>{let all=[],i=0;for(;;){const {data,error}=await q().range(i,i+999);if(error)throw error;all=all.concat(data);if(data.length<1000||all.length>=50000)break;i+=1000}return all};
  const compsR=()=>todasR(()=>sb.from('producto_componentes').select('kit_id,componente_id,cantidad'));
  function filtroIng(){const h=iso(new Date()),d=iso(new Date(Date.now()-6*864e5));
    modal(`<h2>Consumo de ingredientes</h2><div class="row"><label>Fecha inicial<input id="iD" type="date" value="${d}"></label><label>Fecha final<input id="iH" type="date" value="${h}"></label><label>Bodega<select id="iB"><option value="">Todas</option>${bodegas.map(b=>`<option value="${b.id}">${esc(b.nombre)}</option>`).join('')}</select></label></div><p class="muted">Muestra lo que salió de cada ingrediente por los platos vendidos (según la receta), lo que entró por compras y lo que queda.</p><div class="mfoot"><button class="btn p" id="iV">${ico('visibility')}Ver informe</button></div>`);
    $('#iV').onclick=async()=>{const bt=$('#iV');bt.disabled=true;bt.textContent='Generando…';try{
      const D=new Date($('#iD').value+'T00:00').toISOString(),H=new Date($('#iH').value+'T23:59:59').toISOString(),bo=+$('#iB').value||null;
      const cs=await compsR();const ids=new Set(cs.map(c=>c.componente_id));[...cat.prods.values()].filter(esInsumo).forEach(p=>ids.add(p.id));
      const mv=(await todasR(()=>{let q=sb.from('movimientos').select('producto_id,tipo,cantidad').gte('fecha',D).lte('fecha',H);if(bo)q=q.eq('bodega_id',bo);return q})).filter(m=>ids.has(m.producto_id));
      const ex=await todasR(()=>{let q=sb.from('existencias').select('producto_id,cantidad');if(bo)q=q.eq('bodega_id',bo);return q});const st={};ex.forEach(x=>st[x.producto_id]=(st[x.producto_id]||0)+ +x.cantidad);
      const r={};const g=id=>r[id]||(r[id]={con:0,com:0,otr:0});
      mv.forEach(m=>{const c=+m.cantidad,t=(m.tipo||'').toLowerCase();if(t==='venta'||t.startsWith('anula')||t.startsWith('devol'))g(m.producto_id).con-=c;else if(t==='compra')g(m.producto_id).com+=c;else g(m.producto_id).otr+=c});
      const rd=x=>Math.round(x*1000)/1000;
      const rows=[...ids].map(id=>cat.prods.get(id)).filter(Boolean).map(p=>{const x=r[p.id]||{con:0,com:0,otr:0},cu=+p.costo*(1+(+p.iva||0)/100);return [codDe(p),p.nombre,p.unidad||'Und',rd(x.con),rd(x.com),rd(x.otr),rd(st[p.id]||0),cu,x.con*cu]}).filter(x=>x[3]||x[4]||x[5]||x[6]).sort((a,b)=>b[8]-a[8]);
      const tot=rows.reduce((s,x)=>s+x[8],0);
      verHoja({nombre:'consumo_ingredientes',filas:[['codigo','ingrediente','und','consumido en ventas','comprado','otros movimientos','stock actual','costo unitario','valor consumido'],...rows],
        html:encabezado('Consumo de ingredientes')+`<div class="hper">Del ${$('#iD').value} al ${$('#iH').value} · ${esc(bo?bnom(bo):'Todas las bodegas')}</div>`+htabla([{t:'Código'},{t:'Ingrediente'},{t:'Und'},{t:'Consumido',n:1},{t:'Comprado',n:1},{t:'Otros',n:1},{t:'Stock actual',n:1},{t:'Costo unit.',n:1,m:1},{t:'Valor consumido',n:1,m:1}],rows,`<tfoot><tr><td colspan="7"></td><td class="r"><b>Total</b></td><td class="r"><b>${money(tot)}</b></td></tr></tfoot>`)+'<p class="muted">"Consumido" sale de las recetas de los platos vendidos. Si el stock real de la cocina es menor que el "Stock actual", hay desperdicio o pérdida.</p>'})
    }catch(e){err(e)}finally{bt.disabled=false;bt.innerHTML=ico('visibility')+'Ver informe'}}}
  async function costoPlatos(){try{const cs=await compsR();const k={};cs.forEach(c=>(k[c.kit_id]=k[c.kit_id]||[]).push(c));
    const rows=Object.entries(k).map(([id,l])=>{const p=cat.prods.get(+id);if(!p)return null;const costo=l.reduce((s,c)=>{const q=cat.prods.get(c.componente_id);return s+(q?+q.costo*(1+(+q.iva||0)/100)*+c.cantidad:0)},0);const pv=precioDe(p,1);return [codDe(p),p.nombre,l.length,Math.round(costo),pv,pv-Math.round(costo),pv?Math.round(costo/pv*1000)/10+'%':'—']}).filter(Boolean).sort((a,b)=>a[1].localeCompare(b[1]));
    verHoja({nombre:'costo_de_platos',filas:[['codigo','plato','ingredientes','costo receta','precio venta','ganancia','% costo'],...rows],
      html:encabezado('Costo de platos (según la receta)')+htabla([{t:'Código'},{t:'Plato'},{t:'Ingred.',n:1},{t:'Costo receta',n:1,m:1},{t:'Precio venta',n:1,m:1},{t:'Ganancia',n:1,m:1},{t:'% Costo',n:1}],rows)+'<p class="muted">La receta de cada plato se arma en la ficha del artículo → pestaña Avanzada → Compuestos (ingrediente y cantidad). Muchos restaurantes buscan que el costo de la receta no pase de un tercio del precio.</p>'})}catch(e){err(e)}}
}

/* ================= COTIZACIONES Y APARTADOS (caja) =================
   Se guardan como pedidos con tipo 'cotizacion' o 'apartado'. Facturarlos usa el mismo cobro de siempre (pedido_id).
   Los abonos de apartado en efectivo también entran a la caja como ingreso, así el cierre de turno cuadra sin cambios. */
if(MODO==='pos'){
  const NOM={cotizacion:'Cotización',apartado:'Apartado'};
  const efeMedio=()=>medios.find(m=>m.permite_cambio)?.nombre||'Efectivo';
  async function abonar(d,valor,forma){const {error}=await sb.from('pedido_abonos').insert({pedido_id:d.id,valor,forma_pago:forma,turno_id:turno?.id||null});if(error){err(error);return false}
    if(forma===efeMedio()&&turno)await sb.from('caja_movimientos').insert({tipo:'ingreso',concepto:'Abono apartado #'+d.consecutivo,valor,bodega_id:bodega,turno_id:turno.id});
    return true}
  const comprobante=(d,its,valor,forma,abonado)=>imprimir({titulo:'APARTADO #'+d.consecutivo,items:its,total:+d.total,cliente:d.terceros?.nombre||cliente?.nombre,extra:`<br>Abono: ${money(valor)} (${esc(forma)})<br>Total abonado: ${money(abonado)}<br><b>Saldo: ${money(+d.total-abonado)}</b>${d.vence?'<br>Retirar antes de: '+esc(d.vence):''}<br><br>Firma cliente: ______________`});
  async function guardarDoc(tipo){if(!carrito.length)return toast('Agregue artículos primero');if(!enLinea())return toast('Para esto se necesita internet');
    if(tipo==='apartado'&&!cliente)return toast('Elija el cliente (F2) antes de crear el apartado');
    const total=Math.round(carrito.reduce((s,i)=>s+i.cant*i.precio,0)),mv=medios.filter(m=>m.visible!==false&&m.tipo!=='credito');
    modal(`<h2>${tipo==='cotizacion'?'Guardar cotización':'Nuevo apartado'}</h2><p style="font-size:20px;margin:0 0 10px">Total <b>${money(total)}</b> · ${carrito.length} artículo(s) · ${esc(cliente?.nombre||'CONSUMIDOR FINAL')}</p>
      <div class="row">${tipo==='apartado'?`<label>Abono inicial<input id="dA" inputmode="numeric" value="0"></label><label>Forma de pago<select id="dF">${mv.map(m=>`<option>${esc(m.nombre)}</option>`).join('')}</select></label><label>Retirar en (días)<input id="dV" type="number" value="30"></label>`:`<label>Válida por (días)<input id="dV" type="number" value="15"></label>`}<label style="flex:2">Nota<input id="dN"></label></div>
      <div class="mfoot"><button class="btn p" id="dG">${ico('save')}Guardar${tipo==='cotizacion'?' y ver':''}</button></div>`);
    $('#dG').onclick=async()=>{const ab=tipo==='apartado'?num($('#dA').value):0;if(ab>total)return toast('El abono no puede ser mayor que el total');$('#dG').disabled=true;
      const v=new Date();v.setDate(v.getDate()+(+$('#dV').value||15));
      const {data:pd,error}=await sb.from('pedidos').insert({bodega_id:bodega,cliente_id:cliente?.id||null,vendedor_id:vendedorSel||null,total,estado:'pendiente',tipo,nota:$('#dN').value.trim()||null,vence:iso(v)}).select('*,terceros(nit,nombre,email),vendedores(nombre)').single();if(error){$('#dG').disabled=false;return err(error)}
      const its=carrito.map(i=>({pedido_id:pd.id,producto_id:i.p.id,nombre:i.p.nombre,cantidad:i.cant,precio:i.precio,iva:i.p.iva}));
      const {error:e2}=await sb.from('pedido_items').insert(its);if(e2)return err(e2);pd.pedido_items=its;
      if(ab>0&&!(await abonar(pd,ab,$('#dF').value)))return;
      const tick=carrito.map(i=>({cantidad:i.cant,nombre:i.p.nombre,precio:i.precio,iva:i.p.iva})),forma=tipo==='apartado'?$('#dF').value:'';
      carrito=[];clearTimeout(guardaCart);store.set('avx_carrito',null);cliente=null;pedidoActual=null;cerrar();V.caja();
      if(tipo==='cotizacion'){toast('Cotización #'+pd.consecutivo+' guardada');hojaPedido(pd)}else{toast('Apartado #'+pd.consecutivo+' guardado');comprobante(pd,tick,ab,forma,ab)}}}
  async function listaDocs(tipo){if(!enLinea())return toast('Para esto se necesita internet');
    const {data,error}=await sb.from('pedidos').select('*,pedido_items(*),terceros(id,nit,nombre,email),vendedores(nombre)').eq('tipo',tipo).eq('estado','pendiente').order('id',{ascending:false}).limit(300);if(error)return err(error);
    const hoyS=iso(new Date());
    modal(`<h2>${tipo==='cotizacion'?'Cotizaciones vigentes':'Apartados por entregar'}</h2>${data.length?`<input id="dq" placeholder="Buscar por número o cliente" style="margin-bottom:8px"><div class="scroll"><table><thead><tr><th>No.</th><th>Fecha</th><th>Cliente</th><th class="r">Total</th>${tipo==='apartado'?'<th class="r">Abonado</th><th class="r">Saldo</th>':''}<th>${tipo==='apartado'?'Retirar antes de':'Vence'}</th><th></th></tr></thead><tbody id="dl">${data.map((d,i)=>`<tr data-i="${i}" data-t="${esc((d.consecutivo+' '+(d.terceros?.nombre||'')).toLowerCase())}"><td><b>#${d.consecutivo}</b></td><td>${fecha(d.fecha)}</td><td>${esc(d.terceros?.nombre||'CONSUMIDOR FINAL')}</td><td class="num">${money(d.total)}</td>${tipo==='apartado'?`<td class="num">${money(d.abonado)}</td><td class="num"><b>${money(d.total-d.abonado)}</b></td>`:''}<td>${d.vence?`<span class="${d.vence<hoyS?'tag w':''}">${esc(d.vence)}</span>`:''}</td><td class="nowrap"><button class="btn s p" data-a="fac">Facturar</button> ${tipo==='apartado'?'<button class="btn s" data-a="abo">Abonar</button> ':''}<button class="btn s" data-a="ver">Ver</button> <button class="btn s" data-a="anu">Anular</button></td></tr>`).join('')}</tbody></table></div>`:`<p class="muted">No hay ${tipo==='cotizacion'?'cotizaciones vigentes':'apartados pendientes'}. Arme la venta en la caja y use el menú ${tipo==='cotizacion'?'Cotización → Crear cotización':'Facturación → Nuevo apartado'}.</p>`}`);
    $('#dq')&&($('#dq').oninput=e=>{const q=e.target.value.trim().toLowerCase();$('#dl').querySelectorAll('tr').forEach(r=>r.hidden=!!q&&!r.dataset.t.includes(q))},$('#dq').focus());
    $('#dl')&&($('#dl').onclick=async e=>{const b=e.target.closest('[data-a]');if(!b)return;const d=data[+b.closest('tr').dataset.i];
      if(b.dataset.a==='ver')return hojaPedido(d);
      if(b.dataset.a==='fac'){if(carrito.length&&!confirm('Hay una venta en pantalla. ¿Reemplazarla?'))return;
        carrito=d.pedido_items.map(it=>({p:cat.prods.get(it.producto_id)||{id:it.producto_id,nombre:it.nombre,iva:+it.iva,precios:[+it.precio],utilidad:[]},cant:+it.cantidad,precio:+it.precio,manual:true}));cliente=d.terceros;pedidoActual=d;modoPedido=false;cerrar();V.caja();
        return toast(NOM[tipo]+' #'+d.consecutivo+' cargado'+(tipo==='apartado'&&+d.abonado?': los abonos ('+money(d.abonado)+') ya se descuentan al cobrar':'')+' · F12 para cobrar')}
      if(b.dataset.a==='anu'){if(!confirm(`¿Anular ${NOM[tipo].toLowerCase()} #${d.consecutivo}?`+(+d.abonado?`\nDevuelva al cliente los ${money(d.abonado)} abonados.`:'')))return;
        const {error}=await sb.from('pedidos').update({estado:'anulado'}).eq('id',d.id).eq('estado','pendiente');if(error)return err(error);
        if(+d.abonado&&turno)await sb.from('caja_movimientos').insert({tipo:'egreso',concepto:'Devolución abonos apartado #'+d.consecutivo,valor:+d.abonado,bodega_id:bodega,turno_id:turno.id});
        toast(NOM[tipo]+' anulado');return listaDocs(tipo)}
      if(b.dataset.a==='abo'){const saldo=d.total-d.abonado,mv=medios.filter(m=>m.visible!==false&&m.tipo!=='credito');
        modal(`<h2>Abonar al apartado #${d.consecutivo}</h2><p>${esc(d.terceros?.nombre||'')} · Saldo <b>${money(saldo)}</b></p><div class="row"><label>Valor<input id="aV" inputmode="numeric" value="${saldo}"></label><label>Forma de pago<select id="aF">${mv.map(m=>`<option>${esc(m.nombre)}</option>`).join('')}</select></label></div><div class="mfoot"><button class="btn p" id="aG">Registrar abono</button></div>`);
        $('#aV').select();$('#aG').onclick=async()=>{const v=num($('#aV').value);if(!v||v>saldo)return toast('Valor entre 1 y '+money(saldo));$('#aG').disabled=true;if(!(await abonar(d,v,$('#aF').value)))return $('#aG').disabled=false;
          comprobante(d,d.pedido_items.map(i=>({cantidad:+i.cantidad,nombre:i.nombre,precio:+i.precio,iva:+i.iva})),v,$('#aF').value,+d.abonado+v);toast('Abono registrado');listaDocs(tipo)}}})}
  const fuera=()=>{const a=document.activeElement;return !a||a.id==='cod'||!/INPUT|TEXTAREA|SELECT/.test(a.tagName)};
  document.addEventListener('keydown',e=>{if(!yo||!e.ctrlKey||$('#modal').style.display==='grid')return;const k=e.key.toLowerCase();
    if(k==='o'){e.preventDefault();listaDocs('cotizacion')}if(k==='a'&&fuera()){e.preventDefault();listaDocs('apartado')}});
  [['mCotC',()=>guardarDoc('cotizacion')],['mCotL',()=>listaDocs('cotizacion')],['mApaN',()=>guardarDoc('apartado')],['mApaL',()=>listaDocs('apartado')]].forEach(([id,f])=>{const b=$('#'+id);if(b)b.onclick=async()=>{if(vista!=='caja')await ir('caja');f()}});
  const cajaCA=V.caja;V.caja=async()=>{await cajaCA();const k=main.querySelector('.keys');const ref=k?.querySelector('[data-key="c:x"]');
    if(ref)ref.insertAdjacentHTML('afterend','<button class="kb" id="kCO"><b>Ctrl+O</b>Traer cotización</button><button class="kb" id="kCA"><b>Ctrl+A</b>Separados</button>');
    $('#kCO')&&($('#kCO').onclick=()=>listaDocs('cotizacion'));$('#kCA')&&($('#kCA').onclick=()=>listaDocs('apartado'));
    if(pedidoActual?.tipo&&pedidoActual.tipo!=='pedido'){const t=main.querySelector('.empresa .tag.ok');if(t)t.textContent=NOM[pedidoActual.tipo]+' #'+pedidoActual.consecutivo+(pedidoActual.tipo==='apartado'?' · abonado '+money(pedidoActual.abonado):'')}}
}

/* ================= LEER CÓDIGOS CON LA CÁMARA (caja) =================
   Panel flotante: queda abierto mientras se pasan varios productos. Usa la librería html5-qrcode
   (en Android / Mac aprovecha el lector del sistema; en Windows lee con la librería). */
if(MODO==='pos'){
  let cam=null,camUlt='',camT=0;
  const cargarLib=()=>window.Html5Qrcode?Promise.resolve():new Promise((ok,ko)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';s.onload=ok;s.onerror=()=>ko(new Error('No se pudo cargar el lector de la cámara (revise el internet)'));document.head.appendChild(s)});
  const pitido=()=>{try{const c=new (window.AudioContext||window.webkitAudioContext)(),o=c.createOscillator(),g=c.createGain();o.frequency.value=1500;g.gain.value=.08;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.09)}catch{}};
  async function camCerrar(){const p=$('#camP');if(cam){try{await cam.stop()}catch{}try{cam.clear()}catch{}cam=null}if(p)p.remove();$('#cod')?.focus()}
  async function camAbrir(){if($('#camP'))return camCerrar();
    if(!navigator.mediaDevices?.getUserMedia)return toast('Este navegador no permite usar la cámara');
    document.body.insertAdjacentHTML('beforeend',`<div id="camP" role="dialog" aria-label="Leer código con la cámara"><div class="camH"><b>Cámara · leer código</b><button id="camX" aria-label="Cerrar cámara">×</button></div><div id="camV"></div><div class="camM" id="camM">Cargando la cámara…</div><div class="camF"><select id="camS" title="Cámara"></select><span>Código acostado, a 20–30 cm, con buena luz y quieto 1 segundo</span></div></div>`);
    $('#camX').onclick=camCerrar;
    try{await cargarLib();
      const F=window.Html5QrcodeSupportedFormats,fm=F?[F.EAN_13,F.EAN_8,F.UPC_A,F.UPC_E,F.CODE_128,F.CODE_39,F.ITF,F.QR_CODE].filter(x=>x!==undefined):undefined;
      const cams=await Html5Qrcode.getCameras().catch(()=>[]);
      const pref=store.get('avx_cam'),sel=$('#camS');sel.innerHTML=cams.map(c=>`<option value="${esc(c.id)}">${esc(c.label||'Cámara')}</option>`).join('');
      if(cams.length<2)sel.hidden=true;
      const id=cams.find(c=>c.id===pref)?.id||cams.find(c=>/back|trasera|rear|environment/i.test(c.label))?.id||cams[0]?.id;if(id)sel.value=id;
      const iniciar=async cid=>{if(cam){try{await cam.stop()}catch{}}
        cam=new Html5Qrcode('camV',{formatsToSupport:fm,verbose:false,experimentalFeatures:{useBarCodeDetectorIfSupported:true}});
        await cam.start(cid?{deviceId:{exact:cid}}:{facingMode:'environment'},{fps:20,qrbox:(w,h)=>({width:Math.floor(w*.92),height:Math.floor(h*.6)}),disableFlip:false,videoConstraints:{...(cid?{deviceId:{exact:cid}}:{facingMode:'environment'}),width:{ideal:1920},height:{ideal:1080}}},
          txt=>{const now=Date.now();if(txt===camUlt&&now-camT<1800)return;camUlt=txt;camT=now;pitido();
            const c=$('#cod');if(!c)return;c.value=txt;c.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
            setTimeout(async()=>{const p=cat.porCod.get(txt);$('#camM').innerHTML=p?`✓ <b>${esc(p.nombre)}</b> · ${money(precioDe(p,lista))}`:`Código ${esc(txt)}: no está creado`},60)},()=>{});
        const v=$('#camV video');setTimeout(()=>{const r=v?.videoWidth?v.videoWidth+'×'+v.videoHeight:'';$('#camM').textContent='Listo: ponga el código acostado dentro del recuadro'+(r?' · cámara '+r:'')},1200)};
      sel.onchange=async()=>{store.set('avx_cam',sel.value);try{await iniciar(sel.value)}catch(e){$('#camM').textContent='No se pudo usar esa cámara'}};
      await iniciar(id);
    }catch(e){const m=String(e?.message||e);$('#camM').textContent=/Permission|NotAllowed|denied/i.test(m)?'No dio permiso para usar la cámara. Toque el candado junto a la dirección y permita la cámara.':/NotFound|Requested device not found|no camera/i.test(m)?'No se encontró ninguna cámara en este equipo.':m;cam=null}}
  window.addEventListener('hashchange',()=>{if(!/caja/.test(location.hash))camCerrar()});
  document.addEventListener('keydown',e=>{if(e.key==='F9'&&yo&&vista==='caja'&&$('#modal').style.display!=='grid'){e.preventDefault();camAbrir()}});
  const cajaCam=V.caja;V.caja=async()=>{await cajaCam();const l=main.querySelector('.cab label');if(l&&!$('#bCam'))l.insertAdjacentHTML('beforeend','<button type="button" class="btn camB" id="bCam" title="Leer el código con la cámara (F9)" aria-label="Leer código con la cámara">📷</button>');
    $('#bCam')&&($('#bCam').onclick=camAbrir);const k=main.querySelector('.keys [data-key="F3"]');if(k&&!$('#kCam'))k.insertAdjacentHTML('afterend','<button class="kb" id="kCam"><b>F9</b>Leer con cámara</button>');$('#kCam')&&($('#kCam').onclick=camAbrir)};
}

/* ---------- barra superior: aplicaciones, avatar ---------- */
if(MODO==='admin'){$('#apps')&&($('#apps').onclick=e=>{e.stopPropagation();$('#appsM').hidden=!$('#appsM').hidden});document.addEventListener('click',e=>{if(!e.target.closest('#appsM'))$('#appsM')&&($('#appsM').hidden=true)});
  document.querySelectorAll('#nav .gh').forEach(b=>b.onclick=()=>b.parentNode.classList.toggle('open'));
  $('#avatar')&&($('#avatar').onclick=()=>$('#salir').click())}

iniciar().catch(()=>mostrarLogin());
}