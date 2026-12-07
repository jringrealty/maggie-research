// Read only public research assets; no customer details or external calls.
const researchOrigin='https://agentic360homes.com';
const normalize=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const money=n=>n==null?'not available':'$'+Math.round(n).toLocaleString('en-US');
const num=n=>Number(n).toLocaleString('en-US');
const assetJson=(assets,path)=>JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(assets[path]),c=>c.charCodeAt(0))));
function stats(rows){const values=rows.map(r=>r[5]).sort((a,b)=>a-b),n=values.length;return{n,avg:n?values.reduce((a,b)=>a+b,0)/n:null,median:n?(values[Math.floor((n-1)/2)]+values[Math.ceil((n-1)/2)])/2:null}}
function includesPhrase(text,phrase){return phrase.length>=3&&(' '+text+' ').includes(' '+phrase+' ')}
function matchGroups(meta,text){
 const matches=[];
 for(const [id,g] of Object.entries(meta.groups)){
  let name=normalize(g.name),aliases=[name];
  if(g.kind==='market_neighborhood'){
   aliases.push(name.replace(/^the /,''),name.split(' including ')[0]);
  }else if(id.startsWith('master-'))aliases.push(name.replace(/^the /,''));
  else aliases.push(name.replace(/\s+(?:a )?condominium(?:\s+.*)?$/,'').replace(/\s+the$/,''));
  if(id==='master-wyndemere')aliases.push('wyndemere country club');
  const len=Math.max(0,...aliases.filter(a=>includesPhrase(text,a)).map(a=>a.length));
  if(len)matches.push({id,g,len});
 }
 // Prefer recognized named market groups and masters over equally named legal groups.
 const preferred=matches.filter(m=>!matches.some(x=>x!==m&&x.len>=m.len&&x.g.kind==='market_neighborhood'&&m.id.startsWith('county-')&&(normalize(x.g.name)===normalize(m.g.name)||m.g.parent===x.g.parent)));
 const maximal=preferred.filter(m=>!preferred.some(x=>x!==m&&x.len>m.len&&includesPhrase(normalize(x.g.name),normalize(m.g.name))));
 const unique=maximal.filter(m=>!maximal.some(x=>x.g.parent===m.id));
 return unique.sort((a,b)=>b.len-a.len||a.id.localeCompare(b.id));
}
function resolve(meta,message,context){
 const t=normalize(message),zips=[...new Set(t.match(/\b341\d\d\b/g)||[])].filter(z=>meta.zips[z]);
 const validContext=context&&typeof context==='object'?context:{};
 let found=matchGroups(meta,t),old=Array.isArray(validContext.groups)?validContext.groups.filter(id=>typeof id==='string'&&meta.groups[id]).slice(0,3):[];
 if(found.length>1&&old.length){
  const parent=meta.groups[old[0]]?.parent||old[0],same=found.filter(m=>m.g.parent===parent||m.id===parent);
  if(same.length===1&&!/\b(compare|versus|vs)\b/.test(t))found=same;
 }
 const newGroups=found.map(x=>x.id);
 let groups=newGroups.length?newGroups:zips.length?[]:old;
 let zip=zips[0]||(!newGroups.length&&meta.zips[validContext.zip]?validContext.zip:'');
 let area=(!groups.length&&!zip&&includesPhrase(t,'naples'))?'Naples postal area':(!groups.length&&!zip&&includesPhrase(t,'collier county'))?'Collier County':(!groups.length&&!zip&&['Naples postal area','Collier County'].includes(validContext.area)?validContext.area:'');
 if(/\b(all zip codes|all zips|across all zips)\b/.test(t))zip='';
 const type=/\b(condo|condos|condominium|condominiums)\b/.test(t)?'condo':/\b(single family|houses)\b/.test(t)?'single_family':/\b(all properties|both types|homes and condos)\b/.test(t)?'combined':['combined','condo','single_family'].includes(validContext.type)?validContext.type:'combined';
 const prior=/\b(prior period|previous period|year before|prior year|last year)\b/.test(t),both=/\b(both periods|year over year|year on year|compare years)\b/.test(t);
 const preliminary=/\b(preliminary|newer sales|sales since the report|sales after the report)\b/.test(t);
 const period=preliminary?'preliminary':prior?'prior':both?'both':/\b(current period|this period|recent|latest|last 12 months)\b/.test(t)?'current':['prior','both','preliminary'].includes(validContext.period)?validContext.period:'current';
 return{groups,zip,area,type,period,ambiguous:found.length>1&&!/\b(compare|versus|vs|and)\b/.test(t),zips};
}
function bounds(meta,period){const label=period==='preliminary'?meta.recent_period:meta.periods[period==='prior'?1:0];const [a,b]=label.split(' to ');return{a,b,label:period==='preliminary'?label+' (preliminary, as of '+meta.recent_as_of+')':label}}
const matches=(meta,r,id)=>!id||meta.groups[id]?.members?.includes(r[7])||r[7]===id||r[9]===id||meta.groups[r[7]]?.parent===id||meta.groups[r[9]]?.parent===id;
function publicLink(state,group,period){const p=new URLSearchParams({mode:group?'community':'zip',type:state.type,period});if(group)p.set('community',group);if(state.zip)p.set('zip',state.zip);else if(state.area)p.set('area',state.area);return researchOrigin+'/sales.html?'+p}
function linkResult(answer,links,context={}){return{answer,links,context}}
function marketReply(assets,message,context,discovery=null){
 const meta=assetJson(assets,'/sales-data/index.json'),t=normalize(message);
 if(discovery)meta.groups[discovery.id]=discovery;
 const state=resolve(meta,message,context);
 if(discovery){state.groups=[discovery.id];state.zip=discovery.zip;state.area='';state.ambiguous=false;state.zips=[];}
 const outContext={groups:state.groups.slice(0,3),zip:state.zip,area:state.area,type:state.type,period:state.period};
 const generalLinks=[{title:'Search by ZIP',url:researchOrigin+'/sales.html?mode=zip'},{title:'Search by community',url:researchOrigin+'/sales.html?mode=community'}];
 if(/\b(new communities|new community|newly discovered communities|newly detected groups|first observed sales|community discovery)\b/.test(t)&&assets['/neighborhood-inventory.json']){
  const inv=assetJson(assets,'/neighborhood-inventory.json'),events=inv.new_events||[];
  const byKey=new Map(inv.groups.map(g=>[g.key,g]));
  const list=events.slice(0,10).map(e=>byKey.get(e.key)?.county_name+' ('+byKey.get(e.key)?.zip+') — '+(e.type==='first_observed_sale'?'first observed sale':'new county legal group'));
  return linkResult('Community discovery inventory: '+num(inv.groups.filter(g=>g.is_current).length)+' current county legal-group/ZIP combinations. '+(inv.baseline?'The initial baseline is established; historical groups are not labeled newly discovered.':events.length?num(events.length)+' new observations in the latest refresh. '+list.join('; '):'No newly observed legal group or first sale in the latest refresh.')+' Named market-community relationships are verified separately.',[{title:'Community discovery inventory',url:researchOrigin+'/neighborhood-inventory.html'}],outContext);
 }
 if(state.zips.length>1)return linkResult('I can compare ZIP reports one at a time. Which ZIP would you like me to start with?',generalLinks,outContext);
 if(state.ambiguous)return linkResult('I found more than one matching neighborhood: '+state.groups.slice(0,6).map(id=>meta.groups[id].name+(meta.groups[id].parent?' ('+meta.groups[meta.groups[id].parent]?.name+')':'')).join(', ')+'. Which one do you mean?',generalLinks,{});
 if(state.groups.length>3)return linkResult('Please narrow the comparison to three communities or fewer.',generalLinks,{});
 if(!state.zip&&!state.area&&!state.groups.length)return linkResult('I can research recorded home sales, average and median prices, individual transactions, and named sub-communities. Just tell me a ZIP code or community name, such as Grey Oaks or Pelican Bay. No form is needed.',generalLinks,{});
 if(/\b(active listings|asking price|currently for sale|on the market|listings today)\b/.test(t))return linkResult('My published reports cover recorded closed sales, not live listings or asking prices. I can show the historical sales and pricing for your chosen area instead.',generalLinks,outContext);
 if(/\b(bedrooms|bathrooms|how many beds|how many baths)\b/.test(t))return linkResult('Bedroom and bathroom counts are not available in the county bulk files. I can show recorded price, date, and county building base area where available.',generalLinks,outContext);
 if(/\b(last month|this month|today|this week|last week)\b/.test(t))return linkResult('My latest verified report ends in '+bounds(meta,'current').b+' (county snapshot '+meta.source_date+'). I cannot reliably report this month, last month or weekly activity from this snapshot. Ask for the latest covered reporting period instead.',generalLinks,outContext);
 const explicitYear=t.match(/\b(?:in|during|for) (20\d{2})\b/);
 if(explicitYear)return linkResult('My published comparison periods are '+meta.periods.join(' and ')+'. A calendar-year request needs a different date filter; I can show the current or prior published period without pretending it is a calendar-year total.',generalLinks,outContext);
 if(state.period==='preliminary'&&!meta.recent_period)return linkResult('No newer preliminary period is available in this snapshot.',generalLinks,outContext);
 const selected=state.groups.length?state.groups:[null],zips=state.zip?[state.zip]:Object.keys(meta.zips);
 const data=zips.flatMap(z=>{const rows=state.period==='preliminary'?(meta.recent_zips?.[z]?assetJson(assets,'/sales-data/recent-'+z+'.json'):[]):assetJson(assets,'/sales-data/'+z+'.json');return rows.map(r=>[...r,z])});
 const scope=data.filter(r=>(state.area!=='Naples postal area'||r[8]==='NAPLES')&&(state.type==='combined'||meta.property_type_codes[r[6]]===state.type));
 const links=[],lines=[];
 if(/\b(sub communities|subcommunities|neighborhoods|neighbourhoods|condo buildings|communities within)\b/.test(t)&&state.groups.length===1&&state.groups[0].startsWith('master-')){
  const id=state.groups[0],gs=Object.entries(meta.groups).filter(([,g])=>g.parent===id&&g.kind==='market_neighborhood').map(([,g])=>g.name).sort((a,b)=>a.localeCompare(b));
  if(gs.length){lines.push(meta.groups[id].name+' has '+gs.length+' reviewed named sub-communities in Maggie’s mapping: '+gs.join(', ')+'.');lines.push('Coverage may still be partial; the report shows unresolved county groups separately.');links.push({title:'Full community report',url:researchOrigin+'/community-'+id+'.html'},{title:'Mapping coverage',url:researchOrigin+'/neighborhood-coverage.html'});return linkResult(lines.join('\n\n'),links,outContext)}
  return linkResult('I have county legal groups for '+meta.groups[id].name+', but its recognized market neighborhoods have not yet been independently mapped. I will not treat the legal plats as neighborhood names.',[{title:'Mapping coverage',url:researchOrigin+'/neighborhood-coverage.html'},{title:'Known recorded sales',url:publicLink(state,id,meta.periods[0])}],outContext);
 }
 const wantsRows=/\b(show|list|which|what sold|recent sales|latest sales|highest|lowest|expensive|cheapest|transactions|addresses|comps|comparables)\b/.test(t),highest=/\b(highest|most expensive)\b/.test(t),lowest=/\b(lowest|cheapest)\b/.test(t);
 for(const id of selected){
  const base=scope.filter(r=>matches(meta,r,id)),name=id?meta.groups[id].name:state.zip?'ZIP '+state.zip:state.area;
  const periods=state.period==='both'?['current','prior']:[state.period],typeLabel=state.type==='condo'?'condominiums':state.type==='single_family'?'single-family homes':'homes and condos';
  for(const p of periods){
   const b=bounds(meta,p),rs=base.filter(r=>r[0].slice(0,7)>=b.a&&r[0].slice(0,7)<=b.b),s=stats(rs);
   lines.push(name+' ('+typeLabel+', '+b.label+'): '+num(s.n)+' qualified recorded sales'+(s.n?' · average selling price '+money(s.avg)+' · median '+money(s.median)+'.':'.'));
   if(wantsRows&&s.n){const sorted=[...rs].sort((a,b)=>highest?b[5]-a[5]:lowest?a[5]-b[5]:b[0].localeCompare(a[0]));for(const r of sorted.slice(0,5))lines.push((r[1]||'Address not reported')+' · '+r[0]+' · '+money(r[5])+(r[2]?' · '+num(r[2])+' sq ft county base area':''));if(s.n>5)lines.push('Showing 5 of '+num(s.n)+' sales. The complete list is linked below.')}
   if(s.n<10&&s.n>0)lines.push('Small sample: averages and medians may be volatile.');
   links.push({title:name+' — '+(p==='preliminary'?'newer preliminary':p==='prior'?'prior':'current')+' sales',url:publicLink(state,id,p==='preliminary'?'preliminary':b.label)});
  }
  if(id&&meta.groups[id]?.kind==='county_discovery')lines.push('On-demand county-name match: '+meta.groups[id].members.length+' explicitly matching recorded group(s). This is not a complete neighborhood boundary or a new official market classification.');
  if(id&&id.startsWith('master-'))lines.push('Community totals use the county groups verified so far and may not cover the entire geographical community.');
 }
 if(state.period==='preliminary')lines.push('Preliminary sales can be incomplete because of recording delays and are not part of the completed report periods.');
 lines.push('County snapshot: '+meta.source_date+'. Prices are recorded sales, not asking prices or an appraisal. Building base area is not necessarily living area.');
 return linkResult(lines.join('\n\n'),links,outContext);
}

// Source-reviewed facts only: absence of a flag is unknown, not "no".
function amenityReply(assets,message,context){
 if(!assets['/community-amenities.json'])return null;
 const t=normalize(message),d=assetJson(assets,'/community-amenities.json'),labels=d.feature_labels;
 const terms={golf:/\bgolf\b/,tennis:/\btennis\b/,pickleball:/\bpickle ?ball\b/,fitness:/\b(fitness|gym|wellness center)\b/,beach:/\b(beach|beaches|beachfront)\b/,boating:/\b(boat|boats|boating|marina|kayak|kayaking|paddleboarding)\b/};
 let positive=Object.keys(terms).filter(k=>terms[k].test(t)),negative=[];
 for(const k of positive)if(new RegExp('\\b(?:no|without|not) '+(k==='beach'?'(?:gulf )?beach':k)+'\\b').test(t))negative.push(k);
 positive=positive.filter(k=>!negative.includes(k));
 const membership=/\b(bundled|membership|memberships|deeded|included golf|golf included|separate club)\b/.test(t);
 const access=/\b(bundled|included golf|golf included)\b/.test(t)?'bundled':/\bseparate (?:golf |private )?club\b/.test(t)?'separate':'';
 // Do not mistake the word golf in a formal club name for an amenity request
 // when the visitor is asking for sale statistics.
 const salesQuestion=/\b(sold|sales|median|selling price|comps|transactions|square feet)\b/.test(t);
 const wants=/\b(which|what|find|show|list|looking for|communities|neighborhoods|have|has|offer|offers|amenities|facilities|access|membership|included|bundled)\b/.test(t);
 if(!positive.length&&!negative.length&&!membership&&!/\b(?:amenities|facilities)\b/.test(t)||salesQuestion&&!/\b(?:with|offering|have|has)\b/.test(t)||!wants&&!/^(golf|tennis|pickleball|fitness|beach|boating)(?: and (golf|tennis|pickleball|fitness|beach|boating))*$/.test(t))return null;
 const direct=d.communities.filter(c=>includesPhrase(t,normalize(c.name))||includesPhrase(t,normalize(c.name).replace(/ country club$/,'')));
 const named=direct.filter(c=>!direct.some(other=>other!==c&&normalize(other.name).length>normalize(c.name).length&&includesPhrase(normalize(other.name),normalize(c.name))));
 const old=Array.isArray(context?.groups)?d.communities.find(c=>context.groups.includes(c.community_id)):null;
 const listQuery=/\b(which|what) (?:naples )?(?:communities|neighborhoods)|\b(?:communities|neighborhoods) (?:with|that|have|offering)|\bfind (?:a |me )?(?:community|communities|neighborhoods)/.test(t);
 const z=t.match(/\b341\d\d\b/)?.[0]||'';
 const selected=named.length?named:!listQuery&&old?[old]:[];
 const links=[],citations=[];let answer='';
 const link=(url,title)=>{if(url)links.push({title,url})};
 const sourceList=rows=>{answer+='\n\nSources: ';let i=0;const seen=new Set();for(const c of rows)for(const u of c.source_urls){if(seen.has(u)||i>=8)continue;seen.add(u);const start=answer.length;answer+='['+(++i)+']';citations.push({start,end:answer.length,url:u,title:c.name+' source'});answer+=' ';}};
 const or=/\bor\b/.test(t)&&!membership;
 const directory=(name='')=>{const p=new URLSearchParams();if(name)p.set('name',name);else{if(z)p.set('zip',z);if(access)p.set('access',access);for(const k of positive)p.append('amenity',k);for(const k of negative)p.append('no',k);if(or)p.set('match','any');}return researchOrigin+'/community-amenities.html'+(p.size?'?'+p:'')};
 if(selected.length){
  for(const c of selected.slice(0,3)){
   const requested=[...new Set([...positive,...negative])],keys=requested.length?requested:Object.keys(labels);
   const features=keys.map(k=>labels[k]+': '+(c.amenities[k]==='yes'?'verified available at community/club level':c.amenities[k]==='no'?'verified absent':'not yet verified')).join('; ');
   answer+=(answer?'\n\n':'')+c.name+' ('+c.zips.join(', ')+') — '+features+'.\nGolf access: '+d.golf_access_labels[c.golf_access]+'. '+c.access_note+(c.beach_type?' Beach: '+c.beach_type+'.':'')+(c.boating_type?' Water access: '+c.boating_type+'.':'');
   link(c.report_url,c.name+' market report');link(directory(c.name),c.name+' amenities and sources');
  }
  answer+='\n\nMembership eligibility and fees are property-specific; confirm with the club or association. Verified '+d.verified_at+'.';sourceList(selected);
  return {answer,links,citations,context:selected.length===1&&selected[0].report_url?{groups:[selected[0].community_id],zip:z||''}:{}};
 }
 // A specific unrecognized name is not a verified community amenity result.
 // Make the limitation explicit instead of fabricating an availability answer.
 if(/\b(does|is there|are there|have|has)\b/.test(t)&&!listQuery&&!/\bcommunities|\bneighborhoods/.test(t))return {answer:'I do not yet have source-reviewed amenity information for that specific community. Browse verified facilities or give me the exact community name and ZIP. I will not assume that an unverified amenity exists.',links:[{title:'Community amenity directory',url:directory()}],context:{}};
 const rows=d.communities.filter(c=>(!z||c.zips.includes(z))&&(!access||c.golf_access===access)&&negative.every(k=>c.amenities[k]==='no')&&(!positive.length||(or?positive.some(k=>c.amenities[k]==='yes'):positive.every(k=>c.amenities[k]==='yes'))));
 const query=[...positive.map(k=>labels[k]),...negative.map(k=>'no '+labels[k].toLowerCase()),...(access?[d.golf_access_labels[access]]:[])].join(or?' or ':' + ')||'reviewed amenities';
 answer=rows.length?rows.length+' source-reviewed communities match '+query+(z?' in ZIP '+z:'')+':\n\n'+rows.map(c=>c.name+' ('+c.zips.join(', ')+') — '+d.golf_access_labels[c.golf_access]).join('\n'):'No verified matches for '+query+(z?' in ZIP '+z:'')+' in Maggie’s reviewed set.';
 answer+='\n\nVerified '+d.verified_at+'; this is not an exhaustive list. Unknown is not a negative. Facility availability does not guarantee club membership or golf rights with a particular home.'+(salesQuestion?' Price was not used as an amenity filter; see individual market reports.':'');
 link(directory(),'View matching communities and sources');return {answer,links,context:{},citations};
}

export async function handleResearchMcp(request, assets) {
 const url = new URL(request.url);
 if(url.pathname==='/research-mcp'){
  // Deliberately separate from the existing authenticated inquiry connector.
  // Only published county sales and reviewed amenity assets are read.
  if(request.method!=='POST')return new Response('Method not allowed',{status:405,headers:{Allow:'POST'}});
  const raw=await request.text();if(raw.length>8000)return new Response('Request too large',{status:413});
  let rpc;try{rpc=JSON.parse(raw)}catch{return Response.json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})}
  const reply=result=>Response.json({jsonrpc:'2.0',id:rpc.id??null,result},{headers:{'Cache-Control':'no-store'}});
  const fail=(code,message)=>Response.json({jsonrpc:'2.0',id:rpc?.id??null,error:{code,message}});
  if(!rpc||rpc.jsonrpc!=='2.0'||typeof rpc.method!=='string')return fail(-32600,'Invalid request');
  if(rpc.method.startsWith('notifications/'))return new Response(null,{status:202});
  if(rpc.method==='initialize')return reply({protocolVersion:['2025-11-25','2025-06-18','2025-03-26','2024-11-05'].includes(rpc.params?.protocolVersion)?rpc.params.protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'maggie-real-estate-intelligence',version:'1.0.1'},instructions:'Read-only public Naples residential market intelligence. No client data, live listings or appraisals. Do not send personal information. Reports reflect disclosed county snapshot dates and reviewed mapping coverage.'});
  if(rpc.method==='server/discover')return reply({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
  if(rpc.method==='ping')return reply({});
  const annotation={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
  const researchTools=[
   {name:'get_real_estate_intelligence',description:'Ask Maggie about recorded Naples home and condominium sales by ZIP, community or sub-community; average and median prices, recorded transactions with addresses and county base area, comparisons and verified amenities. Supports follow-up questions using context from a prior result. Historical public research only; no live MLS, private clients, or new paid research.',inputSchema:{type:'object',properties:{question:{type:'string',description:'Natural-language question about public Naples residential recorded sales, ZIP codes, named communities, neighborhood comparisons, or verified amenities. Omit personal information.',minLength:1,maxLength:1200},context:{type:'object',description:'Optional context returned by an earlier research result; use for follow-up questions and omit for a new topic.',properties:{groups:{type:'array',description:'Up to three community or neighborhood IDs from a previous result, in comparison order.',items:{type:'string',description:'A Maggie community or market-neighborhood ID returned in research context.',maxLength:160},maxItems:3},zip:{type:'string',description:'Five-digit 341xx site ZIP code from prior context, or an empty string to leave unset.',maxLength:5},area:{type:'string',description:'Geographic reporting area: Naples postal area or Collier County; empty string means unset.',enum:['','Naples postal area','Collier County']},type:{type:'string',description:'Property class: combined residential sales, condos only, or single-family homes only.',enum:['combined','condo','single_family']},period:{type:'string',description:'Reporting window: current or prior completed period, both for comparison, or preliminary newer recorded sales.',enum:['current','prior','both','preliminary']}},additionalProperties:false}},required:['question'],additionalProperties:false},annotations:annotation},
   {name:'get_research_catalog',description:'Discover Maggie’s public research report indexes, source and reporting periods, community coverage and amenity directory.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:annotation}
  ];
  if(rpc.method==='tools/list'){return reply({tools:researchTools})}
  if(rpc.method!=='tools/call')return fail(-32601,'Method not found');
  const name=rpc.params?.name,a=rpc.params?.arguments??{};
  const content=(value,isError=false)=>reply({content:[{type:'text',text:JSON.stringify(value)}],isError});
  if(!a||typeof a!=='object'||Array.isArray(a))return fail(-32602,'Invalid arguments');
  if(name==='get_research_catalog'){
   if(Object.keys(a).length)return fail(-32602,'Invalid arguments');
   const m=assetJson(assets,'/sales-data/index.json');
   return content({source:m.source_url,source_date:m.source_date,periods:m.periods,preliminary_period:m.recent_period,zip_codes:Object.keys(m.zips),links:{reports:researchOrigin+'/research-index.json',communities:researchOrigin+'/community-index.json',coverage:researchOrigin+'/neighborhood-coverage.html',amenities:researchOrigin+'/community-amenities.html',inventory:researchOrigin+'/neighborhood-inventory.html'},limitations:'Historical recorded qualified sales, not live listings or appraisals. Coverage may be partial.'});
  }
  if(name!=='get_real_estate_intelligence')return fail(-32602,'Unknown tool');
  if(Object.keys(a).some(k=>!['question','context'].includes(k))||typeof a.question!=='string'||!a.question.trim()||a.question.length>1200)return fail(-32602,'Invalid question');
  const c=a.context??{};
  if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).some(k=>!['groups','zip','area','type','period'].includes(k))||(c.groups!==undefined&&(!Array.isArray(c.groups)||c.groups.length>3||c.groups.some(v=>typeof v!=='string'||v.length>160)))||(c.zip!==undefined&&(typeof c.zip!=='string'||!/^(?:341[0-9]{2})?$/.test(c.zip)))||(c.area!==undefined&&!['','Naples postal area','Collier County'].includes(c.area))||(c.type!==undefined&&!['combined','condo','single_family'].includes(c.type))||(c.period!==undefined&&!['current','prior','both','preliminary'].includes(c.period)))return fail(-32602,'Invalid context');
  try{const r=amenityReply(assets,a.question,c)||marketReply(assets,a.question,c);return content(r)}catch{return content({error:'Public research temporarily unavailable.'},true)}
 }
 return new Response("Not found",{status:404});
}
