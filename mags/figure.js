'use strict';
const $ = id => document.getElementById(id);
const fmt = n => Number(n).toLocaleString('en-US');
const pct = n => Number(n).toFixed(2)+'%';
const get = async name => {
  const r = await fetch('v3/'+name+'.json');
  if (!r.ok) throw new Error(name+' returned '+r.status);
  return r.json();
};
const table = (heads, rows) => '<table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const options = (el,values) => el.replaceChildren(...values.map(v=>new Option(v,v)));
const mix = (a,b,f) => 'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*Math.max(0,Math.min(1,f)))).join(',')+')';
const xy = (x,y) => `${x},${y}`;
const svg = content => `<svg viewBox="0 0 400 400">${content}</svg>`;
let panel, ids, tips, pairs, first='bin_32', second='A01', mean, genome, residues, baseRing;
const match = (a,b) => pairs[a][b];
const readPair = (a,b) => a===b ? a : `${a} and ${b}: ${pct(match(a,b)[0])}`;

function comparison(){
  tips=Object.fromEntries(panel.tips.map(t=>[t.tip,t]));
  ids=Object.keys(tips);
  pairs=Object.fromEntries(ids.map(a=>[a,{}]));
  for (const [a,b,id,x,y] of panel.pairs){
    pairs[a][b]=[id,x,y]; pairs[b][a]=[id,y,x];
  }
  mean=ids.slice(0,19).reduce((s,id)=>s+match('bin_32',id)[0],0)/19;
  $('mean').textContent=pct(mean);
  for (const id of ['first','second']) options($(id),ids);
  $('first').onchange=e=>choose(e.target.value,e.target.value===second?first:second);
  $('second').onchange=e=>choose(e.target.value===first?second:first,e.target.value);
  $('swap').onclick=()=>choose(second,first);
  drawTree(); drawMatrix(); drawMap();
  choose(first,second);
}

function drawTree(){
  const nodes=panel.nodes, x=n=>8+(4-Number(n.median))*65;
  const y=i=>18+17*i;
  let html='';
  for(let i=0;i<5;i++){
    const u=268-65*i;
    html+=`<path d="M${u} 7V373" stroke="#d7dfd8" stroke-dasharray="2 3"/><text x="${u}" y="391" text-anchor="middle">${i}</text>`;
  }
  function visit(index){
    const n=nodes[index-1], u=x(n);
    if (+n.left){
      const a=visit(+n.left), b=visit(+n.right);
      html+=`<path d="M${a.x} ${a.y} H${u} V${b.y} H${b.x}" stroke="#455b57" stroke-width="1.45" fill="none"><title>Node ${index}, ${Number(n.median).toFixed(2)} Ma</title></path>`;
      return {x:u,y:(a.y+b.y)/2};
    }
    const t=panel.tips.find(t=>t.tree===n.label), i=ids.indexOf(t.tip), v=y(i);
    const interval=t.tip==='bin_93'?`<path d="M${268-65*n.hi} ${v}H${268-65*n.lo}" stroke="${t.co}" stroke-width="6" opacity=".38"/>`:'';
    html+=`<g class="tap" data-tip="${t.tip}" role="button" aria-label="Select ${t.tip}" tabindex="0">
      <title>${t.tip}, ${t.region}</title><path d="M5 ${v} H397" stroke="transparent" stroke-width="16"/>${interval}
      <path d="M${u} ${v} H289" stroke="${t.co}" stroke-dasharray="2 3"/>
      <circle cx="${u}" cy="${v}" r="4.1" fill="${t.co}"/>
      <rect x="286" y="${v-8}" width="111" height="16" rx="2" fill="transparent"/>
      <text x="292" y="${v+4}" style="fill:${t.co};font-weight:500">${t.tip}</text>
      <text x="394" y="${v+4}" text-anchor="end">${(+t.bp/1e6).toFixed(2)}</text></g>`;
    return {x:u,y:v};
  }
  visit(41);
  $('tree').innerHTML=svg(html+'<text x="394" y="391" text-anchor="end">Mb</text>');
  $('tree').querySelectorAll('[data-tip]').forEach(g=>{
    g.onclick=()=>pick(g.dataset.tip);
    g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();g.onclick();}};
  });
}

function drawMatrix(){
  const min=Math.floor(Math.min(...panel.pairs.map(r=>r[2]))*10)/10;
  $('min').textContent=min+'%';
  let html='';
  ids.forEach((a,i)=>{
    const y=18+i*17;
    html+=`<text x="42" y="${y+4}" text-anchor="end" style="fill:${tips[a].co};font-size:11px">${a}</text>`;
    ids.forEach((b,j)=>{
      const x=47+16.7*j, f=i===j?0:(match(a,b)[0]-min)/(100-min);
      const color=i===j?'#e1e6de':f<.5?mix([243,229,191],[134,194,185],2*f):mix([134,194,185],[0,75,83],2*f-1);
      html+=`<rect data-a="${a}" data-b="${b}" x="${x}" y="${y-8.2}" width="16.2" height="16.4" fill="${color}"><title>${readPair(a,b)}</title></rect>`;
    });
  });
  $('matrix').innerHTML=svg(html+'<g id="cursor" pointer-events="none"></g>');
  const matrix=$('matrix');matrix.style.cursor='pointer';
  matrix.onclick=e=>{
    const {a,b}=e.target.dataset;
    if(a && a!==b)choose(a,b);
  };
  matrix.onpointermove=e=>{
    const {a,b}=e.target.dataset;
    if(a && a!==b) cursor(a,b);
  };
  matrix.onpointerleave=()=>cursor(first,second);
}

function cursor(a,b){
  const y=18+ids.indexOf(a)*17,x=47+ids.indexOf(b)*16.7;
  $('cursor').innerHTML=`<path d="M45 ${y-8.5}H399V${y+8.5}H45Z M${x-.5} 8V368H${x+16.7}V8Z" fill="none" stroke="#132827" stroke-width=".95"/>
    <rect x="${x+.8}" y="${y-7.4}" width="14.6" height="14.8" stroke="white" stroke-width="2" fill="none"/>
    <text x="220" y="390" text-anchor="middle" style="font-size:14px">${readPair(a,b)}</text>`;
}

function pick(id){
  if (id!==first)choose(first,id);
  else if (id!=='bin_32')choose('bin_32',id);
}
function choose(a,b){
  first=a; second=b;
  $('first').value=a; $('second').value=b;
  const [id,x,y]=match(a,b);
  const describe=(name,span)=>{
    const t=tips[name];
    const fraction=span*t.acgt/t.bp;
    return `<p><b style="color:${t.co}">${t.region}</b>, ${fmt(t.bp)} bp in ${fmt(t.contigs)} contigs<br>${pct(t.tree_assembly_completeness)} complete, ${pct(t.tree_assembly_contamination)} contamination</p>
      <div class="measure"><i style="width:${fraction}%;background:${t.co}"></i></div><small>${pct(fraction)} of its length aligned</small>`;
  };
  $('pairFirst').lastElementChild.innerHTML=describe(a,x);
  $('pairSecond').lastElementChild.innerHTML=describe(b,y);
  $('identity').firstElementChild.textContent=pct(id);
  $('tree').querySelectorAll('[data-tip]').forEach(g=>{
    const active=[a,b].includes(g.dataset.tip);
    g.querySelector('rect').setAttribute('fill',active?'#dae7df':'transparent');
    g.setAttribute('aria-pressed',active);
  });
  cursor(a,b);mapMarks();
  address('comparison',`pair/${a}/${b}`);
  if(baseRing){$('track').value=b==='bin_32'?a:b; showWindow();}
}

function polar(lon,lat){
  const a=(+lon+74)*Math.PI/180, r=(90-lat)*198/66;
  return [200+r*Math.sin(a),200+r*Math.cos(a)];
}
function drawMap(){
  const c=$('map').querySelector('canvas').getContext('2d');
  c.scale(2.1,2.1);
  c.beginPath();c.arc(200,200,198,0,Math.PI*2);c.clip();
  c.strokeStyle='#d5ded8'; c.lineWidth=.85;
  for(let lat=30;lat<90;lat+=20){
    c.beginPath();c.arc(200,200,(90-lat)*3,0,Math.PI*2);c.stroke();
  }
  for(let lon=0;lon<360;lon+=30){
    c.beginPath();c.moveTo(200,200);c.lineTo(...polar(lon,24));c.stroke();
  }
  c.strokeStyle='#778d86'; c.lineWidth=.82;
  for(const path of panel.coast){
    c.beginPath();
    for (const point of path)c.lineTo(...polar(...point));
    c.stroke();
  }
  $('logan').onchange=mapMarks;
  $('resetmap').onclick=()=>{$('logan').checked=true;choose('bin_32','A01');};
}
function mapMarks(){
  const layer=$('map').querySelector('svg');
  const logan=$('logan').checked;
  const labels=[['Alaska',53,180],['Siberia',103,93],['Tibetan Plateau',96,42],['Kap København',240,233]];
  layer.innerHTML=labels.map(([s,x,y])=>`<text x="${x}" y="${y}">${s}</text>`).join('');
  const dots=panel.sites.map((s,i)=>{
    const [x,y]=polar(s.lon,s.lat), active=s.tips.filter(t=>[first,second].includes(t));
    const selected=active.length>0;
    const label=`${s.lat}° N, ${Math.abs(s.lon)}° ${s.lon<0?'W':'E'}`;
    const caption=[label,s.tips.join(', '),logan&&s.logan?s.n_runs+(s.n_runs==='1'?' Logan run':' Logan runs'):''].filter(Boolean).join('; ');
    const open=logan&&s.logan;
    if(!open&&!s.tips.length)return '';
    return `<g data-index="${i}" role="button" class="tap" tabindex="0" aria-label="${caption}">
      <title>${caption}</title>
      ${open?`<circle cx="${x}" cy="${y}" r="7" stroke="#525d56" stroke-width="1.5" fill="transparent"/>`:''}
      ${selected?`<circle cx="${x}" cy="${y}" r="10" stroke="#0f2729" stroke-width="1.5" fill="none"/>`:''}
      ${s.tips.length?`<circle cx="${x}" cy="${y}" r="5.6" stroke="white" stroke-width="1.3" fill="${tips[active[0]||s.tips[0]].co}"/>`:''}
      </g>`;
  });
  const selected=panel.sites.map((s,i)=>s.tips.some(x=>x===first||x===second)?i:-1);
  layer.innerHTML+=dots.filter((d,i)=>selected[i]<0).join('')+dots.filter((d,i)=>selected[i]>=0).join('');
  $('location').textContent=`${first}, ${tips[first].region}, and ${second}, ${tips[second].region}`;
  layer.querySelectorAll('g').forEach(g=>{
    const s=panel.sites[g.dataset.index];
    g.onclick=()=>{
      const next=s.tips.filter(x=>x!==first);
      if(next.length)pick(next[(next.indexOf(second)+1)%next.length]);
      $('location').textContent=g.getAttribute('aria-label');
    };
    g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();g.onclick();}};
  });
}

const turn=2*Math.PI-.06;
const angle=bp=>turn*bp/tips.bin_32.bp+.03-Math.PI/2;
function drawRing(){
  const canvas=$('ring');
  baseRing=document.createElement('canvas');
  baseRing.width=baseRing.height=canvas.width;
  const c=baseRing.getContext('2d');
  c.translate(800,800);
  function arc(radius,from,to,color,width){
    c.beginPath();c.strokeStyle=color;c.lineWidth=width;
    c.arc(0,0,radius,angle(from),angle(to));c.stroke();
  }
  for(const [,start,end,n] of genome.genes) arc(283,start-1,end,mix([248,242,219],[174,115,30],n/19),30);
  const max=Math.max(...genome.windows.map(w=>w[5]));
  for(const w of genome.windows){
    const [, ,len,bp,,count,absent,,aligned,values]=w;
    const u=bp-1, v=u+len;
    values.forEach((value,j)=>{
      const color=value===null?(aligned[j]?'#c9cecf':'white'):mix([244,200,136],[0,99,94],(value-95)/5);
      arc(317+17*j,u,v+.4,color,17);
    });
    const mid=angle((u+v)/2);
    function tick(r,t,color,width){
      c.save();c.rotate(mid);c.fillStyle=color;c.fillRect(r,-width/2,t,width);c.restore();
    }
    if(count)tick(658,103*count/max,'#335d89',1.8);
    if(absent)tick(770,17,'#b93040',3.3);
  }
  c.textAlign='center'; c.fillStyle='#153531'; c.font='600 95px sans-serif'; c.fillText(pct(mean),0,-5);
  c.fillStyle='#465550';c.font='37px sans-serif'; c.fillText('mean identity',0,58);
  options($('track'),genome.order);
  $('track').value=second;
  $('track').onchange=showWindow;
  $('win').onchange=showWindow;
  $('prev').onclick=()=>move(-1);
  $('next').onclick=()=>move(1);
  function move(d){$('win').value=Number($('win').value)+d;showWindow();}
  canvas.onclick=e=>{
    const bounds=canvas.getBoundingClientRect();
    const x=(e.clientX-bounds.left)/bounds.width*1600-800, y=(e.clientY-bounds.top)/bounds.height*1600-800;
    const r=Math.hypot(x,y);
    if(r<263||r>795)return;
    const a=(Math.atan2(y,x)+Math.PI/2+2*Math.PI)%(2*Math.PI)-.03;
    if(a<0||a>=turn)return;
    const bp=Math.floor(tips.bin_32.bp*a/turn)+1;
    const track=Math.round((r-317)/17);
    if(track>=0&&track<20)$('track').value=genome.order[track];
    $('win').value=1+genome.windows.findIndex(w=>w[3]<=bp&&bp<w[3]+w[2]);
    showWindow();
  };
  const n=ids.slice(0,19).reduce((s,t)=>s+Number(panel.coverage[t].bases),0)/19;
  const union=Number(panel.breadth[0].bin32_bases), size=tips.bin_32.bp;
  $('coverage').textContent=`On average, ${(n/1e6).toFixed(2)} Mb (${(100*n/size).toFixed(1)}%) of the full ${fmt(size)} bp of bin_32 aligned to each modern genome. Together, the 19 genomes covered ${(union/1e6).toFixed(2)} Mb (${(100*union/size).toFixed(1)}%).`;
  showWindow();
}

function showWindow(){
  const n=Math.max(1,Math.min(genome.windows.length,Math.round(Number($('win').value)||1)));
  $('win').value=n;
  address('variation','window/'+n);
  $('prev').disabled=n===1; $('next').disabled=n===genome.windows.length;
  const [ct,start,len,bp,aa,count,absent,callable,aligned,values]=genome.windows[n-1];
  const track=$('track').value,j=genome.order.indexOf(track);
  const context=genome.genes.filter(g=>g[1]<bp+len&&g[2]>=bp);
  const result=values[j]===null?(aligned[j]?'too little aligned to compare':'nothing aligned'):pct(values[j])+' identity';
  $('window').innerHTML=`<h3>${ct}, ${fmt(start+1)}–${fmt(start+len)} bp</h3>
    <p><b>${track}:</b> ${result} (${aligned[j]} of ${callable} unmasked bases aligned)</p>
    <p>${aa?`${count} of ${aa} compared amino acid positions vary${absent?`, ${absent} without a modern match`:''}`:'No amino acid positions could be compared'}</p>
    ${context.length?`<p>Genes: ${context.map(g=>`<a href="#gene/${g[0]}">${g[5]||g[0]}</a>`).join(', ')}</p>`:''}`;
  const c=$('ring').getContext('2d');
  c.drawImage(baseRing,0,0);c.save();c.translate(800,800);c.rotate(angle(bp-1+len/2));
  c.fillStyle='#141927';c.fillRect(259,-2,397,4);c.beginPath();c.arc(317+17*j,0,9,0,7);c.fill();
  c.lineWidth=3;c.strokeStyle='white';c.stroke();c.restore();
}

function tables(){
  $('controls').innerHTML=table(['Genome','Library','5′ C→T','3′ G→A','Both ends','Terminal events / eligible ends','Interior'],
    panel.damage.map(r=>[r.bin,r.library,pct(100*r.first5pk/r.first5pn),pct(100*r.first3pk/r.first3pn),pct(100*r.events/r.eligible),fmt(r.events)+' / '+fmt(r.eligible),pct(100*r.rank11_15_events/r.rank11_15_eligible)]));
  $('files').innerHTML=['Methanoflorens-figure.pdf','Legend.md','bin_32.fa.gz','bin_93.fa.gz','Proteins.tsv','Variable-positions.tsv','Tree-order.tsv','Tree-identity.tsv','Clock.tsv','Figure-sites.tsv','Highlighted-residues.tsv'].map(file=>`<a href="v3/${file}" download>${file} ↓</a>`).join('');
}
const views=['figure','community'];
const panels=['comparison','genes','variation','genomes','names'];
const inPanel={figure:'comparison',proteins:'genes',aminoacids:'genes',pangenome:'genes',data:'names',damage:'genomes',fits:'genomes','contig-damage':'genomes'};
const items={pair:'comparison',window:'variation',gene:'genes',bin:'community'};
// Keep the address in step with the selection, so that every state has a link.
const address=(panel,hash)=>{if(document.body.dataset.panel===panel&&document.body.dataset.ready)history.replaceState(null,'','#'+hash);};
const jobs={};
const once=(name,load)=>jobs[name] ||= load().catch(e=>{delete jobs[name];throw e;});
const loadGenome=()=>once('genome',async()=>{genome=await get('genome');});
const load={
  base:async()=>{panel=await get('panel');tips=Object.fromEntries(panel.tips.map(t=>[t.tip,t]));tables();},
  community:async()=>setupCatalogue(await get('community')),
  comparison:async()=>{panel.coast=await get('coast');comparison();},
  variation:async()=>{await loadGenome();drawRing();},
  genomes:async()=>{const [damage,auth]=await Promise.all(['damage','authentication'].map(get));setupDamage(damage);setupFits(auth);},
  genes:async()=>{
    await loadGenome();
    const [sites,aminoAcids,graph]=await Promise.all(['residues','amino-acids','pangenome'].map(get));
    residues=sites;setupGenes(aminoAcids,graph);
  },
  names:async()=>{}
};
const current=(selector,hash)=>document.querySelectorAll(selector).forEach(el=>{
  if(el.hash===hash)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
});
async function route(){
  const hash=location.hash.slice(1), [target,item,detail]=decodeURIComponent(hash||'community').split('/');
  if(target==='clock'){location.replace('../clock/');return;}
  const view=['community','archive','bin'].includes(target)?'community':'figure';
  const name=view==='community'?view:items[target]||(panels.includes(target)?target:inPanel[target])||'comparison';
  const switched=document.body.dataset.panel!==name;
  document.body.dataset.view=view;
  document.body.dataset.panel=name;
  delete document.body.dataset.ready;
  document.title=({community:'Genome catalogue',figure:'Methanoflorens'})[view]+' | Kap København';
  views.forEach(id=>$(id).hidden=id!==view);
  panels.forEach(id=>$(id).hidden=id!==name);
  current('.views a','#'+view);current('.tabs a','#'+name);
  $('error').textContent='';
  try{
    await once('base',load.base);
    if(view==='figure')await once('comparison',load.comparison);
    await once(name,load[name]);
    if(location.hash.slice(1)!==hash)return;
    if(name==='genes'&&(item||!gene))openGene(item||'TyrRS',Number(detail)||null,Boolean(item)&&narrow.matches);
    if(target==='pair'){
      if(tips[item]&&tips[detail]&&item!==detail)choose(item,detail);
      else $('error').textContent='This link does not name two different genomes. Choose them below.';
    }
    if(target==='window'){$('win').value=item;showWindow();}
    if(target==='bin')openBin(item);
    document.body.dataset.ready='true';
    if(['damage','contig-damage','fits','data'].includes(target)){
      if($(target)?.tagName==='DETAILS')$(target).open=true;
      ($(target)||$('files')).scrollIntoView();
    }else if(switched)window.scrollTo(0,view==='figure'?Math.min(scrollY,$('figure').querySelector('.tabs').offsetTop):0);
  }catch(e){
    $('error').textContent='Data could not be loaded. Please reload this page.';console.error(e);
  }
}
window.addEventListener('hashchange',route);
route();
