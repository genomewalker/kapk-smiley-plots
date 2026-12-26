'use strict';
const INK='#131c1b', LINK='#567a77', RED='#b93040';

// Graph of the amino acid states at the variable positions of one protein, as in Fig. 7E.
// Each site has pos, aa and one residue per modern genome.
// With align, columns match the residue table below it and the region dots are left out.
function stateGraph(name,list,align){
  const modern=ids.slice(0,19), regions=['Tibetan Plateau','Chersky','Alaska'], step=27;
  const levels=list.map(r=>[r.aa,...[...new Set(modern.map(t=>r[t]))].filter(a=>a!==r.aa&&a!=='-').sort()]);
  const row=j=>j?81+25*j:70, low=row(Math.max(...levels.map(l=>l.length))-1)+(align?-25:35);
  const span=(list.length-1)*step, width=align?span+step:Math.max(48+span,64), X=i=>(width-span)/2+i*step;
  let links='', marks='';
  for(let i=0;i<list.length-1;i++){
    const n={};
    for(const t of modern){
      const a=list[i][t], b=list[i+1][t];
      if(a!=='-'&&b!=='-'){const k=levels[i].indexOf(a)+','+levels[i+1].indexOf(b);n[k]=(n[k]||0)+1;}
    }
    for(const [k,v] of Object.entries(n)){
      const [a,b]=k.split(',').map(Number), m=(X(i)+X(i+1))/2;
      links+=`<path d="M${X(i)} ${row(a)}C${m} ${row(a)} ${m} ${row(b)} ${X(i+1)} ${row(b)}" fill="none" stroke="${LINK}" stroke-width="${(.5+.52*v).toFixed(2)}"><title>${v} modern ${v===1?'genome':'genomes'} with ${levels[i][a]}${list[i].pos} and ${levels[i+1][b]}${list[i+1].pos}</title></path>`;
    }
  }
  list.forEach((r,i)=>{
    const n=levels[i].map(a=>modern.filter(t=>r[t]===a).length);
    const circles=levels[i].map((a,j)=>{
      const none=!j&&!n[0];
      return `<circle cx="${X(i)}" cy="${row(j)}" r="10.5" fill="${none?RED:j?'#fff0d6':'#eaf1f5'}" stroke="${none?RED:j?'#aa6412':'#486e89'}"/><text x="${X(i)}" y="${row(j)+4}" text-anchor="middle" style="fill:${none?'white':j?'#784108':'#285882'}">${a}</text>`;
    }).join('');
    const counts=align?'':regions.map((g,j)=>{
      const c=modern.filter(t=>tips[t].region===g&&r[t]!=='-'&&r[t]!==r.aa).length;
      return `<circle cx="${X(i)}" cy="${low+20*j}" r="${c?(1.5*Math.sqrt(c)+.6).toFixed(1):1.3}" fill="${c?tips[modern.find(t=>tips[t].region===g)].co:'#b5bdba'}"/>`;
    }).join('');
    const label=`${name} position ${r.pos}: ${levels[i].map((a,j)=>`${a} in ${n[j]}`).join(', ')} modern genomes`;
    marks+=`<g class="tap" role="button" tabindex="0" data-i="${i}" aria-label="${label}"><title>${label}</title><rect x="${X(i)-13}" y="54" width="26" height="${low+38}" fill="transparent"/>${circles}${counts}<text x="${X(i)+4}" y="${low+84}" transform="rotate(-90 ${X(i)+4} ${low+84})">${r.pos}</text></g>`;
  });
  return `<svg width="${width}" height="${low+48}" viewBox="0 44 ${width} ${low+48}" role="group" aria-label="${name}">${links}${marks}</svg>`;
}
const onPick=(root,pick)=>root.querySelectorAll('[data-i]').forEach(g=>{
  g.onclick=()=>pick(Number(g.dataset.i));
  g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(Number(g.dataset.i));}};
});

// One selected gene drives the gene order, the amino acids and the structure.
const NAMED=[...'ABCDEFGH'].map(c=>'Mtr'+c).concat(['TyrRS','aIF1A','MCM','Mch']);
const ROLES={
  Mtr:'Mtr transfers a methyl group to coenzyme M in methanogenesis and couples the reaction to sodium transport.',
  MCM:'MCM is the helicase that unwinds DNA during replication.',
  TyrRS:'TyrRS attaches tyrosine to its transfer RNA for translation.',
  aIF1A:'aIF1A takes part in translation initiation.',
  Mch:'Mch interconverts methenyl and formyl intermediates in the pathway from carbon dioxide to methane.'
};
const CLASSES={m:['#116c64','All modern genomes match'],s:['#c58a31','Some match, some differ'],n:[RED,'No modern match'],r:['#d5dbd6','Not compared: no call in one or more regions'],c:['#d5dbd6','Not compared: no modern call'],x:['#d5dbd6','Not compared: uncertain in bin_32']};
// Color of a gene: share of its compared positions that vary among the modern genomes.
const STEPS=[[0,'#116c64','None'],[.02,'#f8ecd0','Up to 2%'],[.05,'#ecca85','2–5%'],[.1,'#cf9138','5–10%'],[1,'#8a4a0e','Over 10%']];
const share=g=>g.comparable?g.sites.length/g.comparable:-1;
const tone=g=>g.comparable?STEPS.find(s=>share(g)<=s[0])[1]:'none';
const percent=g=>!g.comparable?'–':!g.sites.length?'0%':share(g)<.01?'<1%':Math.round(100*share(g))+'%';
const variation=g=>!g.comparable?'not compared':g.sites.length?`${g.sites.length} of ${fmt(g.comparable)} compared positions vary`:`no variation at ${fmt(g.comparable)} compared positions`;
const CALLS={m:['#5d9f94','same as bin_32'],d:['#cf9138','differs, but the position was not compared'],u:['#aeb9b3','bin_32 is uncertain here']};
const MODELS={Mtr8:[1690,1961],MCM:[1066,967],TyrRS:[1011,968]};
const shortNames={};
let proteome, byId, rowwise, pangenome, contig, gene, site;
const inModern=list=>list.filter(i=>i<19);
const tipNames=list=>list.map(i=>pangenome.genomes[i]).join(', ')||'none';
const title=g=>g.short||g.note||g.id;
const geneName=g=>shortNames[g[0]]||'gene '+g[0].split('_').pop();

function setupGenes(data,graph){
  pangenome=graph;rowwise=data.rows;
  residues.forEach(r=>shortNames[r.gene]=r.group);
  shortNames.k141_25987_9='MtrG';
  const place=Object.fromEntries(genome.genes.map(g=>[g[0],g[1]]));
  proteome=data.genes.map(([id,start,end,family,ko,note,,aa,comparable,runs,sites])=>{
    const g={id,start,end,family,ko,note,aa,comparable,runs,at:place[id],short:shortNames[id]||'',
      sites:sites.map(([pos,aa,calls,b93])=>({pos,aa,bin_93:b93,...Object.fromEntries(data.genomes.map((t,k)=>[t,calls[k]]))}))};
    g.none=g.sites.filter(s=>!ids.slice(0,19).some(t=>s[t]===s.aa)).length;
    g.search=[g.short,note,id,family,ko].join(' ').toLowerCase();
    return g;
  }).sort((a,b)=>a.at-b.at);
  byId=Object.fromEntries(proteome.map(g=>[g.id,g]));

  const sum=(f)=>proteome.reduce((s,g)=>s+f(g),0), total=sum(g=>g.comparable), variable=sum(g=>g.sites.length), none=sum(g=>g.none);
  $('counts').innerHTML=`Of the ${fmt(proteome.length)} proteins of bin_32, ${fmt(proteome.filter(g=>g.comparable).length)} could be compared with the modern genomes, at ${fmt(total)} amino acid positions.`;
  for(const [c,n] of [['m',total-variable],['s',variable-none],['n',none]]){
    $('stack').innerHTML+=`<i style="background:${CLASSES[c][0]};width:${100*n/total}%"></i>`;
    $('states').innerHTML+=`<span><i class="swatch" style="background:${CLASSES[c][0]}"></i>${CLASSES[c][1]}: ${fmt(n)} (${pct(100*n/total)})</span>`;
  }
  $('states').innerHTML+=`<span><i class="swatch" style="background:${CLASSES.r[0]}"></i>Not compared</span>`;

  $('shares').innerHTML='<span>Positions that vary:</span>'+STEPS.map(([,c,t])=>`<span><i class="swatch" style="background:${c}"></i>${t}</span>`).join('')+'<span><i class="swatch open"></i>Not compared</span>';
  for(const name of NAMED){
    const a=document.createElement('a');
    a.href='#gene/'+name;a.textContent=name;$('quick').append(a);
    const list=residues.filter(r=>r.group===name).sort((a,b)=>a.pos-b.pos);
    if(!list.length)continue;
    const box=document.createElement('figure');
    box.innerHTML=`<figcaption>${name}</figcaption>${stateGraph(name,list)}`;
    onPick(box,i=>{openGene(name,Number(list[i].pos));$('gene').scrollIntoView();});
    $('stategraph').append(box);
  }
  $('aaSearch').oninput=$('aaSort').onchange=listGenes;
  $('aaList').onclick=e=>{const b=e.target.closest('[data-gene]');if(b)openGene(b.dataset.gene,null,narrow.matches);};
  listGenes();
}
const narrow=matchMedia('(max-width:900px)');
function listGenes(){
  const words=$('aaSearch').value.toLowerCase().split(/\s+/).filter(Boolean);
  const by={variable:(a,b)=>b.sites.length-a.sites.length,share:(a,b)=>share(b)-share(a),least:(a,b)=>!a.comparable-!b.comparable||share(a)-share(b)||b.comparable-a.comparable,none:(a,b)=>b.none-a.none||b.sites.length-a.sites.length,order:()=>0}[$('aaSort').value];
  const list=proteome.filter(g=>words.every(w=>g.search.includes(w))).sort((a,b)=>by(a,b)||a.at-b.at);
  $('aaCount').textContent=list.length===1?'1 protein':fmt(list.length)+' proteins';
  $('aaList').innerHTML=list.map(g=>`<button data-gene="${g.id}" title="${variation(g)}"><i class="chip${g.comparable?'':' open'}" style="background:${tone(g)}"></i><span>${title(g).replace(/(phosphoribosyl)(?=[a-z])/i,'$1&shy;')}<small>${title(g)===g.id?'No annotation':g.id}</small></span>${g.sites.length?`<b>${g.sites.length}</b><b class="${g.none?'none':''}">${g.none}</b>`:`<small>${g.comparable?'no variation':'not compared'}</small>`}</button>`).join('')
    ||'<p class="small">No protein matches this search. Try a gene name, a contig such as k141_25987, or a KEGG number.</p>';
  $('aaList').scrollTop=0;
  markGene();
}
function markGene(){
  $('aaList').querySelectorAll('[aria-current]').forEach(b=>b.removeAttribute('aria-current'));
  if(gene)$('aaList').querySelector(`[data-gene="${gene.id}"]`)?.setAttribute('aria-current','true');
  $('quick').querySelectorAll('a').forEach(a=>a.textContent===gene?.short?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'));
}
function openGene(name,position,scroll){
  const found=byId[name]||proteome.find(g=>g.short.toLowerCase()===name.toLowerCase());
  if(!found){$('error').textContent=`There is no gene called ${name} in bin_32. Search the list instead.`;if(!gene)openGene('TyrRS');return;}
  gene=found;
  const n=proteome.indexOf(gene), c=pangenome.contigs.findIndex(c=>c.genes.some(g=>g[0]===gene.id)), k=pangenome.contigs[c].genes.findIndex(g=>g[0]===gene.id);
  const who=pangenome.contigs[c].genes[k][6], modern=inModern(who);
  markGene();
  const facts=[gene.id,`${fmt(gene.start)}–${fmt(gene.end)} bp`,'cluster '+gene.family,gene.ko&&`<a href="https://www.genome.jp/entry/${gene.ko}">${gene.ko}</a>`].filter(Boolean);
  $('gene').innerHTML=`<div class="row"><h2>${title(gene)}</h2><div class="step"><button id="genePrev" ${n?'':'disabled'}>Previous gene</button><button id="geneNext" ${n<proteome.length-1?'':'disabled'}>Next gene</button><button id="geneRing">Show along the genome</button></div></div>
    <p class="facts">${facts.map(f=>`<span>${f}</span>`).join('')}</p>
    ${gene.short?`<p>${ROLES[gene.short.startsWith('Mtr')?'Mtr':gene.short]}</p>`:''}
    <p>${modern.length===19?'All 19 modern genomes have this gene':modern.length?`${modern.length} of 19 modern genomes have this gene: ${tipNames(modern)}`:'None of the 19 modern genomes has this gene'}. bin_93 ${who.includes(19)?'has it too':'does not have it'}.</p>`;
  $('genePrev').onclick=()=>openGene(proteome[n-1].id);
  $('geneNext').onclick=()=>openGene(proteome[n+1].id);
  $('geneRing').onclick=async()=>{
    await once('variation',load.variation);
    $('win').value=1+genome.windows.findIndex(w=>w[3]<=gene.at&&gene.at<w[3]+w[2]);
    showWindow();location.hash='variation';
  };
  showContig(c,k);
  showResidues(position);
  if(scroll)$('gene').scrollIntoView();
}

function showResidues(position){
  const g=gene, modern=ids.slice(0,19);
  $('compared').textContent=!g.comparable?`None of the ${fmt(g.aa)} positions could be compared, because none had a clear residue in bin_32 and in all three modern regions.`
    :!g.sites.length?`${fmt(g.comparable)} of ${fmt(g.aa)} positions could be compared.`
    :`${fmt(g.comparable)} of ${fmt(g.aa)} positions could be compared. `+(`${g.sites.length} ${g.sites.length===1?'varies':'vary'}${g.none?`, and ${g.none} of them ${g.none===1?'has':'have'} no modern match`:''}.`);
  let at=0;
  const parts=[...g.runs.matchAll(/([a-z])(\d+)/g)].map(([,c,n])=>{const x=at;at+=Number(n);return `<rect x="${x}" width="${n}" height="20" fill="${CLASSES[c][0]}"><title>${x+1===at?at:x+1+'–'+at}: ${CLASSES[c][1]}</title></rect>`;}).join('');
  $('strip').innerHTML=`<svg viewBox="0 0 ${g.aa} 20" preserveAspectRatio="none" role="img" aria-label="Comparison along the protein">${parts}</svg><i hidden></i><div class="row small"><span>1</span><span>${fmt(g.aa)} amino acids</span></div>`;
  $('strip').firstChild.onclick=e=>{
    if(!g.sites.length)return;
    const box=e.currentTarget.getBoundingClientRect(), pos=1+(e.clientX-box.left)/box.width*g.aa;
    pickSite(g.sites.reduce((best,s,i)=>Math.abs(s.pos-pos)<Math.abs(g.sites[best].pos-pos)?i:best,0),true);
  };
  const rows=['bin_32','bin_93',...modern];
  $('residues').innerHTML=g.sites.length?`<p id="site" aria-live="polite"></p><div class="scroll aligned">${stateGraph(title(g),g.sites,true)}
    <table class="calls" aria-label="Residue in each genome"><tbody>${rows.map(t=>`<tr><th scope="row" style="color:${tips[t].co}" title="${tips[t].region}">${t}</th>${g.sites.map((s,i)=>{const a=t==='bin_32'?s.aa:s[t];return `<td data-col="${i}" class="${a==='-'?'missing':a===s.aa?'':'alt'}">${a==='-'?'':a}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="legend"><span><b class="cell"></b>Same as bin_32</span><span><b class="cell alt"></b>Differs from bin_32</span><span><b class="cell missing"></b>No call</span><span>Thicker lines join residues found together in more modern genomes</span></div>`:coverage(g);
  showStructure();
  site=undefined;
  if(!g.sites.length){history.replaceState(null,'','#gene/'+(g.short||g.id));return;}
  onPick($('residues'),i=>pickSite(i));
  $('residues').querySelector('.calls').onclick=e=>{const i=e.target.dataset.col;if(i!==undefined)pickSite(Number(i));};
  $('residues').querySelector('.aligned').addEventListener('keydown',e=>{
    const d={ArrowLeft:-1,ArrowRight:1}[e.key], next=g.sites.indexOf(site)+d;
    if(!d||!g.sites[next])return;
    e.preventDefault();pickSite(next,true);$('residues').querySelector(`[data-i="${next}"]`).focus({preventScroll:true});
  });
  const asked=g.sites.findIndex(s=>s.pos===position), none=g.sites.findIndex(s=>!modern.some(t=>s[t]===s.aa));
  pickSite(Math.max(asked<0?none:asked,0),true);
}
// A protein without variable positions shows what each genome covers instead of a table of residues.
function coverage(g){
  const [lines,differs]=rowwise[g.id], names=[...ids.slice(0,19),'bin_93'];
  const rows=names.map((t,i)=>{
    let at=0,calls=0,svg='';
    for(const [,c,k] of lines[pangenome.genomes.indexOf(t)].matchAll(/([a-z-])(\d+)/g)){
      const n=Number(k), from=at+1;at+=n;
      if(c==='-')continue;
      calls+=n;svg+=`<rect x="${from-1}" width="${n}" height="10" fill="${CALLS[c][0]}"><title>${t}, ${from===at?at:from+'–'+at}: ${CALLS[c][1]}</title></rect>`;
    }
    return {t,calls,different:/d/.test(lines[pangenome.genomes.indexOf(t)]),html:`<div><b style="color:${tips[t].co}" title="${tips[t].region}">${t}</b><svg viewBox="0 0 ${g.aa} 10" preserveAspectRatio="none" role="img" aria-label="${t} has a call at ${calls} of ${g.aa} positions">${svg}</svg><span>${Math.round(100*calls/g.aa)}%</span></div>`};
  });
  const modern=rows.slice(0,19), called=modern.filter(r=>r.calls);
  const absent=['Alaska','Chersky','Tibetan Plateau'].filter(p=>!called.some(r=>tips[r.t].region===p));
  const lead=g.comparable?`<p class="verdict"><strong>No variation</strong> The modern genomes match bin_32 at every compared position${differs.length?`. bin_93 differs at ${differs.length===1?'position':'positions'} ${differs.map(([p,a,b])=>`${p} (${a} in bin_32, ${b} in bin_93)`).join(', ')}.`:rows[19].calls?', and bin_93 matches wherever it has a call.':'. bin_93 has no call.'}</p>`
    :`<p class="verdict"><strong>Not compared</strong> ${!called.length?'No modern genome has a call in this protein.':absent.length?`There is no call from ${absent.length===1?absent[0]==='Tibetan Plateau'?'the Tibetan Plateau':absent[0]:absent.map(p=>p==='Tibetan Plateau'?'the Tibetan Plateau':p).join(' or ')}.`:'The calls from the three regions do not overlap at a clear position of bin_32.'}</p>`;
  if(!rows.some(r=>r.calls))return lead;
  const seen=c=>lines.some(l=>l.includes(c));
  return `${lead}<div class="coverage"><div class="small"><span></span><span>Calls along the protein</span><span>Covered</span></div>${rows.map(r=>r.html).join('')}</div>
    <div class="legend">${['m','d','u'].filter(seen).map(c=>`<span><i class="swatch" style="background:${CALLS[c][0]}"></i>${CALLS[c][1][0].toUpperCase()+CALLS[c][1].slice(1)}</span>`).join('')}<span><i class="swatch" style="background:#e3e8e3"></i>No call</span></div>`;
}
function pickSite(i,reveal){
  site=gene.sites[i];
  const modern=ids.slice(0,19), n={};
  modern.forEach(t=>n[site[t]]=(n[site[t]]||0)+1);
  const missing=n['-']||0;delete n['-'];
  const same=n[site.aa]||0;delete n[site.aa];
  const other=Object.entries(n).sort((a,b)=>b[1]-a[1]).map(([a,k])=>`${a} (${k})`).join(' and ');
  const extra=residues.find(r=>r.gene===gene.id&&Number(r.pos)===site.pos);
  $('site').innerHTML=`<strong>Position ${site.pos}</strong> bin_32 has ${site.aa}. ${same?`${same} of ${19-missing} modern genomes with a call ${same===1?'has':'have'} it too${other?`. The others have ${other}`:''}`:`None of the ${19-missing} modern genomes with a call has it. They have ${other}`}.${extra?` <span class="small">Codon ${extra.codon}, ${extra.contig} ${fmt(extra.left_bp)}–${fmt(extra.right_bp)} bp${extra.model?`, pLDDT ${extra.plddt}`:''}.</span>`:''}${gene.short==='TyrRS'&&!same?' A second contig outside bin_32 in the same assembly carries the residue found in all 17 modern calls at this position.':''}`;
  history.replaceState(null,'',`#gene/${gene.short||gene.id}/${site.pos}`);
  $('residues').querySelectorAll('.active').forEach(el=>el.classList.remove('active'));
  $('residues').querySelectorAll(`[data-col="${i}"],[data-i="${i}"]`).forEach(el=>el.classList.add('active'));
  const mark=$('strip').querySelector('i');mark.hidden=false;mark.style.left=100*(site.pos-.5)/gene.aa+'%';
  if(reveal){const box=$('residues').querySelector('.aligned'), x=84+27*i;if(x<box.scrollLeft+90||x>box.scrollLeft+box.clientWidth-30)box.scrollLeft=x-box.clientWidth/2;}
  $('model').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.site===gene.short+site.pos));
}
function showStructure(){
  const model=gene.short.startsWith('Mtr')?'Mtr8':gene.short;
  $('structure').hidden=!MODELS[model];
  $('model').replaceChildren();
  if(!MODELS[model])return;
  const [w,h]=MODELS[model], image=document.createElement('img');
  $('model').style.width=`min(100%,${w/h*520}px)`;
  image.alt='Predicted structure of '+(model==='Mtr8'?'the Mtr complex':model);
  image.width=w;image.height=h;image.src='v3/'+model+'.png';
  $('model').append(image);
  for(const r of residues.filter(r=>r.model===model)){
    const mark=document.createElement('button');
    mark.style.left=100*r.x+'%';mark.style.top=100*r.y+'%';
    mark.dataset.site=r.group+r.pos;
    mark.title=`${r.group} ${r.aa}${r.pos}`;mark.setAttribute('aria-label',mark.title);
    mark.onclick=()=>r.gene===gene.id?pickSite(gene.sites.findIndex(s=>s.pos===Number(r.pos)),true):openGene(r.group,Number(r.pos));
    $('model').append(mark);
  }
  $('modeltext').innerHTML=`<p>${model==='Mtr8'?'Predicted structure of the Mtr complex, with its eight subunits':'Predicted structure of '+model}, from the bin_32 sequence. Dots are the variable positions; click one to select it.</p><p>Grey regions were not compared. Dots also mark buried residues. A difference alone does not show a change in function.${model==='Mtr8'?' The first 24 residues of MtrF are left out because the model is uncertain there.':''}</p><a download href="v3/${model}.pdb">Download the structure (PDB) ↓</a>`;
}

// Gene order along a bin_32 contig, with support from the other genomes.
function showContig(n,k){
  const same=contig===n;contig=n;
  const c=pangenome.contigs[n], step=78, w=54, x=i=>44+i*step;
  const routes=c.routes.map(r=>({a:r[0],b:r[1],k:r[2],who:r[3]})).sort((p,q)=>(p.b-p.a)-(q.b-q.a));
  const levels=[];
  routes.forEach(r=>{let l=0;while((levels[l]||[]).some(q=>r.a<q.b&&q.a<r.b))l++;(levels[l] ||= []).push(r);r.level=l;});
  const top=30+levels.length*30, y=top+20, width=x(c.genes.length-1)+44+w/2;
  let out='';
  routes.forEach(r=>{
    const x1=x(r.a)+8,x2=x(r.b)-8,h=top-12-r.level*30,m=inModern(r.who).length,text=m||'bin_93',extra=r.b-r.a-1;
    const what=[extra?`skips ${extra} ${extra===1?'gene':'genes'} of bin_32`:'',r.k?`has ${r.k} other ${r.k===1?'gene':'genes'} between`:''].filter(Boolean).join(' and ');
    out+=`<g class="route"><title>This route ${what}: ${tipNames(r.who)}</title><path d="M${x1} ${y-14}C${x1} ${h} ${x1} ${h} ${x1+14} ${h}H${x2-14}C${x2} ${h} ${x2} ${h} ${x2} ${y-14}" fill="none" stroke="${m?LINK:'#b54523'}" stroke-width="${m?1+.3*m:1.2}" ${r.k?'stroke-dasharray="5 4"':''}/><text x="${(x1+x2)/2}" y="${h-6}" text-anchor="middle">${text}${r.k?`, +${r.k} ${r.k===1?'gene':'genes'}`:''}</text></g>`;
  });
  c.links.forEach((l,i)=>{
    const m=inModern(l).length;
    out+=`<g><title>Neighbours in ${m} modern genomes: ${tipNames(l)}</title><path d="M${x(i)} ${y}H${x(i+1)}" stroke="${m?LINK:'#285882'}" stroke-width="${m?1.5+.75*m:1}"/><text x="${(x(i)+x(i+1))/2}" y="${y-13}" text-anchor="middle" class="name">${m}</text></g>`;
  });
  c.genes.forEach((g,i)=>{
    const m=inModern(g[6]).length, d=g[3]>0?1:-1, a=x(i)-d*w/2, b=x(i)+d*w/2;
    const p=byId[g[0]], label=`${geneName(g)}${p.note?` (${p.note})`:''}: ${variation(p)}, in ${m} of 19 modern genomes`, dark=['#116c64','#8a4a0e'].includes(tone(p));
    out+=`<g class="gene" role="button" tabindex="0" data-i="${i}" aria-label="${label}"><title>${label}</title><path d="M${a} ${y-13}H${b-d*13}L${b} ${y}L${b-d*13} ${y+13}H${a}Z" fill="${p.comparable?tone(p):'#fbfcfa'}" stroke="${p.comparable?INK:'#8b968f'}" ${p.comparable?'':'stroke-dasharray="3 3"'} stroke-width=".8"/><text x="${x(i)-d*4}" y="${y+4}" text-anchor="middle" style="fill:${dark?'white':INK}">${percent(p)}</text><text x="${x(i)}" y="${y+33}" text-anchor="middle" class="name">${geneName(g)}</text><text x="${x(i)}" y="${y+49}" text-anchor="middle" class="count">${m}/19</text>${g[6].includes(19)?`<circle cx="${x(i)}" cy="${y+61}" r="3.5" fill="#b54523"><title>Also in bin_93</title></circle>`:''}</g>`;
  });
  $('geneOrder').innerHTML=`<svg width="${width}" height="${y+72}" viewBox="0 0 ${width} ${y+72}" role="group" aria-label="Gene order on ${c.id}">${out}</svg>`;
  onPick($('geneOrder'),i=>openGene(c.genes[i][0]));
  $('geneOrder').querySelector(`[data-i="${k}"]`).classList.add('active');
  const box=$('geneOrder');
  if(!same||x(k)<box.scrollLeft+40||x(k)>box.scrollLeft+box.clientWidth-40)box.scrollLeft=x(k)-box.clientWidth/2;
}
