'use strict';
let openBin;

function setupCatalogue(records) {
  const narrow = matchMedia('(max-width: 930px)');
  // Small screens hide the length and quality columns, so full-width rows span fewer cells.
  const hidden = ['(max-width: 675px)','(max-width: 480px)'].map(q=>matchMedia(q));
  const span = () => 5-hidden.filter(q=>q.matches).length;
  const filters = ['quality', 'status'];
  const labels = {'119_50':'119_50', long_unmerged:'Long DNA co-assembly'};
  const fasta = b => 'data/assemblies/' + b.file;
  const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const lineage = b => b.taxonomy.split(';').map(s=>s.replace(/^[a-z]__/, '')).filter(Boolean);
  // Genus and species names are italic. Placeholder codes and higher ranks are not.
  const taxon = b => {
    const ranks=b.taxonomy.split(';').filter(s=>s.length>3), last=ranks.at(-1);
    if(!last)return '<span class="soft">Not classified</span>';
    const name=last.replace(/^[a-z]__/,''), [genus,...rest]=name.split(' ');
    if(!/^[gs]__/.test(last)||!/^[A-Z][a-z]+(_[A-Z]+)?$/.test(genus))return esc(name);
    const epithet=rest.join(' ');
    return /^[a-z]+$/.test(epithet)?`<i>${esc(genus+' '+epithet)}</i>`:`<i>${esc(genus)}</i> ${esc(epithet)}`.trim();
  };
  let group = '119_50';
  let selected = null;
  let subset = [];
  function pick(id) {
    group=id;
    subset=records.filter(b=>b.collection===id);
    selected=narrow.matches?null:subset.find(b=>b.figure).key;
    for(const button of $('assemblies').querySelectorAll('button')){
      button.setAttribute('aria-pressed',String(button.dataset.group===id));
    }
    const higher=subset.filter(b=>b.quality==='High').length;
    const pass=subset.filter(b=>b.quality!=='Below').length;
    $('runSummary').textContent=`${pass} of ${subset.length} bins meet the 50% completeness and <10% contamination thresholds. Of these, ${higher} meet the 90% and <5% thresholds.`;
    $('bundle').textContent=`Download ${subset.length} FASTAs (.tar) ↓`;
    render();
  }
  const tiers={High:'≥90% complete, <5% contamination',Medium:'≥50% complete, <10% contamination',Below:'Below both thresholds'};
  const rank=Object.keys(tiers);
  const damage=b=>(b.ct+b.ga)/2;
  const sorts={
    quality:(a,b)=>rank.indexOf(a.quality)-rank.indexOf(b.quality)||damage(b)-damage(a),
    damage:(a,b)=>damage(b)-damage(a),
    completeness:(a,b)=>b.completeness-a.completeness,
    contamination:(a,b)=>a.contamination-b.contamination,
    size:(a,b)=>b.size-a.size,
    n50:(a,b)=>b.n50-a.n50,
    bin:(a,b)=>a.bin.localeCompare(b.bin,'en',{numeric:true})
  };
  // Pooled mismatch frequencies at 15 positions from each end. All bins share the 0–50% axis.
  function smiley(b,large) {
    const w=large?300:104,h=large?112:30,left=large?30:1,top=large?8:2,base=h-(large?20:2),gap=large?16:8;
    const span=(w-left-1-gap)/2, n=b.d5.length;
    const y=v=>base-(base-top)*Math.min(v,.5)/.5;
    const line=(rates,x)=>rates.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join('');
    const five=line(b.d5,i=>left+span*i/(n-1)), three=line(b.d3,i=>w-1-span*i/(n-1));
    const right=w-1-span;
    const axes=large?[0,.25,.5].map(v=>`<path d="M${left} ${y(v)}h${span}M${right} ${y(v)}h${span}" stroke="#d4ddd5"/><text x="${left-5}" y="${y(v)+4}" text-anchor="end">${100*v}%</text>`).join('')
      +`<text x="${left}" y="${h-4}">1</text><text x="${left+span}" y="${h-4}" text-anchor="end">${n}</text><text x="${right}" y="${h-4}">${n}</text><text x="${w-1}" y="${h-4}" text-anchor="end">1</text>`
      :`<path d="M${left} ${base}h${span}M${right} ${base}h${span}" stroke="#c4cbc2"/>`;
    return `<svg class="smiley" viewBox="0 0 ${w} ${h}" role="img" aria-label="Damage at position 1: 5′ C→T ${pct(100*b.ct)}, 3′ G→A ${pct(100*b.ga)}">
      <title>5′ C→T ${pct(100*b.ct)}, 3′ G→A ${pct(100*b.ga)}</title>${axes}
      <path d="${five}" stroke="#af4227" stroke-width="1.7" fill="none"/><path d="${three}" stroke="#275f8b" stroke-width="1.7" fill="none"/></svg>`;
  }
  function details(b) {
    const stats={'Completeness':pct(b.completeness),'Contamination':pct(b.contamination),
      'Assembly size':fmt(b.size)+' bp','Contigs':fmt(b.contigs),'N50':fmt(b.n50)+' bp',
      'GC content':pct(b.gc*100),'Mean coverage':b.coverage.toFixed(2)+'×',
      'CheckM2 model':b.model.includes('General')?'General':'Specific','Damage class':b.damage[0].toUpperCase()+b.damage.slice(1)};
    if(b.gunc)stats.GUNC=(b.gunc.toLowerCase()==='true'?'Pass':'Flag')+', '+b.level;
    const rows=Object.entries(stats).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
    const path=lineage(b);
    const title=b.figure?'<i>Methanoflorens</i>':path.length?taxon(b):b.bin;
    return `<div class="row"><div class="kicker">${labels[b.collection]}, ${b.bin}</div><a href="${fasta(b)}" download>Raw FASTA ↓</a></div>
      <h2>${title}</h2><p class="small">${esc(path.join(' › '))}</p>
      ${b.excluded?`<p class="small">GTDB-Tk: ${esc(b.excluded)}</p>`:''}
      ${b.figure?'<p class="small"><a href="#genomes">Polished genome and damage profiles</a></p>':''}
      <dl>${rows}</dl>
      <h3>Terminal damage</h3>
      ${smiley(b,true)}
      <table class="ends"><thead><tr><th>End</th><th>Observed</th><th>Amplitude</th></tr></thead>
      <tbody><tr><td class="ct-end">5′ C→T</td><td>${pct(100*b.ct)}</td><td>${pct(100*b.a5)}</td></tr>
      <tr><td class="ga-end">3′ G→A</td><td>${pct(100*b.ga)}</td><td>${pct(100*b.a3)}</td></tr></tbody></table>
      <p class="small">AMBER ${b.revision}, unpolished bin</p>`;
  }
  function render() {
    const term=$('search').value.trim().toLowerCase();
    const order=$('order').value;
    const matches=subset.filter(b=>(b.key+' '+b.taxonomy+(b.figure?' Methanoflorens':'')).toLowerCase().includes(term)
      && filters.every(key=>!$(key).value||$(key).value===b[key==='status'?'damage':key]))
      .sort((a,b)=>sorts[order](a,b)||sorts.bin(a,b));
    if(!matches.some(b=>b.key===selected))selected=narrow.matches?null:matches[0]?.key;
    const count=filters.filter(key=>$(key).value).length;
    $('filters').textContent=count?'Filters ('+count+')':'Filters';
    $('matches').textContent=matches.length?`${matches.length} of ${subset.length} bins in ${group==='119_50'?'119_50':'the long DNA co-assembly'}`:'No matching bins. Clear the filters or try another bin.';
    $('catalogue').innerHTML=table(['Bin',records.some(b=>b.taxonomy)?'Taxon':'Contigs','Length','Quality','Damage'],matches.map(b=>[
      `<button type="button" aria-label="Inspect ${labels[group]} ${b.bin}">${b.bin}</button>`,
      b.figure?'<i>Methanoflorens</i>':taxon(b),
      (b.size/1e6).toFixed(2)+' Mb',`${pct(b.completeness)}<small>${pct(b.contamination)} cont.</small>`,smiley(b)]));
    const aside=$('record');
    aside.hidden=narrow.matches||!matches.length;
    aside.innerHTML='';
    $('catalogue').querySelectorAll('tbody tr').forEach((row,i)=>{
      const b=matches[i],active=selected===b.key;
      row.classList.toggle('selected',active);
      row.querySelector('button').setAttribute(narrow.matches?'aria-expanded':'aria-pressed',active);
      row.onclick=()=>{
        selected=active&&narrow.matches?null:b.key;
        render();
        address('community',selected?'bin/'+b.file.split('.')[0]:'community');
        const control=$('catalogue').querySelectorAll('button')[i];
        control.focus({preventScroll:true});
        if(narrow.matches&&selected)control.closest('tr').scrollIntoView({block:'start'});
      };
      if(active){
        if(narrow.matches)row.insertAdjacentHTML('afterend',`<tr class="expanded"><td colspan="${span()}"><div class="inline-record">${details(b)}</div></td></tr>`);
        else aside.innerHTML=details(b);
      }
    });
    if(order==='quality'){
      const rows=[...$('catalogue').querySelectorAll('tbody tr:not(.expanded)')];
      for(const tier of rank){
        const n=matches.filter(b=>b.quality===tier).length;
        if(n)rows[matches.findIndex(b=>b.quality===tier)].insertAdjacentHTML('beforebegin',`<tr class="tier"><th colspan="${span()}" scope="rowgroup">${esc(tiers[tier])}: ${n} ${n===1?'bin':'bins'}</th></tr>`);
      }
    }
  }
  openBin=name=>{
    const b=records.find(b=>b.file.split('.')[0]===name);
    if(!b){$('error').textContent=`There is no bin called ${name}. Search the list instead.`;return;}
    $('clear').onclick();pick(b.collection);selected=b.key;render();
    (narrow.matches?$('catalogue').querySelector('.expanded'):$('catalogue').querySelector('.selected')).scrollIntoView({block:'center'});
  };
  $('filters').onclick=()=>{
    $('filterset').hidden=!$('filterset').hidden;
    $('filters').setAttribute('aria-expanded',!$('filterset').hidden);
  };
  $('clear').onclick=()=>{
    for(const key of [...filters,'search'])$(key).value='';
    render();
  };
  for(const key of [...filters,'search','order'])$(key).oninput=render;
  narrow.addEventListener('change',()=>{selected=null;render();});
  for(const q of hidden)q.addEventListener('change',render);
  for(const button of $('assemblies').querySelectorAll('button')){
    button.onclick=()=>pick(button.dataset.group);
  }
  $('bundle').onclick=async()=>{
    const button=$('bundle'), files=subset, name=group;
    button.disabled=true;
    try {
      const blocks=[];
      for(let i=0;i<files.length;i+=6){
        const batch=await Promise.all(files.slice(i,i+6).map(async b=>{
          const response=await fetch(fasta(b));
          if(!response.ok)throw Error(b.file);
          const data=await response.blob();
          return [tarHeader(b.file,data.size),data,new Uint8Array((512-data.size%512)%512)];
        }));
        blocks.push(...batch.flat());
        button.textContent=`Preparing ${Math.min(i+6,files.length)} / ${files.length}`;
      }
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([...blocks,new Uint8Array(1024)],{type:'application/x-tar'}));
      link.download='KapK-'+name+'.tar';link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      button.textContent=`Download ${subset.length} FASTAs (.tar) ↓`;
    } catch {button.textContent='Download failed. Retry ↓';}
    finally {button.disabled=false;}
  };
  pick(group);
}

// The two archives reuse the individually verified gzip files without storing duplicate copies.
function tarHeader(name,size) {
  const h=new Uint8Array(512);
  const put=(offset,value)=>h.set(new TextEncoder().encode(value),offset);
  put(0,name);put(100,'0000644');put(108,'0000000');put(116,'0000000');
  put(124,size.toString(8).padStart(11,'0'));put(136,'00000000000');
  put(148,'        ');put(156,'0');put(257,'ustar');put(263,'00');
  put(148,h.reduce((a,b)=>a+b).toString(8).padStart(6,'0')+'\0 ');
  return h;
}
