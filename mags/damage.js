'use strict';

function assemblySummary(name,contigs) {
  const t=tips[name], original=name==='bin_32';
  let cumulative=0,gc=0,n50,points='14,65',half;
  contigs.forEach(([,length,,bases],i)=>{
    cumulative+=length;
    gc+=bases;
    const x=14+494*(i+1)/contigs.length;
    points+=' '+xy(x,65-60*cumulative/t.bp);
    if (!n50 && cumulative>=t.bp/2) {n50=length;half=x;}
  });
  const stats={'Length':fmt(t.bp)+' bp','Completeness':pct(t.tree_assembly_completeness),
    'Contamination':pct(t.tree_assembly_contamination),'Contigs':fmt(t.contigs),
    'N50':fmt(n50)+' bp','GC content':pct(100*gc/t.acgt)};
  const title=original?'119_50':'Long DNA co-assembly';
  return `<article style="--tone:${t.co}"><div class="row"><h3>${title}, ${name}</h3>
    <a class="small" href="v3/${name}.fa.gz" download>FASTA ↓</a></div>
    <p class="small">${original?'Original extraction':'S13, S16 and S17, unmerged pairs only'}</p>
    <dl>${Object.entries(stats).map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <svg viewBox="0 0 520 91" role="img" aria-label="Cumulative length versus number of contigs ordered by decreasing length">
      <polygon points="${points} 508,65" fill="${t.co}" opacity=".085"/>
      <path d="M14 35 H508 M${half} 35 V65" stroke="#71817b" stroke-dasharray="3 4" fill="none"/>
      <polyline points="${points}" stroke="${t.co}" stroke-width="2" fill="none"/>
      <circle cx="${half}" cy="35" r="3.5" fill="${t.co}"/>
      <text x="${half+7}" y="50">50%</text><text x="14" y="82">Cumulative assembly length</text>
      <text x="508" y="82" text-anchor="end">${t.contigs} contigs</text></svg>
    <div class="small">Longest contig ${fmt(contigs[0][1])} bp, ${fmt(t.bp-t.acgt)} Ns (${pct(100*(t.bp-t.acgt)/t.bp)})</div></article>`;
}

const percentOf = (k,n)=>n?pct(100*k/n):'—';
function smiley(name,library,series,summary){
  const n=series['5p'].length;
  let plot='';
  for(let i=0;i<=4;i++){
    const y=174-i*38;
    plot+=`<path d="M43 ${y}H505" stroke="#ccd4cb"/><text x="36" y="${y+4}" text-anchor="end">${10*i}%</text>`;
  }
  for(const [end,color,letter] of [['5p','#af4227','5′ C→T'],['3p','#275f8b','3′ G→A']]){
    const left=end==='5p', x=i=>left?46+210*i/(n-1):502-210*i/(n-1);
    plot+=`<text x="${left?44:503}" y="13" text-anchor="${left?'start':'end'}" style="fill:${color};font-weight:600">${letter}</text>`;
    let path='',pen='M';
    series[end].forEach(([k,den],i)=>{
      if(den){
        const y=174-380*k/den;
        path+=pen+xy(x(i),y);pen='L';
        plot+=`<circle cx="${x(i)}" cy="${y}" r="2.6" fill="${color}"><title>${letter}, position ${i+1}: ${fmt(k)}/${fmt(den)}</title></circle>`;
      }else pen='M';
      if(i===0||(i+1)%5===0)plot+=`<text x="${x(i)}" y="192" text-anchor="middle">${i+1}</text>`;
    });
    plot+=`<path d="${path}" fill="none" stroke="${color}" stroke-width="1.7"/>`;
    plot+=`<path class="guide" stroke="${color}" stroke-width="1.2" stroke-dasharray="3 3" opacity=".8"/>`;
  }
  return `<article><h3>${name}, ${library==='pool'?'S13 + S16 + S17':library}</h3>
    <p class="small">Both ends ${percentOf(summary.events,summary.eligible)}, interior ${percentOf(summary.rank11_15_events,summary.rank11_15_eligible)}</p>
    <svg viewBox="0 0 520 202" aria-label="Mismatch frequencies by position from each end of ${name}">${plot}</svg>
    <div class="readout small"></div></article>`;
}

function setupDamage(data){
  const names=['bin_32','bin_93'];
  $('saveplots').onclick=exportProfiles;
  const methods={internal:'Interior consensus',heldout:'Held-out library',polished:'Polished genome',raw:'Unpolished genome'};
  const values=Object.entries(methods).map(([key,title])=>[title,...names.map(name=>{
    const row=data.control.find(r=>r.bin===name&&r.method===key&&r.library==='pool'&&r.scope==='all');
    return percentOf(row.events,row.eligible)+' ('+fmt(row.events)+' / '+fmt(row.eligible)+')';
  })]);
  $('methodtable').innerHTML=table(['Matched reference','bin_32, both ends','bin_93, both ends'],values);
  $('assembly').innerHTML=names.map(name=>assemblySummary(name,data.stats[name])).join('');
  const captions={
    amber_interior:'AMBER inferred reference bases from read interiors in each assembly’s own libraries. The libraries and assignment filters differ between genomes.',
    internal:'Both targets use the same long-extraction libraries. Reference bases come from the interiors of overlapping fragments.',
    heldout:'For each library, the other two libraries supply the interior consensus used to score its ends.',
    polished:'Both targets use the same long-extraction libraries, scored against the polished genomes. Masked sites cannot contribute.',
    raw:'Both targets use the same long-extraction libraries, scored against the unpolished assembly sequences.'
  };
  function render(){
    const method=$('approach').value, lib=$('library').value;
    $('method').textContent=captions[method];
    const current=names.map((name,i)=>{
      const library=!i&&method==='amber_interior'?'119_50':lib;
      const profile=data.profiles[[name,library,method].join('/')];
      const controls=data.control.filter(r=>r.bin===name&&r.library===library&&r.method===method);
      return {name,library,profile,controls};
    });
    $('smileys').innerHTML=current.map(d=>smiley(d.name,d.library,d.profile,d.controls.find(r=>r.scope==='all'))).join('');
    const rank=$('rank');
    rank.max=current[0].profile['5p'].length;
    function inspect(){
      $('rankvalue').value=rank.value;
      const i=+rank.value-1;
      $('smileys').querySelectorAll('article').forEach((el,j)=>{
        const delta=210*i/(rank.max-1);
        el.querySelectorAll('.guide').forEach((line,k)=>line.setAttribute('d',`M${k?502-delta:46} 22 V174`));
        el.querySelector('.readout').innerHTML=['5p','3p'].map((end,k)=>{
          const [events,n]=current[j].profile[end][i];
          return `${k?'3′ G→A':'5′ C→T'}, position ${i+1}: <b>${percentOf(events,n)}</b> (${fmt(events)}/${fmt(n)})`;
        }).join('<br>');
      });
    }
    $('smileys').querySelectorAll('svg').forEach(el=>{
      function point(e){
        const rect=el.getBoundingClientRect();
        const x=(e.clientX-rect.left)/rect.width*520;
        rank.value=1+Math.round((x<274?x-46:502-x)*(rank.max-1)/210);
        inspect();
      }
      el.onpointermove=point;el.onclick=point;
    });
    rank.oninput=inspect;inspect();
    const rows=current.flatMap(d=>d.controls).filter(r=>r.scope.startsWith('k'));
    $('focal').innerHTML=table(['Contig','Genome','Library','Genes','Terminal events / eligible','Terminal','Interior'],
      rows.map(r=>[r.scope,r.bin,r.library,r.genes,fmt(r.events)+' / '+fmt(r.eligible),percentOf(r.events,r.eligible),percentOf(r.rank11_15_events,r.rank11_15_eligible)]));
  }
  $('library').onchange=render;$('approach').onchange=render;render();
}

function exportProfiles(){
  const output=document.createElementNS('http://www.w3.org/2000/svg','svg');
  output.setAttribute('viewBox','0 0 1120 335');
  output.setAttribute('width','1120');
  output.setAttribute('height','335');
  const label=(x,y,text,size)=>{
    const node=document.createElementNS(output.namespaceURI,'text');
    node.setAttribute('x',x);
    node.setAttribute('y',y);
    node.setAttribute('font-size',size);
    node.textContent=text;
    output.append(node);
  };
  output.setAttribute('font-family','Arial, sans-serif');
  output.setAttribute('font-size','13');
  label(25,24,$('approach').selectedOptions[0].textContent,16);
  $('smileys').querySelectorAll('article').forEach((el,i)=>{
    const x=25+550*i;
    label(x,57,el.querySelector('h3').textContent,17);
    label(x,79,el.querySelector('p').textContent,14);
    const chart=el.querySelector('svg').cloneNode(true);
    chart.querySelectorAll('.guide').forEach(line=>line.remove());
    chart.setAttribute('x',x);
    chart.setAttribute('y',95);
    chart.setAttribute('width',520);
    chart.setAttribute('height',202);
    output.append(chart);
  });
  label(25,320,'Position counted from each fragment end. The interior estimate pools positions 11–15.',13);
  const objectURL=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(output)],{type:'image/svg+xml'}));
  const a=document.createElement('a');
  a.href=objectURL;
  a.download=['KapK','terminal-damage',$('approach').value,$('library').value].join('-')+'.svg';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(objectURL),1000);
}

function setupFits(auth){
  $('amplitudes').innerHTML=table(['Genome','Library','5′ amplitude','3′ amplitude','AMBER class'],
    auth.models.map(m=>[m.genome,m.library,pct(100*m.amplitude_5p),pct(100*m.amplitude_3p),m.classification]));
  const dmax=(id,ends)=>Number(auth.fits.find(f=>f.genome===id&&f.ends===ends).Dmax).toFixed(3);
  $('sensitivity').textContent=`In the metaDMG sensitivity analysis, all ${auth.eligible} contigs of bin_32 passed the damage criteria. The genome-wide Dmax was ${dmax('bin_32','both')}. Using only the 5′ end of each read gave ${dmax('bin_32','outer')} for bin_32 and ${dmax('bin_93','outer')} for bin_93. This avoids counting the inner ends of unmerged pairs as fragment ends.`;
}
