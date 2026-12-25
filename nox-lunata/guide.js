'use strict';
(async function () {
  const $ = id => document.getElementById(id);
  const names = ['Method','Icy Veins','Wowhead'];
  const result = await fetch('/nox-lunata/gear.json?v=4');
  if (!result.ok) throw Error('Gear unavailable');
  const catalog = await result.json();
  const allFor = slot => [...new Set([...slot.picks,...slot.other])];
  const label = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const icon = name => '<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
  const outside = (url,txt) => '<a target="_blank" rel="noopener" href="'+url+'">'+label(txt)+'</a>';
  const dlg = $('details');
  let items, slots, guides, storeKey, consensus, custom, mode, owned, classic, feral, bear, view;
  const bearPresets = ['Method','Icy Veins','Icy Veins budget'];
  const session = new Map();
  let farm = false;
  let current = null;
  let opener;
  const targets = () => mode==='main' ? consensus : mode==='custom' ? custom :
    mode==='drops' ? slots.map((s,i)=>s.dungeon || consensus[i]) : slots.map(s=>s.picks[Number(mode)]);
  const price = id => feral || bear ? undefined : catalog.market.prices[id];
  const coins = value => Math.floor(value/10000)+'g '+Math.floor(value/100)%100+'s '+value%100+'c';
  const optionsFor = slot => allFor(slot).filter(id=>{
    if(feral || bear || !['main','drops'].includes(mode)) return true;
    return items[id].bind!=='BoE' || (mode==='main' && price(id)<1000000);
  });
  function budget(picks){
    const bar=$('budget');
    bar.hidden=feral;
    if(feral) return;
    if(bear){
      const summary = mode==='main'
        ? view==='bear' ? 'Bear BiS · Armor and mitigation' : 'Bear Alt · Dungeon and quest options'
        : mode==='custom' ? 'Custom Bear set' : bearPresets[Number(mode)]+' · Bear tank';
      const count=picks.filter(id=>items[id].type==='Tier 0.5').length;
      const reals=picks.reduce((sum,id)=>sum+(items[id].reals || 0),0);
      bar.innerHTML='<strong>'+summary+'</strong><span>'+count+' Tier 0.5 '+(count===1?'piece':'pieces')+' · '+reals+' Reals · '+picks.length+' slots</span>';
      return;
    }
    const boes=picks.filter(id=>items[id].bind==='BoE');
    const left=boes.filter(id=>!owned.has(id));
    const total=ids=>ids.reduce((s,id)=>s+price(id),0);
    const summary=boes.length ? 'BoEs · '+coins(total(boes))+(left.length!==boes.length?' · '+coins(total(left))+' left':'') :
      'No BoEs in this set';
    bar.innerHTML='<strong>'+summary+'</strong><span>'+(boes.length ?
      outside('https://auctionhouse.tk.gg/data/',catalog.market.house)+' · '+label(catalog.market.date) :
      'Head, shoulders, back and waist come from dungeon bosses.')+'</span>';
  }
  function save() {
    const snapshot = {mode,custom,owned:[...owned],classic};
    if(bear){
      // One collection, independent custom picks for the two Bear tabs.
      const earlier=session.get(storeKey)?.views;
      snapshot.views={...earlier,[view]:{mode,custom}};
      delete snapshot.mode;
      delete snapshot.custom;
    }
    session.set(storeKey,snapshot);
    try { localStorage.setItem(storeKey,JSON.stringify(snapshot)); }
    catch { $('note').textContent = 'Browser storage unavailable. Changes will last for this visit.'; }
  }
  const bind = item => '<span class="bind '+item.bind+'">'+item.bind+'</span>';
  function thumb(item) {
    const x = item.icon%8 * 100/7, y = Math.floor(item.icon/8)*(bear?20:25);
    return '<span aria-hidden="true" class="thumb '+item.quality+(item.strip?' extraIcon':'')+'" style="--tx:'+x+'%;--ty:'+y+'%"></span>';
  }
  function tile(index,id) {
    const item=items[id], done=owned.has(id);
    const kind=item.type==='Tier 0.5'||item.type==='Quest'||item.type==='Summon'?' · '+item.type:'';
    const where=item.location+' · '+item.from+(price(id)?' · '+coins(price(id)):'');
    return '<div class="slot'+(done?' collected':'')+'">'+
      '<button class="inspect" data-slot="'+index+'" data-id="'+id+'" aria-haspopup="dialog">'+thumb(item)+
      '<span class="itemmeta"><span class="slotlabel">'+slots[index].slot+kind+bind(item)+'</span>'+
      '<span class="itemname">'+label(item.name)+'</span><span class="origin">'+label(where)+'</span></span></button>'+
      '<button class="tick" data-tick="'+id+'" aria-pressed="'+done+'" aria-label="Collected '+label(item.name)+'" title="Mark collected">'+
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/>'+(done?'<use href="#check"/>':'')+'</svg></button></div>';
  }
  function progress() {
    const picks=targets(), n=picks.filter(id=>owned.has(id)).length;
    budget(picks);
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
      const pool=$('scope').value==='all'?optionsFor(s):[picks[i]];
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
    const books=(bear?bearPresets:names).filter((n,i)=>slot.picks[i]===id);
    const alt=optionsFor(slot).filter(x=>x!==id);
    if(bear){
      const peer=id===slot.recommended ? slot.alternative : slot.recommended;
      const i=alt.indexOf(peer);
      if(i>0) alt.unshift(alt.splice(i,1)[0]);
    }
    let info=books.map(n=>outside(guides[names.indexOf(n)],n)).join(' · ');
    if(bear){
      info=books.map(n=>outside(guides[n==='Method'?0:1],n)).join(' · ');
      if(!info) info=outside('https://www.wowhead.com/forever/item='+id,'Forever item record');
    }else if(it.strip){
      info=it.reference!=null ? outside(guides[it.reference],names[it.reference]+' alternative') :
        outside('https://www.wowhead.com/forever/item='+id,'Forever item record');
    }else if(!books.length){
      const affordable=feral ? [15411,13944,17713,280059] : [18507];
      const both=feral ? [272427] : [13208,12554,19047,272413,226786,15805];
      const refs=[];
      if(!affordable.includes(id)) refs.push(outside(guides[0],'Method alternative'));
      if(affordable.includes(id)||both.includes(id)) refs.push(outside(guides[1],'Icy Veins affordable list'));
      info=refs.join(' · ');
    }
    const compare=alt.map(oid=>tile(index,oid)).join('');
    const credit=bear ? (id===slot.recommended?'Bear BiS':id===slot.alternative?'Bear Alt':'Other Bear option')
      : books.length?'Top choice in '+books.length+'/3 lists':'Other pick';
    showDialog(slot.slot+' · '+it.type,
      '<div class="dialogTitle">'+thumb(it)+'<div><h2 id="dialogHeading">'+label(it.name)+'</h2>'+
      '<div class="detailMeta">'+it.quality+bind(it)+(it.bind==='BoE'?'Binds when equipped':'Binds when picked up')+'</div></div></div>'+
      '<div class="statline">'+it.stats.map(s=>'<span>'+label(s)+'</span>').join('')+'</div>'+
      (price(id)?'<p class="sub">'+coins(price(id))+' · '+label(catalog.market.house)+' · '+label(catalog.market.date)+'</p>':'')+
      '<h3>'+label(it.location)+' · '+label(it.from)+'</h3><p>'+label(it.note)+'</p>'+
      (it.type==='Tier 0.5'?'<p class="sub">'+outside('https://www.method.gg/wow-forever/dungeon-tier-sets-and-full-tier-dungeon-set-quest-chain-guide-in-wow-forever','Wildheart upgrade chain ↗')+'</p>':'')+
      '<div class="byline">'+credit+' · '+info+'</div>'+
      '<p class="sub">Armory snapshot · '+label(slot.worn)+'</p>'+
      '<div class="actions">'+(chosen?'':'<button class="action" id="choose">Use in my set</button>')+
      '<button class="action" data-tick="'+id+'">'+(owned.has(id)?'Undo collected':'Mark collected')+'</button>'+
      '<a class="sourceLink" href="https://www.wowhead.com/forever/item='+id+(it.bonus?'?bonus='+it.bonus:'')+'" target="_blank" rel="noopener">Wowhead '+icon('open')+'</a>'+
      '<a class="sourceLink" href="https://forever.warcraftdb.com/data/item/'+id+'" target="_blank" rel="noopener">Item details '+icon('open')+'</a></div>'+
      (compare?'<h3>Compare this slot</h3>'+compare:(books.length===3?'<p>All three lists agree on this slot.</p>':'<p>Other picks are available in the original guide lists.</p>')));
  }
  function sources(){
    current=null;
    if(bear){
      const descriptions=[
        'The defensive pre-raid list prioritizes armor, Stamina and Defense. Its first trinket requires Blacksmithing 225.',
        'The complete and affordable Bear presets trade some mitigation for hit, expertise and threat.',
        'The tank guide explains defensive weapon swaps, trinkets and alternative drops. Raid gear is excluded here.'
      ];
      showDialog('Sources & method','<h2 id="dialogHeading">Bear tank gear</h2>'+
        '<p>Bear BiS follows Method’s defensive set with The Lion Horn of Stormwind in place of the blacksmith-only trinket. The Alliance ring is Ouroboros Ring.</p>'+
        '<p>Bear Alt gives every slot a different target without requiring finished Tier 0.5 gear. Beads of Ogre Might comes from the upgrade quest chain. Use Enraged Idol before a pull and Idol of Brutality for longer fights.</p>'+
        '<p>Each tab saves its own picks. Both count items from the same Bear collection. The totals show the Reals required for the full selected set.</p>'+
        names.map((n,i)=>'<div class="guideRow">'+outside(guides[i],n+' ↗')+'<p>'+descriptions[i]+'</p></div>').join('')+
        '<p class="sub">Checked December 25, 2026. '+outside('https://forever.warcraftdb.com/','Warcraft DB')+' supplies item stats and binding details. Tier 0.5 locations show where to find the Wildheart piece. The portrait and equipped-item snapshot are from December 21.</p>');
      return;
    }
    const rationale = feral
      ? 'The shoulders and wrists split three ways. Truestrike Shoulders and Blackmist Armguards add 2.5% hit together and can be farmed on the same Upper Blackrock Spire run. All three lists use two-handed weapons, so there are 16 slots.'
      : 'For Restoration, the head, shoulders, back and waist use budget replacements. Recommended limits each BoE to under 100g at the listed snapshot. Dungeon swaps replaces those four slots with boss drops. The three source presets retain their original picks. The legs split three ways, so Feralheart Pants complete a four-piece set.';
    const descriptions = feral ? [
      'Feral DPS pre-raid list and alternatives, including the Cat pieces of Feralheart Raiment.',
      'Complete Feral Cat DPS list and affordable alternatives. Tank gear has its own Bear tabs.',
      'The author’s recommended Cat set before raiding. It favors accessible gear over lengthy Tier 0.5 upgrades.'
    ] : [
      'Restoration pre-raid set and alternatives. The comparison uses one-hand plus off-hand.',
      'Complete pre-raid set, with additional options from the affordable list.',
      'Restoration pre-raid set, including Embrace of the Wind Serpent and the Darkmoon trinket.'
    ];
    showDialog('Sources & method','<h2 id="dialogHeading">Building the set</h2>'+
      '<p class="sub">The recommended set takes the most common first choice for each slot across three Phase 1 pre-raid lists. Rings and trinkets are paired by item. '+rationale+'</p>'+
      (feral?'':'<p class="sub">Prices are lowest buyouts for one finished item at '+label(catalog.market.date)+' from '+outside('https://auctionhouse.tk.gg/data/','US Alliance PvE house 111')+'. Check current listings before buying. Totals exclude materials, quests and currencies.</p>')+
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
    const hash=location.hash.slice(1);
    const next=['feral','bear','bear-alt'].includes(hash)?hash:'restoration';
    if(view===next) return;
    if(dlg.open) dlg.close();
    current=null;
    view=next;
    feral=view==='feral';
    bear=view==='bear'||view==='bear-alt';
    ({items,slots,guides}=bear ? catalog.bear : feral ? catalog.feral : catalog);
    storeKey='nox.'+(bear?'bear':view)+'.phase1';
    consensus=slots.map(({picks:[a,b,c],preferred,recommended,alternative})=>
      view==='bear-alt'?alternative:recommended || (b===c ? b : a===b || a===c ? a : preferred || a));
    let saved=session.get(storeKey);
    if(!saved) try { saved=JSON.parse(localStorage.getItem(storeKey)); } catch {}
    if(saved) session.set(storeKey,saved);
    const choices=bear?saved?.views?.[view]:saved;
    custom=slots.map((slot,i)=>allFor(slot).includes(choices?.custom?.[i])?choices.custom[i]:consensus[i]);
    mode=['main','0','1','2','custom'].includes(choices?.mode)||(view==='restoration'&&choices?.mode==='drops')?choices.mode:'main';
    $('preset').querySelector('[value=drops]').hidden=feral||bear;
    $('preset').querySelector('[value="2"]').textContent=bear?bearPresets[2]:names[2];
    owned=new Set(Array.isArray(saved?.owned)?saved.owned.filter(id=>Number.isInteger(id)&&items[id]):[]);
    document.body.classList.toggle('feral',feral);
    document.body.classList.toggle('bear',bear);
    const title=bear?'Feral Bear Tank':feral?'Feral Cat DPS':'Restoration Druid';
    document.title='Nox Lunata · '+title+' Pre-Raid '+(view==='bear-alt'?'Alternatives':'BiS')+' | WoW Forever';
    $('specialty').textContent=title;
    document.querySelectorAll('.specializations a').forEach(a=>{
      if(a.hash==='#'+view) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    $('guideLinks').innerHTML=names.map((name,i)=>outside(guides[i],name)).join(' · ');
    $('binding').value='any'; $('lookup').value=''; $('needed').checked=false; $('scope').value='picks';
    setPortrait(!!saved?.classic);
    render();
  }
  changeSpec();
  document.querySelector('.specializations').hidden=false;
  window.addEventListener('hashchange',changeSpec);
})().catch(()=>{document.getElementById('note').textContent='The item list could not load. Reload this page or use the guide links below.';});
