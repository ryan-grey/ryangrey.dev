'use strict';
(async function () {
  const $ = id => document.getElementById(id);
  const names = ['Method','Icy Veins','Wowhead'];
  const result = await fetch('/nox-lunata/gear.json?v=2');
  if (!result.ok) throw Error('Gear unavailable');
  const catalog = await result.json();
  const allFor = slot => [...new Set([...slot.picks,...slot.other])];
  const label = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const icon = name => '<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
  const outside = (url,txt) => '<a target="_blank" rel="noopener" href="'+url+'">'+label(txt)+'</a>';
  const dlg = $('details');
  let items, slots, guides, storeKey, consensus, custom, mode, owned, classic, feral;
  const session = new Map();
  let farm = false;
  let current = null;
  let opener;
  const targets = () => mode==='main' ? consensus : mode==='custom' ? custom : slots.map(s=>s.picks[Number(mode)]);
  function save() {
    const snapshot = {mode,custom,owned:[...owned],classic};
    session.set(storeKey,snapshot);
    try { localStorage.setItem(storeKey,JSON.stringify(snapshot)); }
    catch { $('note').textContent = 'Browser storage unavailable. Changes will last for this visit.'; }
  }
  const bind = item => '<span class="bind '+item.bind+'">'+item.bind+'</span>';
  function thumb(item) {
    const x = item.icon%8 * 100/7, y = Math.floor(item.icon/8)*25;
    return '<span aria-hidden="true" class="thumb '+item.quality+'" style="--tx:'+x+'%;--ty:'+y+'%"></span>';
  }
  function tile(index,id) {
    const item=items[id], done=owned.has(id);
    const kind=item.type==='Tier 0.5'||item.type==='Quest'||item.type==='Summon'?' · '+item.type:'';
    const where=item.location+' · '+item.from;
    return '<div class="slot'+(done?' collected':'')+'">'+
      '<button class="inspect" data-slot="'+index+'" data-id="'+id+'" aria-haspopup="dialog">'+thumb(item)+
      '<span class="itemmeta"><span class="slotlabel">'+slots[index].slot+kind+bind(item)+'</span>'+
      '<span class="itemname">'+label(item.name)+'</span><span class="origin">'+label(where)+'</span></span></button>'+
      '<button class="tick" data-tick="'+id+'" aria-pressed="'+done+'" aria-label="Collected '+label(item.name)+'" title="Mark collected">'+
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/>'+(done?'<use href="#check"/>':'')+'</svg></button></div>';
  }
  function progress() {
    const picks=targets(), n=picks.filter(id=>owned.has(id)).length;
    $('number').innerHTML=n+' <small>/ '+slots.length+'</small>';
    $('pip').setAttribute('aria-valuemax',slots.length);
    $('pip').setAttribute('aria-valuenow',n);
    $('pip').innerHTML=picks.map((id,i)=>'<span class="'+(i<n?'done':'')+'"></span>').join('');
  }
  function render() {
    $('preset').querySelector('[value=custom]').hidden = mode!=='custom' && custom.every((id,i)=>id===consensus[i]);
    $('preset').value=mode;
    const cards=targets().map((id,i)=>tile(i,id));
    $('left').innerHTML=cards.slice(0,7).join('');
    $('right').innerHTML=cards.slice(7,14).join('');
    $('bottom').innerHTML=cards.slice(14).join('');
    progress();
    if(farm) renderFarm();
  }
  function renderFarm(){
    const grouped=new Map();
    const text=$('lookup').value.trim().toLowerCase();
    const b=$('binding').value;
    const picks=targets();
    slots.forEach((s,i)=>{
      const pool=$('scope').value==='all'?allFor(s):[picks[i]];
      for(const id of pool){
        const it=items[id];
        if(b!=='any' && b!==it.bind || $('needed').checked && owned.has(id)) continue;
        if(![s.slot,it.name,it.from,it.location,it.type,it.note].join(' ').toLowerCase().includes(text)) continue;
        let group=it.location;
        if(it.location.startsWith('Stratholme ·')) group='Stratholme';
        if(it.location.startsWith('Dire Maul ·')) group='Dire Maul';
        if(!grouped.has(group)) grouped.set(group,[]);
        grouped.get(group).push(tile(i,id));
      }
    });
    $('farmed').innerHTML=[...grouped].sort(([a,x],[b,y])=>y.length-x.length||a.localeCompare(b))
      .map(([k,rows])=>'<section class="farmBlock"><h2>'+label(k)+' <small>'+rows.length+(rows.length===1?' item':' items')+'</small></h2><div class="drops">'+rows.join('')+'</div></section>').join('') ||
      '<p class="empty">No matching pieces. <button id="clear">Clear filters</button></p>';
  }
  function showDialog(heading,body){
    $('kind').textContent=heading;
    $('content').innerHTML=body;
    if(!dlg.open){opener=document.activeElement;dlg.showModal();}
    dlg.scrollTop=0;
    $('close').focus({preventScroll:true});
  }
  function inspect(index,id){
    current={index,id};
    const slot=slots[index], it=items[id], chosen=targets()[index]===id;
    const books=names.filter((n,i)=>slot.picks[i]===id);
    const alt=allFor(slot).filter(x=>x!==id);
    let info=books.map(n=>outside(guides[names.indexOf(n)],n)).join(' · ');
    if(!books.length){
      const affordable=feral ? [15411,13944,17713,280059] : [18507];
      const both=feral ? [272427] : [13208,12554,19047,272413,226786,15805];
      const refs=[];
      if(!affordable.includes(id)) refs.push(outside(guides[0],'Method alternative'));
      if(affordable.includes(id)||both.includes(id)) refs.push(outside(guides[1],'Icy Veins affordable list'));
      info=refs.join(' · ');
    }
    const compare=alt.map(oid=>tile(index,oid)).join('');
    showDialog(slot.slot+' · '+it.type,
      '<div class="dialogTitle">'+thumb(it)+'<div><h2 id="dialogHeading">'+label(it.name)+'</h2>'+
      '<div class="detailMeta">'+it.quality+bind(it)+(it.bind==='BoE'?'Binds when equipped':'Binds when picked up')+'</div></div></div>'+
      '<div class="statline">'+it.stats.map(s=>'<span>'+label(s)+'</span>').join('')+'</div>'+
      '<h3>'+label(it.location)+' · '+label(it.from)+'</h3><p>'+label(it.note)+'</p>'+
      (it.type==='Tier 0.5'?'<p class="sub">'+outside('https://www.method.gg/wow-forever/dungeon-tier-sets-and-full-tier-dungeon-set-quest-chain-guide-in-wow-forever','Wildheart upgrade chain ↗')+'</p>':'')+
      '<div class="byline">'+(books.length?'Top choice in '+books.length+'/3 lists':'Other pick')+' · '+info+'</div>'+
      '<p class="sub">Armory snapshot · '+label(slot.worn)+'</p>'+
      '<div class="actions">'+(chosen?'':'<button class="action" id="choose">Use in my set</button>')+
      '<button class="action" data-tick="'+id+'">'+(owned.has(id)?'Undo collected':'Mark collected')+'</button>'+
      '<a class="sourceLink" href="https://www.wowhead.com/forever/item='+id+'" target="_blank" rel="noopener">Wowhead '+icon('open')+'</a>'+
      '<a class="sourceLink" href="https://forever.warcraftdb.com/data/item/'+id+'" target="_blank" rel="noopener">Item details '+icon('open')+'</a></div>'+
      (compare?'<h3>Compare this slot</h3>'+compare:'<p>All three lists agree on this slot.</p>'));
  }
  function sources(){
    current=null;
    const rationale = feral
      ? 'The shoulders and wrists split three ways. Truestrike Shoulders and Blackmist Armguards add 2.5% hit together and can be farmed on the same Upper Blackrock Spire run. All three lists use two-handed weapons, so there are 16 slots.'
      : 'The legs split three ways, so Method’s Feralheart Pants complete a four-piece set. Restoration uses 17 slots including a separate off-hand.';
    const descriptions = feral ? [
      'Feral DPS pre-raid list and alternatives, including the Cat pieces of Feralheart Raiment.',
      'Complete Feral Cat DPS list and affordable alternatives. Bear tank presets are excluded.',
      'The author’s recommended Cat set before raiding. It favors accessible gear over lengthy Tier 0.5 upgrades.'
    ] : [
      'Restoration pre-raid set and alternatives. The comparison uses one-hand plus off-hand.',
      'Complete pre-raid set, with additional options from the affordable list.',
      'Restoration pre-raid set, including Embrace of the Wind Serpent and the Darkmoon trinket.'
    ];
    showDialog('Sources & method','<h2 id="dialogHeading">Building the set</h2>'+
      '<p class="sub">The recommended set takes the most common first choice for each slot across three Phase 1 pre-raid lists. Rings and trinkets are paired by item. '+rationale+'</p>'+
      names.map((n,i)=>'<div class="guideRow">'+outside(guides[i],n+' ↗')+'<p>'+descriptions[i]+'</p></div>').join('')+
      '<h3>Reading the panel</h3><p>BoE gear can be traded before equipping it. BoP gear binds on pickup. For Tier 0.5, the boss or trash drops the Wildheart ingredient. Select a slot for the upgrade route. Quest and reputation rewards show the source of the finished item.</p>'+
      '<h3>Item records & artwork</h3><p>'+outside('https://forever.warcraftdb.com/','Warcraft DB')+' provides the Forever item records for binding, quality and selected stats. Open an item for full tooltips and source links. '+outside('https://www.method.gg/wow-forever/dungeon-tier-sets-and-full-tier-dungeon-set-quest-chain-guide-in-wow-forever','Method’s dungeon set guide')+' covers the upgrade chain.</p>'+
      '<p class="sub">Nox Lunata’s Dec 21, 2026 portrait and equipped items come from the Blizzard Armory. HD and Classic switch the two official renders. Changing your target list leaves the portrait intact. The forest is an original AI-generated illustration.</p>');
  }
  function setPortrait(sd){
    classic=sd;
    $('character').src='/nox-lunata/'+(sd?'classic':'character')+'.webp';
    $('hd').setAttribute('aria-pressed',!sd);
    $('sd').setAttribute('aria-pressed',sd);
  }
  function toggleFarm(on){
    farm=on;
    $('armour').setAttribute('aria-pressed',!on); $('route').setAttribute('aria-pressed',on);
    $('panel').hidden=on; $('farm').hidden=!on;
    if(on) renderFarm();
  }
  function restore(button){
    if(button?.isConnected) button.focus({preventScroll:true});
    else if(button?.dataset.slot) document.querySelector('main '+(farm?'#farm':'#panel')+' [data-slot="'+button.dataset.slot+'"]')?.focus({preventScroll:true});
    else $('preset').focus({preventScroll:true});
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.hasAttribute('data-sources')) sources();
    if(b.dataset.slot) inspect(Number(b.dataset.slot),Number(b.dataset.id));
    if(b.dataset.tick){
      const id=Number(b.dataset.tick);
      if(owned.has(id)) owned.delete(id); else owned.add(id);
      save();render();
      if(dlg.open && current) inspect(current.index,current.id);
      if(e.detail===0)(dlg.open?dlg:$(farm?'farm':'panel')).querySelector('[data-tick="'+id+'"]')?.focus({preventScroll:true});
    }
    if(b.id==='choose'&&current){
      custom=targets().slice();custom[current.index]=current.id;mode='custom';save();render();dlg.close();
    }
    if(b.id==='clear'){ $('binding').value='any';$('lookup').value='';$('needed').checked=false;renderFarm(); }
  });
  $('close').onclick=()=>dlg.close();
  dlg.addEventListener('close',()=>restore(opener));
  dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();}});
  $('route').onclick=()=>toggleFarm(true);$('armour').onclick=()=>toggleFarm(false);
  $('preset').onchange=e=>{mode=e.target.value;save();render();};
  $('hd').onclick=()=>{setPortrait(false);save();};
  $('sd').onclick=()=>{setPortrait(true);save();};
  for(const id of ['binding','lookup','scope','needed']) $(id).addEventListener('input',renderFarm);
  function changeSpec(){
    const cat = location.hash === '#feral';
    if(feral===cat) return;
    if(dlg.open) dlg.close();
    current=null;
    feral=cat;
    ({items,slots,guides}=feral ? catalog.feral : catalog);
    storeKey=feral?'nox.feral.phase1':'nox.restoration.phase1';
    consensus=slots.map(({picks:[a,b,c],preferred})=> b===c ? b : a===b || a===c ? a : preferred || a);
    let saved=session.get(storeKey);
    if(!saved) try { saved=JSON.parse(localStorage.getItem(storeKey)); } catch {}
    custom=slots.map((slot,i)=>allFor(slot).includes(saved?.custom?.[i])?saved.custom[i]:consensus[i]);
    mode=['main','0','1','2','custom'].includes(saved?.mode)?saved.mode:'main';
    owned=new Set(Array.isArray(saved?.owned)?saved.owned.filter(id=>Number.isInteger(id)&&items[id]):[]);
    document.body.classList.toggle('feral',feral);
    document.title='Nox Lunata · '+(feral?'Feral Cat DPS':'Restoration Druid')+' Pre-Raid BiS | WoW Forever';
    $('specialty').textContent=feral?'Feral Cat DPS':'Restoration Druid';
    $(feral?'cat':'heals').setAttribute('aria-current','page');
    $(feral?'heals':'cat').removeAttribute('aria-current');
    $('guideLinks').innerHTML=names.map((name,i)=>outside(guides[i],name)).join(' · ');
    $('binding').value='any'; $('lookup').value=''; $('needed').checked=false; $('scope').value='picks';
    setPortrait(!!saved?.classic);
    render();
  }
  changeSpec();
  document.querySelector('.specializations').hidden=false;
  window.addEventListener('hashchange',changeSpec);
})().catch(()=>{document.getElementById('note').textContent='The item list could not load. Reload this page or use the guide links below.';});
