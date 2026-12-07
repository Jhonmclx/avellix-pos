{
const URL_SB='https://tfpyzgtgzfsuclpmystx.supabase.co',KEY='sb_publishable_as2ZQEKgbSnClGPZ3Y1tvw_7Sj3lqoB';
const sb=supabase.createClient(URL_SB,KEY);
const $=s=>document.querySelector(s),main=$('#main');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'$'+Math.round(+n||0).toLocaleString('es-CO');
const fecha=d=>new Date(d).toLocaleString('es-CO',{dateStyle:'short',timeStyle:'short'});
const toast=m=>{const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(t._h);t._h=setTimeout(()=>t.style.display='none',3800)};
const modal=h=>{const m=h.match(/^<h2>(.*?)<\/h2>/s);$('#mT').innerHTML=m?m[1]:'AVELLIX POS';$('#mBody').innerHTML=m?h.slice(m[0].length):h;$('#modal').style.display='grid'};const cerrar=()=>{$('#modal').style.display='none'};
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')cerrar()});$('#mX').onclick=()=>cerrar();
const err=e=>{toast('Error: '+(e?.message||e));console.error(e)};
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');const hoy=()=>iso(new Date());
const store={get:(k,d=null)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch{return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
const csv=(nombre,filas)=>{const t=filas.map(f=>f.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(';')).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+t],{type:'text/csv'}));a.download=nombre+'.csv';a.click()};
let yo=null,bodegas=[],cats=[],cfg={},bodega=null,vista='caja',turno=null;
const bnom=id=>bodegas.find(b=>b.id===id)?.nombre||'';
const puede=(...r)=>r.includes(yo.rol);

/* ---------- catálogo local (para vender rápido y sin internet) ---------- */
const SELP='id,nombre,iva,costo,utilidad,precios,categoria_id,unidad,stock_min,activo,pesado_plu,codigos(codigo)';
let cat={porCod:new Map(),porPlu:new Map(),prods:new Map(),promos:new Map()};
function indexar(lista,promos){cat={porCod:new Map(),porPlu:new Map(),prods:new Map(),promos:new Map()};
  lista.forEach(p=>{cat.prods.set(p.id,p);(p.codigos||[]).forEach(c=>cat.porCod.set(c.codigo,p));if(p.pesado_plu)cat.porPlu.set(String(+p.pesado_plu),p)});
  const h=hoy();(promos||[]).forEach(x=>{if(x.activa&&x.desde<=h&&(!x.hasta||x.hasta>=h))cat.promos.set(x.producto_id,x)})}
async function cargarCatalogo(){
  const loc=store.get('avx_cat');if(loc)indexar(loc.p,loc.pr);
  try{let all=[],i=0;for(;;){const {data,error}=await sb.from('productos').select(SELP).eq('activo',true).range(i,i+999);if(error)throw error;all=all.concat(data);if(data.length<1000)break;i+=1000}
    const {data:pr}=await sb.from('promociones').select('*').eq('activa',true);indexar(all,pr);store.set('avx_cat',{p:all,pr})}catch(e){console.warn('catálogo sin conexión',e)}}
function precioDe(p,lista=1){let base=+p.precios[lista-1]||+p.precios[0];const pr=cat.promos.get(p.id);if(pr)base=pr.tipo==='precio'?+pr.valor:Math.round(base*(1-pr.valor/100)/50)*50;return base}
async function porCodigo(c){c=c.trim();if(cat.porCod.has(c))return cat.porCod.get(c);
  try{const {data}=await sb.from('codigos').select('productos('+SELP+')').eq('codigo',c).maybeSingle();if(data?.productos){cat.porCod.set(c,data.productos);cat.prods.set(data.productos.id,data.productos)}return data?.productos||null}catch{return null}}
async function porNombre(q){const w=q.trim().toLowerCase().split(/\s+/);
  try{let r=sb.from('productos').select(SELP).limit(50).order('nombre');w.forEach(x=>r=r.ilike('nombre','%'+x+'%'));const {data,error}=await r;if(error)throw error;return data}
  catch{return [...cat.prods.values()].filter(p=>w.every(x=>p.nombre.toLowerCase().includes(x))).slice(0,50)}}
function bascula(c){const pre=cfg.bascula_prefijo||'2';if(c.length!==13||!c.startsWith(pre))return null;const plu=String(+c.slice(pre.length,7)),v=+c.slice(7,12),p=cat.porPlu.get(plu);if(!p)return null;
  return cfg.bascula_modo==='precio'?{p,cant:Math.round(v/precioDe(p)*1000)/1000}:{p,cant:v/1000}}

/* ---------- ventas pendientes por falta de internet ---------- */
const cola=()=>store.get('avx_cola',[]);
async function sincronizar(){const q=cola();if(!q.length||!navigator.onLine)return pintaNet();const quedan=[];
  for(const v of q){const {error}=await sb.rpc('registrar_venta',{p:v});if(error){if(/fetch|network/i.test(error.message))quedan.push(v);else{quedan.push({...v,_error:error.message})}}}
  store.set('avx_cola',quedan);pintaNet();if(q.length>quedan.length)toast(`${q.length-quedan.length} venta(s) sin internet ya subidas`)}
function pintaNet(){const n=$('#net'),q=cola().length;if(!n)return;n.textContent=navigator.onLine?(q?`En línea · ${q} por subir`:'En línea'):`Sin internet · ${q} por subir`;n.style.background=navigator.onLine?(q?'#3a2c12':'#163222'):'#3a1d19';n.style.color=navigator.onLine?(q?'#f0c36a':'#7fd6a2'):'#ff9b8f'}
window.addEventListener('online',sincronizar);window.addEventListener('offline',pintaNet);setInterval(sincronizar,30000);

/* ---------- sesión ---------- */
let registrando=false;
$('#lReg').onclick=()=>{registrando=!registrando;$('#lNomW').hidden=!registrando;$('#lBtn').textContent=registrando?'Crear usuario':'Acceder';$('#lReg').textContent=registrando?'Ya tengo usuario':'Crear usuario nuevo'};
$('#fLogin').onsubmit=async e=>{e.preventDefault();const email=$('#lEmail').value,password=$('#lPass').value;$('#lMsg').textContent='…';
  const r=registrando?await sb.auth.signUp({email,password,options:{data:{nombre:$('#lNom').value}}}):await sb.auth.signInWithPassword({email,password});
  if(r.error)return $('#lMsg').textContent=r.error.message;
  if(registrando&&!r.data.session)return $('#lMsg').textContent='Usuario creado. Revise su correo para confirmarlo y luego entre. Un administrador debe aprobarlo.';
  iniciar()};
$('#salir').onclick=async()=>{if(cola().length)return toast('Hay ventas sin subir. Espere a tener internet antes de salir.');await sb.auth.signOut();mostrarLogin()};
function mostrarLogin(){$('#app').hidden=true;$('#login').hidden=false}
async function iniciar(){
  const {data:{session}}=await sb.auth.getSession();if(!session)return mostrarLogin();
  const off=store.get('avx_ses');
  try{const {data:p,error}=await sb.from('perfiles').select('*').eq('id',session.user.id).single();if(error)throw error;
    if(p.rol==='pendiente'){mostrarLogin();$('#lMsg').textContent='Su usuario está pendiente de aprobación por un administrador.';return}
    yo={...p,email:session.user.email};
    const [b,c,f]=await Promise.all([sb.from('bodegas').select('*').order('id'),sb.from('categorias').select('*').order('nombre'),sb.from('config').select('*')]);
    bodegas=b.data;cats=c.data;cfg=Object.fromEntries(f.data.map(x=>[x.clave,x.valor]));store.set('avx_ses',{yo,bodegas,cats,cfg});
  }catch(e){if(!off)return mostrarLogin();({yo,bodegas,cats,cfg}=off);toast('Trabajando sin internet')}
  bodega=+(store.get('avx_bod')||yo.bodega_id||bodegas[0]?.id);
  $('#selBod').innerHTML=bodegas.filter(b=>b.activa).map(b=>`<option value="${b.id}" ${b.id===bodega?'selected':''}>${esc(b.nombre)}</option>`).join('');
  document.querySelectorAll('#who').forEach(w=>w.innerHTML=`<b>${esc(yo.nombre.toUpperCase())}</b><small>${esc({admin:'Administrador',compras:'Compras',cajero:'Cajero'}[yo.rol]||yo.rol)}</small>`);
  document.querySelectorAll('.adm').forEach(b=>b.hidden=yo.rol!=='admin');document.querySelectorAll('.cmp').forEach(b=>b.hidden=!['admin','compras'].includes(yo.rol));
  estado();$('#login').hidden=true;$('#app').hidden=false;pintaNet();await cargarCatalogo();sincronizar();ir((location.hash||'#'+INICIO).slice(1));
}
const MODO=document.body.dataset.modo||'pos',INICIO=MODO==='pos'?'caja':'bandeja';
const VISTAS={pos:['caja','turno','devoluciones','tesoreria','cartera','informes','precios'],admin:['bandeja','productos','existencias','promociones','compras','terceros','traslados','informes','usuarios','config','cartera']};
function estado(){const s=$('#stS'),b=$('#stB');if(s)s.textContent='SESIÓN: 1 · '+yo.nombre.toUpperCase();if(b)b.textContent='Bodega: '+bnom(bodega)}
$('#selBod').onchange=e=>{bodega=+e.target.value;store.set('avx_bod',bodega);turno=null;estado();ir(vista)};
document.querySelectorAll('#nav [data-v]').forEach(b=>b.onclick=()=>{document.querySelectorAll('#nav .m').forEach(m=>m.classList.remove('open'));ir(b.dataset.v)});
document.querySelectorAll('#nav .m>button').forEach(b=>b.onclick=e=>{e.stopPropagation();const m=b.parentNode,o=m.classList.contains('open');document.querySelectorAll('#nav .m').forEach(x=>x.classList.remove('open'));if(!o)m.classList.add('open')});
document.querySelectorAll('#nav .m').forEach(m=>m.onmouseenter=()=>{if(document.querySelector('#nav .m.open')){document.querySelectorAll('#nav .m').forEach(x=>x.classList.remove('open'));m.classList.add('open')}});
document.addEventListener('click',()=>document.querySelectorAll('#nav .m').forEach(m=>m.classList.remove('open')));
setInterval(()=>{const f=$('#stF');if(f)f.textContent=new Date().toLocaleString('es-CO',{dateStyle:'medium',timeStyle:'short'})},1000);
window.addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(v&&v!==vista&&V[v])ir(v)});
function ir(v){if(!V[v]||!VISTAS[MODO].includes(v))v=INICIO;vista=v;location.hash=v;document.querySelectorAll('#nav [data-v]').forEach(b=>b.classList.toggle('on',b.dataset.v===v));const t=$('#pgT');if(t)t.textContent=document.querySelector(`#nav [data-v="${v}"]`)?.dataset.t||'';main.innerHTML='<p class="muted">Cargando…</p>';V[v]().catch(err)}
async function miTurno(){if(turno)return turno;try{const {data}=await sb.from('turnos').select('*').eq('cajero',yo.id).eq('estado','abierto').maybeSingle();turno=data;store.set('avx_turno',data)}catch{turno=store.get('avx_turno')}return turno}

function buscador(cb,titulo='Buscar artículo por nombre (F3)'){
  modal(`<h2>${titulo}</h2><input id="bq" placeholder="Escriba parte del nombre y Enter"><div class="scroll" style="margin-top:10px"><table><thead><tr><th>Código</th><th>Artículo</th><th class="r">Costo + IVA</th><th class="r">Precio 1</th></tr></thead><tbody id="bres"></tbody></table></div>`);
  const q=$('#bq');q.focus();let res=[],sel=0;
  const pinta=()=>$('#bres').innerHTML=res.map((p,i)=>`<tr data-i="${i}" style="cursor:pointer;${i===sel?'background:var(--acc2)':''}"><td>${esc(p.codigos?.[0]?.codigo||'')}</td><td>${esc(p.nombre)}</td><td class="num">${money(p.costo*(1+p.iva/100))}</td><td class="num">${money(precioDe(p))}</td></tr>`).join('')||'<tr><td colspan="4" class="muted">Sin resultados</td></tr>';
  q.onkeydown=async e=>{if(e.key==='Enter'){if(res.length&&q.dataset.done===q.value){cerrar();cb(res[sel])}else{res=await porNombre(q.value);sel=0;q.dataset.done=q.value;pinta()}}
    if(e.key==='ArrowDown'){sel=Math.min(sel+1,res.length-1);pinta();e.preventDefault()}if(e.key==='ArrowUp'){sel=Math.max(sel-1,0);pinta();e.preventDefault()}if(e.key==='Escape')cerrar()};
  $('#bres').onclick=e=>{const tr=e.target.closest('tr[data-i]');if(tr){cerrar();cb(res[+tr.dataset.i])}};
}
async function elegirCliente(cb){const {data}=await sb.from('terceros').select('id,nit,nombre').in('tipo',['cliente','ambos']).order('nombre').limit(1000);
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
  main.innerHTML=`<div class="empresa">${esc(cfg.empresa||'AVELLIX POS')}</div><div class="fact"><div class="izq">
  <div class="cab"><div class="t">FACTURACIÓN <select id="lst">${[1,2,3,4,5].map(i=>`<option ${i===lista?'selected':''} value="${i}">(precio ${i})</option>`).join('')}</select></div><label>CÓDIGO:<input id="cod" autocomplete="off"></label></div>
  <div class="grid"><table><thead><tr><th style="width:84px">CANT</th><th>ARTÍCULO</th><th class="r">VR UNITARIO</th><th class="r">TOTAL</th><th class="r">Stock</th><th style="width:36px"></th></tr></thead><tbody id="cart"></tbody></table></div>
  <div class="abajo"><div class="vis"><div><small>CANT</small><span class="q" id="vq">0</span></div><div><small>ARTÍCULO</small><div class="n" id="vn">—<span>&nbsp;</span></div></div></div>
  <div class="tots"><span>SUBTOTAL</span><b id="sSub">0</b><span>IVA</span><b id="sIva">0</b><span>DESCUENTO</span><b>0</b><span>TOTAL</span><b id="tot">0</b></div></div></div>
  <div class="der"><div class="keys"><b>F3:</b>Buscar Art X Nombre<br><b>F12:</b>Facturar<br><br><b>CTRL-Z:</b>Borra Art<br><b>F2:</b>Cliente<br><b>CTRL-U:</b>Última Fact<br><b>CTRL-T:</b>Últimas Facturas<br><b>CTRL-D:</b>Devoluciones<br><b>CTRL-K:</b>Cartera<br><b>CTRL-C:</b>Consulta Precio<br><b>F4:</b>Cambia precio<br><b>ESC:</b>Cerrar ventana<br><br><span style="color:#c4c8ce">Cliente:</span><br><b id="cli" style="min-width:0">${esc(cliente?.nombre||'CONSUMIDOR FINAL')}</b><br><button class="btn s" id="bcli" style="margin-top:4px;color:#20242b">Cambiar (F2)</button></div>
  <button class="btn p" id="cobrar">Facturar (F12)</button></div></div>`;
  const cod=$('#cod');cod.focus();$('#lst').onchange=e=>{lista=+e.target.value;carrito.forEach(i=>{if(!i.manual)i.precio=precioDe(i.p,lista)});pintaCart();cod.focus()};
  cod.onkeydown=async e=>{if(e.key!=='Enter')return;let v=cod.value.trim();if(!v)return;cod.value='';let q=1;const m=v.match(/^(\d+(?:[.,]\d+)?)\*(.+)$/);if(m){q=+m[1].replace(',','.');v=m[2]}
    const b=bascula(v);if(b)return agregar(b.p,b.cant);const p=await porCodigo(v);if(!p){toast('Código '+v+' no existe');return}agregar(p,q)};
  $('#cobrar').onclick=cobrar;$('#bcli').onclick=()=>elegirCliente(c=>{cliente=c;$('#cli').textContent=c.nombre;$('#cod').focus()});pintaCart();
  if(!t&&navigator.onLine)abrirTurno();
};
function abrirTurno(){modal(`<h2>Apertura de caja · ${esc(bnom(bodega))}</h2><p>Para empezar a facturar escriba la base (el dinero con el que inicia la caja) y presione Enter.</p><label>Base en efectivo<input id="base" type="number" value="0"></label><div class="row gap"><button class="btn p" id="ab">Abrir caja</button></div>`);
  $('#base').select();const go=async()=>{const {data,error}=await sb.from('turnos').insert({bodega_id:bodega,base:+$('#base').value}).select().single();if(error)return err(/turno_abierto/.test(error.message)?'Ya tiene una caja abierta en otra sede: ciérrela primero':error);turno=data;store.set('avx_turno',data);cerrar();V.caja()};$('#ab').onclick=go;$('#base').onkeydown=e=>{if(e.key==='Enter')go()}}
const stock={};
async function verStock(p){if(p.id in stock)return;stock[p.id]='…';try{const {data}=await sb.from('existencias').select('cantidad').eq('producto_id',p.id).eq('bodega_id',bodega).maybeSingle();stock[p.id]=data?+data.cantidad:0}catch{stock[p.id]=''}pintaCart()}
function agregar(p,q=1){const pr=precioDe(p,lista);if(!pr){toast(p.nombre+' no tiene precio');return}const x=carrito.find(i=>i.p.id===p.id&&!i.manual);if(x)x.cant=Math.round((x.cant+q)*1000)/1000;else carrito.push({p,cant:q,precio:pr});pintaCart()}
function pintaCart(){const t=$('#cart');if(!t)return;
  t.innerHTML=carrito.map((i,k)=>`<tr class="${k===carrito.length-1?'sel':''}"><td><input type="number" step="any" value="${i.cant}" data-k="${k}" style="width:76px;min-height:30px"></td><td>${esc(i.p.nombre)} ${cat.promos.has(i.p.id)?'<span class="tag ok">PROMO</span>':''}</td><td class="num">${money(i.precio)}</td><td class="num"><b>${money(i.cant*i.precio)}</b></td><td class="num muted">${stock[i.p.id]??''}</td><td><button class="btn s" data-del="${k}" aria-label="Quitar">✕</button></td></tr>`).join('')||'<tr><td colspan="6" class="muted" style="padding:50px 8px;text-align:center">Escanee o escriba un código para empezar.</td></tr>';
  const tot=carrito.reduce((s,i)=>s+i.cant*i.precio,0),iva=carrito.reduce((s,i)=>s+i.cant*i.precio*(1-1/(1+i.p.iva/100)),0),u=carrito.at(-1);
  $('#tot').textContent=money(tot);$('#sSub').textContent=money(tot-iva);$('#sIva').textContent=money(iva);
  $('#vq').textContent=u?u.cant:0;$('#vn').innerHTML=u?`${esc(u.p.nombre)}<span>${money(u.precio)}</span>`:'—<span>&nbsp;</span>';
  t.querySelectorAll('input').forEach(n=>n.onchange=()=>{const v=+n.value;if(v>0)carrito[n.dataset.k].cant=v;else carrito.splice(n.dataset.k,1);pintaCart()});
  t.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{carrito.splice(b.dataset.del,1);pintaCart();$('#cod').focus()});
  carrito.forEach(i=>verStock(i.p));const g=t.closest('.grid');if(g)g.scrollTop=g.scrollHeight;
}
function cobrar(){if(!carrito.length)return toast('No hay artículos');if(!turno&&navigator.onLine)return abrirTurno();const bruto=carrito.reduce((s,i)=>s+i.cant*i.precio,0);
  modal(`<h2>Cobrar</h2><div class="row"><label>Forma de pago<select id="fp">${['Efectivo','Tarjeta','Transferencia','Nequi','Daviplata','Crédito'].map(x=>`<option>${x}</option>`).join('')}</select></label><label>Descuento ($)<input id="dsc" type="number" value="0"></label><label>Recibido<input id="rec" type="number" value="${Math.round(bruto)}"></label></div>
  <p style="font-size:20px;margin:14px 0 4px">Total: <b id="mt">${money(bruto)}</b></p><p style="font-size:26px;font-weight:800;margin:0">Cambio: <span id="cmb">$0</span></p><p class="muted" id="cr"></p><div class="row gap"><button class="btn p" id="ok">Facturar (Enter)</button><button class="btn" id="cn">Cancelar</button></div>`);
  const rec=$('#rec'),dsc=$('#dsc');rec.select();rec.focus();
  const tot=()=>bruto-(+dsc.value||0);const upd=()=>{$('#mt').textContent=money(tot());$('#cmb').textContent=money(Math.max(0,+rec.value-tot()));$('#cr').textContent=$('#fp').value==='Crédito'?(cliente?'A crédito de '+cliente.nombre:'Elija un cliente con F2 para vender a crédito'):''};
  rec.oninput=upd;dsc.oninput=()=>{if(+dsc.value>0&&!puede('admin')){dsc.value=0;toast('Solo un administrador da descuentos')}rec.value=Math.round(tot());upd()};$('#fp').onchange=()=>{if($('#fp').value!=='Efectivo')rec.value=Math.round(tot());upd()};$('#cn').onclick=cerrar;upd();
  const ok=async()=>{const fp=$('#fp').value;if(fp==='Efectivo'&&+rec.value<tot())return toast('El recibido es menor al total');if(fp==='Crédito'&&!cliente)return toast('Elija el cliente (F2)');$('#ok').disabled=true;
    const items=carrito.map(i=>({producto_id:i.p.id,nombre:i.p.nombre,cantidad:i.cant,precio:i.precio,iva:i.p.iva}));
    const p={bodega_id:bodega,items,forma_pago:fp,recibido:+rec.value,descuento:+dsc.value||0,cliente_id:cliente?.id||'',client_uuid:uuid(),fecha:new Date().toISOString()};
    let res,pend=false;try{const r=await sb.rpc('registrar_venta',{p});if(r.error){if(/fetch|network/i.test(r.error.message))throw r.error;$('#ok').disabled=false;return err(r.error)}res=r.data}
    catch{p.offline=true;store.set('avx_cola',[...cola(),p]);pend=true;res={consecutivo:'P-'+cola().length};pintaNet()}
    imprimir({titulo:'Venta #'+res.consecutivo+(pend?' (pendiente de subir)':''),items,total:tot(),descuento:+dsc.value||0,recibido:+rec.value,fp,cliente:cliente?.nombre});
    carrito=[];cliente=null;cerrar();V.caja();toast(pend?'Sin internet: venta guardada, se sube sola':'Venta #'+res.consecutivo+' registrada')};
  $('#ok').onclick=ok;rec.onkeydown=e=>{if(e.key==='Enter')ok()};
}
function imprimir(v){const b=bodegas.find(x=>x.id===bodega);const t=$('#ticket');t.hidden=false;
  t.innerHTML=`<div style="text-align:center"><b>${esc(cfg.empresa)}</b><br>NIT ${esc(cfg.nit)}<br>${esc(b?.nombre)} ${esc(b?.direccion||'')}<br>${esc(v.titulo)}<br>${new Date().toLocaleString('es-CO')}${v.cliente?'<br>Cliente: '+esc(v.cliente):''}</div><hr>${(v.items||[]).map(i=>`${i.cantidad} x ${esc(i.nombre)}<br><span style="float:right">${money(i.cantidad*i.precio)}</span><br>`).join('')}<hr>${v.descuento?'Descuento '+money(v.descuento)+'<br>':''}<b>TOTAL ${money(v.total)}</b><br>${v.fp?esc(v.fp)+' '+money(v.recibido)+'<br>Cambio '+money(Math.max(0,v.recibido-v.total)):''}${v.extra||''}<br><br><div style="text-align:center">${esc(cfg.resolucion||'')}<br>${esc(cfg.pie||'')}</div>`;
  try{window.print()}catch{}setTimeout(()=>t.hidden=true,600)}
async function verVenta(v){modal(`<h2>Venta #${v.consecutivo} · ${money(v.total)} ${v.estado==='anulada'?'<span class="tag">Anulada</span>':''}</h2><p class="muted">${fecha(v.fecha)} · ${esc(v.forma_pago)}</p><table>${v.venta_items.map(i=>`<tr><td>${+i.cantidad}</td><td>${esc(i.nombre)}</td><td class="num">${money(i.cantidad*i.precio)}</td></tr>`).join('')}</table><div class="row gap"><button class="btn" id="rp">Reimprimir</button>${puede('admin')&&v.estado==='activa'?'<button class="btn" id="an">Anular venta</button>':''}</div>`);
  $('#rp').onclick=()=>imprimir({titulo:'Copia venta #'+v.consecutivo,items:v.venta_items,total:v.total,descuento:v.descuento,recibido:v.recibido??v.total,fp:v.forma_pago});
  $('#an')&&($('#an').onclick=async()=>{const {error}=await sb.rpc('anular_venta',{p_id:v.id});if(error)return err(error);cerrar();toast('Venta anulada y existencias devueltas')})}
document.addEventListener('keydown',e=>{if(e.key==='F1'){e.preventDefault();ir('caja')}});
document.addEventListener('keydown',async e=>{if(vista!=='caja'||!$('#cod'))return;const k=e.key.toLowerCase();
  if(e.key==='Escape')return cerrar();
  if(e.key==='F2'){e.preventDefault();$('#bcli').click()}
  if(e.key==='F3'){e.preventDefault();buscador(p=>{agregar(p);$('#cod').focus()})}
  if(e.key==='F12'){e.preventDefault();cobrar()}
  if(e.ctrlKey&&k==='z'&&document.activeElement?.id==='cod'){e.preventDefault();carrito.pop();pintaCart()}
  if(e.key==='F4'){e.preventDefault();if(!puede('admin'))return toast('Solo administrador');const i=carrito.at(-1);if(!i)return;modal(`<h2>Precio de ${esc(i.p.nombre)}</h2><input id="np" type="number" value="${i.precio}"><button class="btn p gap" id="ok">Aplicar</button>`);$('#np').select();$('#ok').onclick=()=>{i.precio=+$('#np').value;i.manual=true;cerrar();pintaCart()}}
  if(e.ctrlKey&&k==='c'&&document.activeElement?.id==='cod'&&!getSelection().toString()){e.preventDefault();buscador(p=>modal(`<h2>${esc(p.nombre)}</h2>${[0,1,2,3,4].filter(i=>+p.precios[i]).map(i=>`<p>Precio ${i+1}: <b>${money(p.precios[i])}</b></p>`).join('')}${cat.promos.has(p.id)?`<p class="tag ok">Promoción: ${money(precioDe(p))}</p>`:''}`),'Consultar precio')}
  if(e.ctrlKey&&k==='d'){e.preventDefault();return ir('devoluciones')}if(e.ctrlKey&&k==='k'){e.preventDefault();return ir('cartera')}
  if(e.ctrlKey&&(k==='u'||k==='t')){e.preventDefault();const {data}=await sb.from('ventas').select('*,venta_items(*)').eq('bodega_id',bodega).order('id',{ascending:false}).limit(k==='u'?1:20);if(!data?.length)return toast('No hay ventas');
    if(k==='u')return verVenta(data[0]);modal(`<h2>Últimas ventas</h2><table>${data.map((v,i)=>`<tr data-i="${i}" style="cursor:pointer"><td>#${v.consecutivo}</td><td>${fecha(v.fecha)}</td><td>${esc(v.forma_pago)}</td><td class="num">${money(v.total)}</td><td>${v.estado==='anulada'?'<span class="tag">Anulada</span>':''}</td></tr>`).join('')}</table>`);$('#mBody table').onclick=ev=>{const tr=ev.target.closest('tr');if(tr)verVenta(data[tr.dataset.i])}}
});

/* ================= TURNO ================= */
V.turno=async()=>{
  const t=await miTurno();const {data:hist}=await sb.from('turnos').select('*').eq('bodega_id',bodega).eq('estado','cerrado').order('id',{ascending:false}).limit(30);
  const {data:us}=await sb.from('perfiles').select('id,nombre');const un=id=>esc(us?.find(u=>u.id===id)?.nombre||'');
  let h=`<h1>Turno y cierre de caja</h1>`;
  if(t){const [{data:vs},{data:ab},{data:mv},{data:dv}]=await Promise.all([sb.from('ventas').select('total,forma_pago').eq('turno_id',t.id).eq('estado','activa'),sb.from('abonos').select('valor,forma_pago').eq('turno_id',t.id),sb.from('caja_movimientos').select('tipo,valor').eq('turno_id',t.id),sb.from('devoluciones').select('total').eq('turno_id',t.id)]);
    const fp={};vs.forEach(v=>fp[v.forma_pago]=(fp[v.forma_pago]||0)+ +v.total);const efe=fp.Efectivo||0,abo=ab.filter(a=>a.forma_pago==='Efectivo').reduce((s,a)=>s+ +a.valor,0),ing=mv.filter(m=>m.tipo==='ingreso').reduce((s,m)=>s+ +m.valor,0),egr=mv.filter(m=>m.tipo==='egreso').reduce((s,m)=>s+ +m.valor,0),dev=dv.reduce((s,d)=>s+ +d.total,0),esp=+t.base+efe+abo+ing-egr-dev;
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
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#star"/></svg><h1>Devoluciones (nota crédito)</h1></div><div class="card"><div class="row"><label>Número de venta<input id="dn" type="number"></label><button class="btn p" id="db">Buscar venta</button></div><div id="dv"></div></div>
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
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#star"/></svg><h1>Gastos e ingresos de caja</h1></div>${t?`<div class="card"><div class="row"><label>Tipo<select id="mt"><option value="egreso">Gasto / salida</option><option value="ingreso">Ingreso / entrada</option></select></label><label style="flex:2">Concepto<input id="mc" placeholder="Ej. pago domiciliario, compra de bolsas"></label><label>Valor<input id="mv" type="number"></label><button class="btn p" id="mg">Registrar</button></div><p class="muted" style="margin-bottom:0">Se descuenta o suma en el cierre del turno #${t.id}.</p></div>`:'<div class="card">Abra un turno en <b>Vender</b> para registrar movimientos.</div>'}
  <div class="card scroll gap"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Concepto</th><th>Turno</th><th class="r">Valor</th></tr></thead><tbody>${(data||[]).map(m=>`<tr><td>${fecha(m.fecha)}</td><td><span class="tag ${m.tipo==='ingreso'?'ok':''}">${m.tipo}</span></td><td>${esc(m.concepto)}</td><td>${m.turno_id?'#'+m.turno_id:''}</td><td class="num">${money(m.valor)}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">Sin movimientos.</td></tr>'}</tbody></table></div>`;
  $('#mg')&&($('#mg').onclick=async()=>{const r={tipo:$('#mt').value,concepto:$('#mc').value.trim(),valor:+$('#mv').value,bodega_id:bodega,turno_id:t.id};if(!r.concepto||!r.valor)return toast('Concepto y valor');const {error}=await sb.from('caja_movimientos').insert(r);if(error)return err(error);imprimir({titulo:(r.tipo==='egreso'?'COMPROBANTE DE EGRESO':'COMPROBANTE DE INGRESO'),items:[],total:r.valor,extra:'<br>'+esc(r.concepto)+'<br><br>Firma: ______________'});V.tesoreria()});
};

/* ================= CARTERA ================= */
V.cartera=async()=>{
  const {data}=await sb.from('cartera').select('*').order('nombre');const ds=(data||[]).map(c=>({...c,saldo:c.debe-c.abonado})).filter(c=>c.debe>0||c.abonado>0);
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#star"/></svg><h1>Cartera de clientes</h1></div><div class="row" style="align-items:stretch;margin-bottom:12px"><div class="card kpi"><span class="muted">Total por cobrar</span><b>${money(ds.reduce((s,c)=>s+Math.max(0,c.saldo),0))}</b></div><div class="card kpi"><span class="muted">Clientes con saldo</span><b>${ds.filter(c=>c.saldo>0).length}</b></div></div>
  <div class="card scroll"><table><thead><tr><th>NIT</th><th>Cliente</th><th>Teléfono</th><th class="r">Fiado</th><th class="r">Abonado</th><th class="r">Saldo</th><th></th></tr></thead><tbody>${ds.map(c=>`<tr><td>${esc(c.nit)}</td><td>${esc(c.nombre)}</td><td>${esc(c.telefono||'')}</td><td class="num">${money(c.debe)}</td><td class="num">${money(c.abonado)}</td><td class="num"><b>${money(c.saldo)}</b></td><td><button class="btn s" data-a="${c.cliente_id}">Abonar</button> <button class="btn s" data-h="${c.cliente_id}">Historial</button></td></tr>`).join('')||'<tr><td colspan="7" class="muted">Nadie debe. Las ventas con forma de pago Crédito aparecen aquí.</td></tr>'}</tbody></table></div>`;
  main.querySelectorAll('[data-a]').forEach(b=>b.onclick=async()=>{const c=ds.find(x=>x.cliente_id==b.dataset.a);const t=await miTurno();
    modal(`<h2>Abono de ${esc(c.nombre)}</h2><p>Saldo: <b>${money(c.saldo)}</b></p><div class="row"><label>Valor<input id="av" type="number" value="${Math.round(c.saldo)}"></label><label>Forma de pago<select id="af"><option>Efectivo</option><option>Transferencia</option><option>Nequi</option><option>Tarjeta</option></select></label></div><button class="btn p gap" id="ag">Registrar abono</button>`);
    $('#ag').onclick=async()=>{const v=+$('#av').value;if(!v)return;const {error}=await sb.from('abonos').insert({cliente_id:c.cliente_id,valor:v,forma_pago:$('#af').value,bodega_id:bodega,turno_id:t?.id||null});if(error)return err(error);imprimir({titulo:'RECIBO DE ABONO',items:[],total:v,extra:`<br>Cliente ${esc(c.nombre)}<br>Saldo anterior ${money(c.saldo)}<br>Nuevo saldo ${money(c.saldo-v)}`});cerrar();V.cartera()}});
  main.querySelectorAll('[data-h]').forEach(b=>b.onclick=async()=>{const id=+b.dataset.h;const [{data:vs},{data:ab}]=await Promise.all([sb.from('ventas').select('consecutivo,fecha,total').eq('cliente_id',id).eq('forma_pago','Crédito').eq('estado','activa'),sb.from('abonos').select('fecha,valor,forma_pago').eq('cliente_id',id)]);
    const mov=[...vs.map(v=>({f:v.fecha,d:'Venta #'+v.consecutivo,c:+v.total,a:0})),...ab.map(a=>({f:a.fecha,d:'Abono '+a.forma_pago,c:0,a:+a.valor}))].sort((a,b)=>a.f.localeCompare(b.f));let s=0;
    modal(`<h2>Historial</h2><table><thead><tr><th>Fecha</th><th>Detalle</th><th class="r">Cargo</th><th class="r">Abono</th><th class="r">Saldo</th></tr></thead>${mov.map(m=>{s+=m.c-m.a;return `<tr><td>${fecha(m.f)}</td><td>${esc(m.d)}</td><td class="num">${m.c?money(m.c):''}</td><td class="num">${m.a?money(m.a):''}</td><td class="num">${money(s)}</td></tr>`}).join('')}</table>`)});
};

/* ================= PRODUCTOS ================= */
V.productos=async()=>{
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#star"/></svg><h1>Productos</h1></div><div class="row" style="margin-bottom:12px"><label style="flex:3">Buscar por nombre o código<input id="pq" placeholder="Ej. leche entera o 7702…"></label><button class="btn p" id="pn">Nuevo producto</button>${puede('admin','compras')?'<button class="btn" id="pi">Importar desde Excel (CSV)</button><button class="btn" id="pe">Exportar todo</button>':''}</div><div class="card scroll"><table><thead><tr><th>Código</th><th>Artículo</th><th>IVA</th><th class="r">Costo + IVA</th><th class="r">Precio 1</th><th class="r">Util.</th><th></th></tr></thead><tbody id="pl"><tr><td colspan="7" class="muted">${cat.prods.size} productos en el catálogo. Busque uno.</td></tr></tbody></table></div>`;
  const buscar=async()=>{const q=$('#pq').value.trim();if(!q)return;let r=[];const pc=await porCodigo(q);if(pc){const {data}=await sb.from('productos').select(SELP).eq('id',pc.id).single();r=[data]}else r=await porNombre(q);
    $('#pl').innerHTML=r.map(p=>`<tr><td>${esc(p.codigos?.[0]?.codigo||'')}</td><td>${esc(p.nombre)} ${p.activo?'':'<span class="tag">Inactivo</span>'}</td><td>${p.iva}%</td><td class="num">${money(p.costo*(1+p.iva/100))}</td><td class="num">${money(p.precios[0])}</td><td class="num">${p.utilidad[0]}%</td><td><button class="btn s" data-id="${p.id}">Editar</button></td></tr>`).join('')||'<tr><td colspan="7" class="muted">Nada encontrado.</td></tr>';
    $('#pl').querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>editarProducto(r.find(p=>p.id==b.dataset.id),buscar))};
  $('#pq').onkeydown=e=>{if(e.key==='Enter')buscar()};$('#pq').focus();$('#pn').onclick=()=>editarProducto(null,buscar);
  $('#pe')&&($('#pe').onclick=()=>csv('productos',[['codigo','nombre','categoria','iva','costo_antes_iva','utilidad1','precio1','precio2','precio3'],...[...cat.prods.values()].map(p=>[p.codigos?.[0]?.codigo,p.nombre,cats.find(c=>c.id===p.categoria_id)?.nombre||'',p.iva,p.costo,p.utilidad[0],p.precios[0],p.precios[1],p.precios[2]])]));
  $('#pi')&&($('#pi').onclick=importar);
};
function importar(){modal(`<h2>Importar productos</h2><p class="muted">Guarde el Excel como CSV. Columnas (en este orden, con fila de títulos): <b>codigo; nombre; iva; costo_antes_iva; utilidad; categoria</b>. Si el código ya existe, se actualiza el producto.</p><input type="file" id="fi" accept=".csv,.txt"><p id="fm" class="muted"></p><button class="btn p" id="fg" disabled>Importar</button>`);
  let filas=[];$('#fi').onchange=async e=>{const t=await e.target.files[0].text();const sep=t.split('\n')[0].includes(';')?';':',';filas=t.split(/\r?\n/).slice(1).filter(Boolean).map(l=>l.split(sep).map(x=>x.replace(/^"|"$/g,'').trim())).filter(f=>f[0]&&f[1]);$('#fm').textContent=filas.length+' productos listos para importar.';$('#fg').disabled=!filas.length};
  $('#fg').onclick=async()=>{$('#fg').disabled=true;let n=0,u=0;const catId=async nm=>{if(!nm)return null;let c=cats.find(x=>x.nombre===nm.toUpperCase());if(!c){const {data}=await sb.from('categorias').insert({nombre:nm.toUpperCase()}).select().single();if(data){cats.push(data);c=data}}return c?.id||null};
    for(const f of filas){const [codigo,nombre,iva,costo,util,catn]=f;const row={nombre,iva:[0,5,19].includes(+iva)?+iva:19,costo:+String(costo).replace(/\./g,'').replace(',','.')||0,utilidad:[+util||20,0,0,0,0],categoria_id:await catId(catn)};
      const ex=await porCodigo(codigo);if(ex){await sb.from('productos').update(row).eq('id',ex.id);u++}else{const {data,error}=await sb.from('productos').insert(row).select('id').single();if(!error){await sb.from('codigos').insert({codigo,producto_id:data.id,principal:true});n++}}
      if((n+u)%25===0)$('#fm').textContent=`Importando… ${n+u} de ${filas.length}`}
    cerrar();toast(`${n} nuevos, ${u} actualizados`);cargarCatalogo()}}
function editarProducto(p,despues,codigoInicial){p=p||{nombre:'',iva:19,costo:0,utilidad:[20,0,0,0,0],precios:[0,0,0,0,0],categoria_id:null,unidad:'Und',stock_min:0,activo:true,pesado_plu:'',codigos:codigoInicial?[{codigo:codigoInicial}]:[]};
  let cods=p.codigos.map(c=>c.codigo);
  modal(`<h2>${p.id?'Editar':'Nuevo'} producto</h2><div class="row"><label style="flex:1 1 100%">Nombre<input id="eN" value="${esc(p.nombre)}"></label>
  <label>Categoría<select id="eC"><option value="">—</option>${cats.map(c=>`<option value="${c.id}" ${c.id===p.categoria_id?'selected':''}>${esc(c.nombre)}</option>`).join('')}</select></label>
  <label>IVA<select id="eI">${[0,5,19].map(i=>`<option ${i==p.iva?'selected':''} value="${i}">${i?'IVA '+i+'%':'Excluido'}</option>`).join('')}</select></label>
  <label>Unidad<input id="eU" value="${esc(p.unidad)}"></label><label>Stock mínimo<input id="eS" type="number" value="${p.stock_min}"></label><label>PLU báscula (pesados)<input id="eP" value="${esc(p.pesado_plu||'')}"></label></div>
  <div class="row gap"><label>Costo antes de IVA<input id="eCo" type="number" step="any" value="${+p.costo}"></label><label>Costo con IVA<input id="eCd" type="number" step="any"></label></div>
  <table class="gap"><thead><tr><th>Lista</th><th>% Utilidad</th><th class="r">Precio (redondeado a la centena)</th></tr></thead><tbody>${[0,1,2,3,4].map(i=>`<tr><td>Precio ${i+1}</td><td><input class="eUt" type="number" step="any" value="${p.utilidad[i]}" style="max-width:110px"></td><td class="num ePr"></td></tr>`).join('')}</tbody></table>
  <h2 style="margin-top:14px">Códigos de barras</h2><input id="eNc" placeholder="Escanee o escriba un código y Enter"><div id="eCs" style="margin-top:8px"></div>
  <label style="margin-top:10px;display:flex;gap:8px;align-items:center"><input id="eA" type="checkbox" ${p.activo?'checked':''} style="width:auto;min-height:0"> Activo</label>
  <div class="row gap"><button class="btn p" id="eG">Guardar</button><button class="btn" id="eX">Cancelar</button></div>`);
  const calc=()=>{const c=+$('#eCo').value,iva=+$('#eI').value;document.querySelectorAll('.eUt').forEach((u,i)=>{const ut=+u.value;document.querySelectorAll('.ePr')[i].textContent=ut>0?money(Math.ceil(c*(1+iva/100)*(1+ut/100)/100)*100):'—'})};
  const sync=()=>{$('#eCd').value=Math.round($('#eCo').value*(1+$('#eI').value/100)*100)/100;calc()};sync();
  $('#eCo').oninput=sync;$('#eI').onchange=sync;$('#eCd').oninput=()=>{$('#eCo').value=Math.round($('#eCd').value/(1+$('#eI').value/100)*100)/100;calc()};document.querySelectorAll('.eUt').forEach(u=>u.oninput=calc);
  const pc=()=>{$('#eCs').innerHTML=cods.map((c,i)=>`<span class="tag ok" style="margin:2px">${esc(c)} <button data-i="${i}" style="border:0;background:none;cursor:pointer;color:inherit" aria-label="Quitar">✕</button></span>`).join('')||'<span class="muted">Sin códigos</span>';$('#eCs').querySelectorAll('button').forEach(b=>b.onclick=()=>{cods.splice(b.dataset.i,1);pc()})};pc();
  $('#eNc').onkeydown=async e=>{if(e.key!=='Enter')return;e.preventDefault();const c=e.target.value.trim();if(!c)return;const x=await porCodigo(c);if(x&&x.id!==p.id)return toast('Ese código ya es de: '+x.nombre);if(!cods.includes(c))cods.push(c);e.target.value='';pc()};
  $('#eX').onclick=cerrar;(p.id?$('#eCo'):$('#eN')).focus();
  $('#eG').onclick=async()=>{const row={nombre:$('#eN').value.trim(),categoria_id:+$('#eC').value||null,iva:+$('#eI').value,unidad:$('#eU').value,stock_min:+$('#eS').value,costo:+$('#eCo').value,utilidad:[...document.querySelectorAll('.eUt')].map(u=>+u.value),activo:$('#eA').checked,pesado_plu:$('#eP').value.trim()||null};
    if(!row.nombre)return toast('Falta el nombre');if(!cods.length&&!row.pesado_plu)return toast('Agregue al menos un código');
    let id=p.id;const r=id?await sb.from('productos').update(row).eq('id',id):await sb.from('productos').insert(row).select('id').single();if(r.error)return err(r.error);id=id||r.data.id;
    await sb.from('codigos').delete().eq('producto_id',id);if(cods.length){const c2=await sb.from('codigos').insert(cods.map((c,i)=>({codigo:c,producto_id:id,principal:i===0})));if(c2.error)return err(c2.error)}
    const {data:np}=await sb.from('productos').select(SELP).eq('id',id).single();cat.prods.set(id,np);cods.forEach(c=>cat.porCod.set(c,np));if(np.pesado_plu)cat.porPlu.set(String(+np.pesado_plu),np);
    cerrar();toast('Producto guardado');despues&&despues(id)};
}

/* ================= PROMOCIONES ================= */
V.promociones=async()=>{
  const {data}=await sb.from('promociones').select('*,productos(nombre,precios)').order('id',{ascending:false});
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#star"/></svg><h1>Promociones</h1></div>${puede('admin','compras')?`<div class="card"><div class="row"><label style="flex:2">Producto (código)<input id="oc"></label><label>Tipo<select id="ot"><option value="porcentaje">% de descuento</option><option value="precio">Precio fijo</option></select></label><label>Valor<input id="ov" type="number"></label><label>Desde<input id="od" type="date" value="${hoy()}"></label><label>Hasta<input id="oh" type="date"></label><button class="btn p" id="og">Crear</button></div><p id="op" class="muted" style="margin-bottom:0"></p></div>`:''}
  <div class="card scroll gap"><table><thead><tr><th>Producto</th><th>Promoción</th><th class="r">Precio normal</th><th>Vigencia</th><th>Estado</th><th></th></tr></thead><tbody>${(data||[]).map(o=>`<tr><td>${esc(o.productos?.nombre)}</td><td>${o.tipo==='porcentaje'?o.valor+'% menos':money(o.valor)}</td><td class="num">${money(o.productos?.precios?.[0])}</td><td>${o.desde} → ${o.hasta||'sin fin'}</td><td>${o.activa?'<span class="tag ok">Activa</span>':'<span class="tag w">Apagada</span>'}</td><td>${puede('admin','compras')?`<button class="btn s" data-o="${o.id}" data-a="${o.activa}">${o.activa?'Apagar':'Activar'}</button>`:''}</td></tr>`).join('')||'<tr><td colspan="6" class="muted">Sin promociones.</td></tr>'}</tbody></table></div>`;
  let p=null;$('#oc')&&($('#oc').onkeydown=async e=>{if(e.key==='Enter'){p=await porCodigo($('#oc').value);$('#op').textContent=p?p.nombre+' · precio 1 '+money(p.precios[0]):'Código no existe'}});
  $('#og')&&($('#og').onclick=async()=>{if(!p)return toast('Escanee el código y Enter');const {error}=await sb.from('promociones').insert({producto_id:p.id,tipo:$('#ot').value,valor:+$('#ov').value,desde:$('#od').value,hasta:$('#oh').value||null});if(error)return err(error);await cargarCatalogo();V.promociones()});
  main.querySelectorAll('[data-o]').forEach(b=>b.onclick=async()=>{await sb.from('promociones').update({activa:b.dataset.a!=='true'}).eq('id',b.dataset.o);await cargarCatalogo();V.promociones()});
};

/* ================= COMPRAS ================= */
V.compras=async()=>{
  const {data}=await sb.from('compras').select('*,terceros(nombre),bodegas(nombre)').order('id',{ascending:false}).limit(80);
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#star"/></svg><h1>Liquidar facturas de compra</h1></div><div class="row" style="margin-bottom:12px"><button class="btn p" id="cn">Liquidar factura nueva</button><button class="btn" id="cs">Nuevo documento soporte</button><label style="flex:2"><input id="cf" placeholder="Filtrar por proveedor o factura"></label></div><div class="card scroll"><table><thead><tr><th>No.</th><th>Tipo</th><th>Factura</th><th>Proveedor</th><th>Bodega</th><th>Fecha</th><th class="r">Total</th><th>Estado</th><th></th></tr></thead><tbody id="cl"></tbody></table></div>`;
  const pinta=()=>{const q=$('#cf').value.toLowerCase();$('#cl').innerHTML=(data||[]).filter(c=>((c.terceros?.nombre||'')+(c.numero_factura||'')).toLowerCase().includes(q)).map(c=>`<tr><td>${c.id}</td><td>${c.tipo==='soporte'?'Doc. soporte':'Compra'}</td><td>${esc(c.numero_factura)}</td><td>${esc(c.terceros?.nombre)}</td><td>${esc(c.bodegas?.nombre)}</td><td>${fecha(c.creado)}</td><td class="num">${money(c.total)}</td><td><span class="tag ${c.estado==='generada'?'ok':'w'}">${c.estado}</span></td><td><button class="btn s" data-id="${c.id}">${c.estado==='borrador'?'Editar':'Ver'}</button></td></tr>`).join('')||'<tr><td colspan="9" class="muted">Todavía no hay compras.</td></tr>';
    $('#cl').querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>compra(+b.dataset.id))};
  $('#cf').oninput=pinta;pinta();$('#cn').onclick=()=>compra(null,'compra');$('#cs').onclick=()=>compra(null,'soporte');
};
async function compra(id,tipo){
  let c,items=[];
  if(id){const {data}=await sb.from('compras').select('*,terceros(nit,nombre),compra_items(*,productos('+SELP+'))').eq('id',id).single();c=data;items=data.compra_items.map(i=>({p:i.productos,cant:+i.cantidad,costo:+i.costo,iva:+i.iva,ant:i.costo_anterior}))}
  else c={estado:'borrador',tipo_costo:'despues',bodega_id:bodega,tipo};
  const ro=c.estado!=='borrador';
  main.innerHTML=`<h1>${c.tipo==='soporte'?'Documento soporte':'Compra'} ${id||'nueva'} ${ro?'<span class="tag ok">'+c.estado+'</span>':''}</h1>
  <div class="card"><div class="row"><label style="flex:2">Proveedor (NIT o nombre)<input id="cT" value="${esc(c.terceros?c.terceros.nit+' - '+c.terceros.nombre:'')}" ${ro?'disabled':''} list="dlT"><datalist id="dlT"></datalist></label><label>No. factura<input id="cF" value="${esc(c.numero_factura||'')}" ${ro?'disabled':''}></label>
  <label>Bodega<select id="cB" ${ro?'disabled':''}>${bodegas.map(b=>`<option value="${b.id}" ${b.id===c.bodega_id?'selected':''}>${esc(b.nombre)}</option>`).join('')}</select></label>
  <label>Costo digitado<select id="cTC" ${ro?'disabled':''}><option value="despues" ${c.tipo_costo==='despues'?'selected':''}>Después de impuesto</option><option value="antes" ${c.tipo_costo==='antes'?'selected':''}>Antes de impuesto</option></select></label></div></div>
  ${ro?'':`<div class="card gap"><div class="row"><label style="flex:2">Código<input id="cC" autocomplete="off"></label><label>Cantidad<input id="cQ" type="number" step="any" value="1"></label><label>Costo unitario de la factura<input id="cK" type="number" step="any" placeholder="vacío = costo actual"></label><button class="btn" id="cBN">Buscar nombre (F3)</button></div><p class="muted" style="margin:8px 0 0;font-size:13px">Enter en código pasa a cantidad, Enter en cantidad pasa a costo, Enter en costo agrega. Si el código no existe, se abre el formulario para crearlo. El borrador se guarda solo.</p></div>`}
  <div class="card scroll gap"><table><thead><tr><th>#</th><th>Artículo</th><th class="r">Cant</th><th class="r">Costo + IVA anterior</th><th class="r">Costo + IVA nuevo</th><th class="r">Dif.</th><th class="r">Precio 1 nuevo</th><th class="r">Subtotal</th><th></th></tr></thead><tbody id="cI"></tbody></table></div>
  <div class="row" style="margin-top:14px;justify-content:space-between"><div style="font-size:24px;font-weight:800">Total <span id="cTot" style="color:var(--acc)"></span></div><div class="row">${ro?'<button class="btn" id="cV">Volver</button>':'<button class="btn" id="cS">Guardar borrador</button><button class="btn p" id="cGn">Liquidar y generar</button>'}</div></div>`;
  let auto=null;const tot=()=>Math.ceil(items.reduce((s,i)=>s+i.cant*i.costo*(1+i.iva/100),0));
  const pinta=()=>{$('#cI').innerHTML=items.map((i,k)=>{const prev=(ro?i.ant:i.p.costo)*(1+i.iva/100),nuevo=i.costo*(1+i.iva/100),d=prev?((nuevo-prev)/prev*100):0,p1=i.p.utilidad[0]>0?Math.ceil(nuevo*(1+i.p.utilidad[0]/100)/100)*100:0;
    return `<tr><td>${k+1}</td><td>${esc(i.p.nombre)}</td><td class="num">${ro?i.cant:`<input type="number" step="any" value="${i.cant}" data-q="${k}" style="width:80px;min-height:32px">`}</td><td class="num">${money(prev)}</td><td class="num">${ro?money(nuevo):`<input type="number" step="any" value="${Math.round(nuevo*100)/100}" data-c="${k}" style="width:110px;min-height:32px">`}</td><td class="num">${Math.abs(d)>10?`<span class="tag">${d>0?'+':''}${d.toFixed(0)}%</span>`:d.toFixed(1)+'%'}</td><td class="num">${money(p1)}</td><td class="num">${money(i.cant*nuevo)}</td><td>${ro?'':`<button class="btn s" data-x="${k}" aria-label="Quitar">✕</button>`}</td></tr>`}).join('')||'<tr><td colspan="9" class="muted">Agregue los artículos de la factura.</td></tr>';
    $('#cTot').textContent=money(tot());
    $('#cI').querySelectorAll('[data-q]').forEach(n=>n.onchange=()=>{items[n.dataset.q].cant=+n.value;pinta()});
    $('#cI').querySelectorAll('[data-c]').forEach(n=>n.onchange=()=>{const i=items[n.dataset.c];i.costo=+n.value/(1+i.iva/100);pinta()});
    $('#cI').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{items.splice(b.dataset.x,1);pinta()});
    if(!ro){clearTimeout(auto);auto=setTimeout(()=>{if(items.length&&terceroId)guardar(true)},2500)}};
  if(ro){pinta();$('#cV').onclick=()=>ir('compras');return}
  let terceroId=c.tercero_id||null;pinta();
  $('#cT').oninput=async e=>{const q=e.target.value.split(' - ')[0].trim().replace(/[,()%]/g,'');if(q.length<2)return;const {data}=await sb.from('terceros').select('id,nit,nombre').or(`nit.ilike.%${q}%,nombre.ilike.%${q}%`).limit(10);
    $('#dlT').innerHTML=(data||[]).map(t=>`<option value="${esc(t.nit+' - '+t.nombre)}">`).join('');const m=(data||[]).find(t=>t.nit+' - '+t.nombre===e.target.value);terceroId=m?m.id:null};
  let pend=null;const C=$('#cC'),Q=$('#cQ'),K=$('#cK');C.focus();
  const add=()=>{if(!pend)return;const iva=+pend.iva;const k=K.value===''?+pend.costo:(+K.value)/($('#cTC').value==='despues'?1+iva/100:1);items.push({p:pend,cant:+Q.value||1,costo:k,iva});pend=null;C.value='';Q.value=1;K.value='';pinta();C.focus()};
  const usar=p=>{pend=p;C.value=p.nombre;Q.select();Q.focus()};
  C.onkeydown=async e=>{if(e.key==='F3'){e.preventDefault();return buscador(usar)}if(e.key!=='Enter')return;const v=C.value.trim();if(!v)return;const p=await porCodigo(v);if(!p){editarProducto(null,async nid=>{const {data}=await sb.from('productos').select(SELP).eq('id',nid).single();usar(data)},v);return}usar(p)};
  Q.onkeydown=e=>{if(e.key==='Enter')K.focus()};K.onkeydown=e=>{if(e.key==='Enter')add()};$('#cBN').onclick=()=>buscador(usar);
  const guardar=async(silencio)=>{if(!terceroId){const n=$('#cT').value.split(' - ')[0].trim();const {data}=await sb.from('terceros').select('id').eq('nit',n).maybeSingle();terceroId=data?.id}
    if(!terceroId){if(!silencio)toast('Elija un proveedor de la lista (o créelo en Proveedores)');return null}
    const row={tercero_id:terceroId,numero_factura:$('#cF').value.replace(/\D/g,'')||null,bodega_id:+$('#cB').value,tipo_costo:$('#cTC').value,tipo:c.tipo||'compra',total:tot()};
    const r=id?await sb.from('compras').update(row).eq('id',id):await sb.from('compras').insert(row).select('id').single();
    if(r.error){err(/compras_unica/.test(r.error.message)?'Esa factura de ese proveedor ya está cargada':r.error);return null}id=id||r.data.id;
    await sb.from('compra_items').delete().eq('compra_id',id);if(items.length){const r2=await sb.from('compra_items').insert(items.map(i=>({compra_id:id,producto_id:i.p.id,cantidad:i.cant,costo:i.costo,iva:i.iva})));if(r2.error){err(r2.error);return null}}
    return id};
  $('#cS').onclick=async()=>{if(await guardar()){toast('Borrador guardado');ir('compras')}};
  $('#cGn').onclick=async()=>{if(!items.length)return toast('No hay artículos');const altas=items.filter(i=>i.p.costo&&Math.abs(i.costo-i.p.costo)/i.p.costo>.1);
    modal(`<h2>Generar por ${money(tot())}</h2><p>Bodega: <b>${esc(bnom(+$('#cB').value))}</b>. Suma las existencias y actualiza costos y precios. No se puede deshacer.</p>${altas.length?`<p><span class="tag">${altas.length} artículo(s) cambian más del 10%</span><br>${altas.map(i=>esc(i.p.nombre)).join(', ')}</p>`:''}<div class="row"><button class="btn p" id="ok">Sí, generar</button><button class="btn" id="no">No</button></div>`);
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
    $('#xl').innerHTML=r.slice(0,400).map(x=>`<tr><td>${esc(x.productos.nombre)}</td><td class="num">${+x.cantidad}</td><td class="num">${+x.productos.stock_min}</td><td class="num">${money(val(x))}</td><td>${x.cantidad<0?'<span class="tag">Negativo</span>':x.cantidad<x.productos.stock_min?'<span class="tag w">Pedir</span>':''}</td><td><button class="btn s" data-k="${x.productos.id}">Kardex</button>${puede('admin','compras')?` <button class="btn s" data-a="${x.productos.id}">Ajustar</button>`:''}</td></tr>`).join('')||'<tr><td colspan="6" class="muted">Sin datos. Las existencias aparecen al generar compras y ventas.</td></tr>';
    $('#xl').querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>kardex(+b.dataset.k));
    $('#xl').querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{const x=all.find(y=>y.productos.id==b.dataset.a);modal(`<h2>Ajustar ${esc(x.productos.nombre)}</h2><p>Existencia en sistema: <b>${+x.cantidad}</b></p><div class="row"><label>Cantidad real contada<input id="aq" type="number" step="any" value="${+x.cantidad}"></label><label style="flex:2">Motivo<input id="am" placeholder="Conteo físico, vencido, daño…"></label></div><button class="btn p gap" id="ag">Ajustar</button>`);$('#aq').select();
      $('#ag').onclick=async()=>{if(!$('#am').value)return toast('Escriba el motivo');const {error}=await sb.rpc('ajustar',{p_producto:x.productos.id,p_bodega:bodega,p_nueva:+$('#aq').value,p_motivo:$('#am').value});if(error)return err(error);cerrar();V.existencias()}})};
  $('#xq').oninput=pinta;$('#xf').onchange=pinta;pinta();
  $('#xe').onclick=()=>csv('existencias_'+bnom(bodega),[['producto','existencia','minimo','valor_costo'],...all.map(x=>[x.productos.nombre,x.cantidad,x.productos.stock_min,Math.round(val(x))])]);
};
async function kardex(pid){const {data}=await sb.from('movimientos').select('*').eq('producto_id',pid).eq('bodega_id',bodega).order('id',{ascending:false}).limit(200);
  modal(`<h2>Kardex · ${esc(cat.prods.get(pid)?.nombre||'')}</h2><div class="scroll"><table><thead><tr><th>Fecha</th><th>Movimiento</th><th>Referencia</th><th class="r">Cantidad</th></tr></thead>${(data||[]).map(m=>`<tr><td>${fecha(m.fecha)}</td><td>${esc(m.tipo)}</td><td>${esc(m.referencia)}</td><td class="num">${m.cantidad>0?'+':''}${+m.cantidad}</td></tr>`).join('')||'<tr><td class="muted">Sin movimientos</td></tr>'}</table></div>`)}

/* ================= TRASLADOS ================= */
V.traslados=async()=>{
  const {data}=await sb.from('traslados').select('*,productos(nombre)').order('id',{ascending:false}).limit(60);
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#star"/></svg><h1>Traslados entre sedes</h1></div><div class="card"><div class="row"><label>Desde<select id="tO">${bodegas.map(b=>`<option value="${b.id}" ${b.id===bodega?'selected':''}>${esc(b.nombre)}</option>`).join('')}</select></label><label>Hacia<select id="tD">${bodegas.map(b=>`<option value="${b.id}">${esc(b.nombre)}</option>`).join('')}</select></label></div>
  <div class="row gap"><label style="flex:2">Código<input id="tC"></label><label>Cantidad<input id="tQ" type="number" step="any" value="1"></label><button class="btn" id="tA">Agregar a la lista</button></div><table class="gap" id="tL"></table><button class="btn p gap" id="tG">Hacer traslado</button></div>
  <div class="card scroll gap"><table><thead><tr><th>Fecha</th><th>Artículo</th><th>Desde</th><th>Hacia</th><th class="r">Cant</th></tr></thead><tbody>${(data||[]).map(t=>`<tr><td>${fecha(t.fecha)}</td><td>${esc(t.productos?.nombre)}</td><td>${esc(bnom(t.origen))}</td><td>${esc(bnom(t.destino))}</td><td class="num">${+t.cantidad}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">Sin traslados.</td></tr>'}</tbody></table></div>`;
  const lst=[];let p=null;const pinta=()=>$('#tL').innerHTML=lst.map((x,i)=>`<tr><td>${esc(x.p.nombre)}</td><td class="num">${x.q}</td><td><button class="btn s" data-i="${i}">✕</button></td></tr>`).join('');
  $('#tL').onclick=e=>{const b=e.target.closest('[data-i]');if(b){lst.splice(b.dataset.i,1);pinta()}};
  $('#tC').focus();$('#tC').onkeydown=async e=>{if(e.key==='Enter'){p=await porCodigo($('#tC').value);if(!p)return toast('Código no existe');$('#tC').value=p.nombre;$('#tQ').select();$('#tQ').focus()}};
  const add=()=>{if(!p)return toast('Escanee un código');lst.push({p,q:+$('#tQ').value});p=null;$('#tC').value='';$('#tQ').value=1;pinta();$('#tC').focus()};$('#tA').onclick=add;$('#tQ').onkeydown=e=>{if(e.key==='Enter')add()};
  $('#tG').onclick=async()=>{if(!lst.length)return toast('Lista vacía');if($('#tO').value===$('#tD').value)return toast('Elija sedes distintas');$('#tG').disabled=true;
    for(const x of lst){const {error}=await sb.rpc('trasladar',{p_origen:+$('#tO').value,p_destino:+$('#tD').value,p_producto:x.p.id,p_cant:x.q});if(error)return err(error)}
    imprimir({titulo:`TRASLADO ${bnom(+$('#tO').value)} → ${bnom(+$('#tD').value)}`,items:lst.map(x=>({cantidad:x.q,nombre:x.p.nombre,precio:0})),total:0,extra:'<br>Entrega: __________<br>Recibe: __________'});toast('Traslado hecho');V.traslados()};
};

/* ================= TERCEROS ================= */
V.terceros=async()=>{
  const {data}=await sb.from('terceros').select('*').order('nombre').limit(2000);
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#star"/></svg><h1>Proveedores y clientes</h1></div><div class="card"><div class="row"><label>NIT / CC<input id="tN"></label><label style="flex:2">Nombre<input id="tNo"></label><label>Tipo<select id="tT"><option>proveedor</option><option>cliente</option><option>ambos</option></select></label><label>Teléfono<input id="tTe"></label><label style="flex:2">Dirección<input id="tDi"></label><button class="btn p" id="tG">Agregar</button></div></div>
  <div class="row gap"><label style="flex:1"><input id="tq" placeholder="Filtrar"></label></div><div class="card scroll gap"><table><thead><tr><th>NIT</th><th>Nombre</th><th>Tipo</th><th>Teléfono</th><th>Dirección</th><th></th></tr></thead><tbody id="tl"></tbody></table></div>`;
  const pinta=()=>{const q=$('#tq').value.toLowerCase();$('#tl').innerHTML=data.filter(t=>(t.nit+t.nombre).toLowerCase().includes(q)).slice(0,300).map(t=>`<tr><td>${esc(t.nit)}</td><td>${esc(t.nombre)}</td><td>${esc(t.tipo)}</td><td>${esc(t.telefono||'')}</td><td>${esc(t.direccion||'')}</td><td><button class="btn s" data-e="${t.id}">Editar</button></td></tr>`).join('')||'<tr><td colspan="6" class="muted">Sin registros.</td></tr>';
    $('#tl').querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{const t=data.find(x=>x.id==b.dataset.e);modal(`<h2>Editar ${esc(t.nombre)}</h2><div class="row"><label style="flex:2">Nombre<input id="eo" value="${esc(t.nombre)}"></label><label>Tipo<select id="et">${['proveedor','cliente','ambos'].map(x=>`<option ${x===t.tipo?'selected':''}>${x}</option>`).join('')}</select></label><label>Teléfono<input id="ee" value="${esc(t.telefono||'')}"></label><label style="flex:2">Dirección<input id="ed" value="${esc(t.direccion||'')}"></label></div><button class="btn p gap" id="eg">Guardar</button>`);
      $('#eg').onclick=async()=>{const {error}=await sb.from('terceros').update({nombre:$('#eo').value.toUpperCase(),tipo:$('#et').value,telefono:$('#ee').value,direccion:$('#ed').value}).eq('id',t.id);if(error)return err(error);cerrar();V.terceros()}})};
  $('#tq').oninput=pinta;pinta();
  $('#tG').onclick=async()=>{const r={nit:$('#tN').value.replace(/[^\dA-Za-z]/g,''),nombre:$('#tNo').value.trim().toUpperCase(),tipo:$('#tT').value,telefono:$('#tTe').value,direccion:$('#tDi').value};if(!r.nit||!r.nombre)return toast('NIT y nombre son obligatorios');const {error}=await sb.from('terceros').insert(r);if(error)return err(/duplicate/.test(error.message)?'Ese NIT ya existe':error);toast('Guardado');V.terceros()};
};

/* ================= INFORMES ================= */
const INF=[['resumen','Resumen del día'],['dia','Ventas por día'],['articulo','Ventas por artículo'],['categoria','Ventas por categoría'],['cajero','Ventas por cajero'],['hora','Ventas por hora'],['iva','Informe de IVA'],['ventas','Facturas realizadas'],['compras','Compras por proveedor'],['utilidad','Utilidad'],['inventario','Inventario valorizado'],['ajustes','Ajustes de inventario']];
let infSel='resumen';
V.informes=async()=>{
  const GR={Facturación:['resumen','dia','articulo','categoria','cajero','hora','iva','ventas','utilidad'],Compras:['compras'],Inventario:['inventario','ajustes']};
  let grp=Object.keys(GR).find(g=>GR[g].includes(infSel))||'Facturación';
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#star"/></svg><h1>Informes</h1></div><div class="inf"><div class="tree"><b>INFORMES</b>${Object.keys(GR).map(g=>`<button data-g="${g}" class="${g===grp?'on':''}">${g}</button>`).join('')}</div>
  <div><div class="bots" id="bots"></div><div class="card gap"><div class="row"><label>Desde<input id="iD" type="date" value="${hoy()}"></label><label>Hasta<input id="iH" type="date" value="${hoy()}"></label><label>Sede<select id="iB"><option value="">Todas</option>${bodegas.map(b=>`<option value="${b.id}" ${b.id===bodega?'selected':''}>${esc(b.nombre)}</option>`).join('')}</select></label><button class="btn p" id="iG">Consultar</button><button class="btn" id="iX">Exportar a Excel</button></div></div><div id="iR" class="gap"></div></div></div>`;
  const pintaB=()=>{const bs=$('#bots');bs.dataset.t=grp.toUpperCase();let n=0;Object.entries(GR).forEach(([g,l])=>l.forEach(k=>{n++;if(g===grp)bs.insertAdjacentHTML('beforeend',`<button data-t="${k}" class="${k===infSel?'on':''}">${n}. ${INF.find(x=>x[0]===k)[1]}</button>`)}));
    bs.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{infSel=b.dataset.t;bs.querySelectorAll('[data-t]').forEach(x=>x.classList.toggle('on',x===b));$('#iG').click()})};
  main.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{grp=b.dataset.g;main.querySelectorAll('[data-g]').forEach(x=>x.classList.toggle('on',x===b));$('#bots').innerHTML='';pintaB()});pintaB();
  let filas=[];
  const tabla=(cab,rows,num=[])=>{filas=[cab,...rows];return `<div class="card scroll"><table><thead><tr>${cab.map((c,i)=>`<th class="${num.includes(i)?'r':''}">${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td class="${num.includes(i)?'num':''}">${num.includes(i)&&typeof c==='number'?money(c):esc(c)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${cab.length}" class="muted">Sin datos en el periodo.</td></tr>`}</tbody></table></div>`};
  const barras=(rows)=>{const m=Math.max(1,...rows.map(r=>r[1]));return `<div class="card">${rows.map(([n,v,x])=>`<div style="margin:6px 0"><div style="display:flex;justify-content:space-between;gap:8px"><span>${esc(n)} <span class="muted">${esc(x??'')}</span></span><b class="num">${money(v)}</b></div><div style="height:6px;background:var(--line);border-radius:3px"><div style="height:6px;width:${v/m*100}%;background:var(--acc);border-radius:3px"></div></div></div>`).join('')||'<p class="muted">Sin datos.</p>'}</div>`};
  async function todas(q){let all=[],i=0;for(;;){const {data,error}=await q().range(i,i+999);if(error)throw error;all=all.concat(data);if(data.length<1000)break;i+=1000}return all}
  $('#iG').onclick=async()=>{const d=new Date($('#iD').value+'T00:00').toISOString(),h=new Date($('#iH').value+'T23:59:59').toISOString(),b=+$('#iB').value||null;$('#iR').innerHTML='<p class="muted">Calculando…</p>';
    const ventas=()=>{let q=sb.from('ventas').select('id,consecutivo,fecha,total,subtotal,iva,descuento,forma_pago,bodega_id,cajero,estado,venta_items(producto_id,nombre,cantidad,precio,costo,iva)').gte('fecha',d).lte('fecha',h).order('id');if(b)q=q.eq('bodega_id',b);return q};
    const vsAll=['resumen','dia','articulo','categoria','cajero','hora','iva','ventas','utilidad'].includes(infSel)?await todas(ventas):[];const vs=vsAll.filter(v=>v.estado==='activa');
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
  const ver=p=>{$('#qr').innerHTML=p?`<div style="font-size:22px;font-weight:700">${esc(p.nombre)}</div>${[0,1,2,3,4].filter(i=>+p.precios[i]).map(i=>`<div>Precio ${i+1}: <b style="font-size:20px">${money(p.precios[i])}</b></div>`).join('')}${cat.promos.has(p.id)?`<div class="tag ok">Promoción: ${money(precioDe(p))}</div>`:''}`:'<p class="muted">No existe.</p>';$('#qc').value='';$('#qc').focus()};
  $('#qc').focus();$('#qc').onkeydown=async e=>{if(e.key==='Enter')ver(await porCodigo($('#qc').value))};$('#qn').onclick=()=>buscador(ver)};

/* ================= USUARIOS ================= */
V.usuarios=async()=>{if(!puede('admin'))return ir('caja');
  const {data}=await sb.from('perfiles').select('*').order('nombre');
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#star"/></svg><h1>Usuarios</h1></div><p class="muted">Cada persona se registra en la pantalla de entrada con "Crear usuario". Aquí le da el permiso y la sede. <b>cajero</b>: vende, cierra turno, devoluciones, gastos, abonos. <b>compras</b>: además compras, productos, ajustes y promociones. <b>admin</b>: todo, incluso anular ventas, descuentos y cambiar precios en caja.</p><div class="card scroll"><table><thead><tr><th>Nombre</th><th>Permiso</th><th>Sede por defecto</th></tr></thead><tbody>${data.map(u=>`<tr><td>${esc(u.nombre)}</td><td><select data-r="${u.id}" ${u.id===yo.id?'disabled':''}>${['pendiente','cajero','compras','admin'].map(r=>`<option ${r===u.rol?'selected':''}>${r}</option>`).join('')}</select></td><td><select data-b="${u.id}"><option value="">—</option>${bodegas.map(b=>`<option value="${b.id}" ${b.id===u.bodega_id?'selected':''}>${esc(b.nombre)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`;
  main.querySelectorAll('[data-r]').forEach(s=>s.onchange=async()=>{const {error}=await sb.from('perfiles').update({rol:s.value}).eq('id',s.dataset.r);error?err(error):toast('Permiso actualizado')});
  main.querySelectorAll('[data-b]').forEach(s=>s.onchange=async()=>{const {error}=await sb.from('perfiles').update({bodega_id:+s.value||null}).eq('id',s.dataset.b);error?err(error):toast('Sede actualizada')});
};

/* ================= CONFIGURACIÓN ================= */
V.config=async()=>{if(!puede('admin'))return ir('caja');
  const campos=[['empresa','Nombre de la empresa'],['nit','NIT'],['resolucion','Texto de resolución DIAN en el tiquete'],['pie','Mensaje al pie del tiquete'],['bascula_prefijo','Prefijo de códigos de báscula'],['bascula_modo','Báscula: el código trae "peso" o "precio"'],['fe_proveedor','Proveedor de facturación electrónica']];
  main.innerHTML=`<div class="page"><svg aria-hidden="true"><use href="#star"/></svg><h1>Configuración</h1></div><div class="card"><h2>Empresa y tiquete</h2><div class="row">${campos.map(([k,n])=>`<label style="flex:1 1 260px">${n}<input data-c="${k}" value="${esc(cfg[k]||'')}"></label>`).join('')}</div><button class="btn p gap" id="gc">Guardar</button>
  <p class="muted" style="font-size:13px">Facturación electrónica DIAN: se conecta con un proveedor autorizado (Siigo, Alegra, Facture, etc.) usando sus datos de acceso. Cuando lo contrate, escriba aquí el nombre y se activa el envío.</p></div>
  <div class="row gap" style="align-items:start"><div class="card" style="flex:1 1 320px"><h2>Sedes / bodegas</h2><table>${bodegas.map(b=>`<tr><td><input data-bn="${b.id}" value="${esc(b.nombre)}"></td><td><input data-bd="${b.id}" value="${esc(b.direccion||'')}" placeholder="Dirección"></td><td><input type="checkbox" data-ba="${b.id}" ${b.activa?'checked':''} style="width:auto;min-height:0" aria-label="Activa"></td></tr>`).join('')}</table><div class="row gap"><label style="flex:2"><input id="nb" placeholder="Nueva sede"></label><button class="btn" id="ab">Agregar</button></div><button class="btn p gap" id="gb">Guardar sedes</button></div>
  <div class="card" style="flex:1 1 280px"><h2>Categorías</h2><div style="max-height:300px;overflow:auto">${cats.map(c=>`<div class="muted">${esc(c.nombre)}</div>`).join('')}</div><div class="row gap"><label style="flex:2"><input id="nc" placeholder="Nueva categoría"></label><button class="btn" id="ac">Agregar</button></div></div></div>`;
  $('#gc').onclick=async()=>{const rows=[...main.querySelectorAll('[data-c]')].map(i=>({clave:i.dataset.c,valor:i.value}));const {error}=await sb.from('config').upsert(rows);if(error)return err(error);rows.forEach(r=>cfg[r.clave]=r.valor);toast('Guardado')};
  $('#ab').onclick=async()=>{const n=$('#nb').value.trim().toUpperCase();if(!n)return;const {data,error}=await sb.from('bodegas').insert({nombre:n}).select().single();if(error)return err(error);bodegas.push(data);V.config()};
  $('#gb').onclick=async()=>{for(const b of bodegas){const r={nombre:main.querySelector(`[data-bn="${b.id}"]`).value.toUpperCase(),direccion:main.querySelector(`[data-bd="${b.id}"]`).value,activa:main.querySelector(`[data-ba="${b.id}"]`).checked};const {error}=await sb.from('bodegas').update(r).eq('id',b.id);if(error)return err(error);Object.assign(b,r)}toast('Sedes guardadas')};
  $('#ac').onclick=async()=>{const n=$('#nc').value.trim().toUpperCase();if(!n)return;const {data,error}=await sb.from('categorias').insert({nombre:n}).select().single();if(error)return err(error);cats.push(data);cats.sort((a,b)=>a.nombre.localeCompare(b.nombre));V.config()};
};

iniciar().catch(()=>mostrarLogin());
}