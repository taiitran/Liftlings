"use strict";
const $=s=>document.querySelector(s),app=$('#app'),pop=$('#pop'),key='liftlings.v1';
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const button=(a,t,c='btn')=>'<button type="button" class="'+c+'" data-act="'+a+'">'+t+'</button>';
const svg=(p,w=24,color='currentColor',v='0 0 24 24')=>'<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="'+v+'" fill="'+color+'" shape-rendering="crispEdges">'+p+'</svg>';
const ico=(p,w,c)=>svg('<path d="'+p+'"/>',w,c);
const paths={
sound:'M2 9h5V7h2V5h2V3h3v18h-3v-2H9v-2H7v-2H2zM16 8h2v8h-2zM19 5h2v3h2v8h-2v3h-2v-4h2V9h-2z',
mute:'M1 9h5V7h2V5h2V3h3v18h-3v-2H8v-2H6v-2H1zM15 8h2v2h2V8h2v2h-2v4h2v2h-2v-2h-2v2h-2v-2h2v-4h-2z',
help:'M5 4h2V2h10v2h2v7h-2v2h-3v3h-4v-5h2V9h3V6H9v2H5zM10 18h4v4h-4z',
cross:'M4 2h3v3h3v3h4V5h3V2h3v5h-3v3h-3v4h3v3h3v5h-3v-3h-3v-3h-4v3H7v3H4v-5h3v-3h3v-4H7V7H4z',
heart:'M2 5h3V3h5v2h4V3h5v2h3v9h-3v3h-3v2h-2v2h-4v-2H8v-2H5v-3H2z',
paw:'M1 8h4v5H1zm5-6h5v7H6zm7 0h5v7h-5zm6 6h4v5h-4zM9 11h6v2h3v3h2v5h-3v1h-3v-1h-4v1H7v-1H4v-5h2v-3h3z',
book:'M1 3h9v2h4V3h9v16h-9v2h-4v-2H1zm3 3v10h6V7H8V6zm16 0h-4v1h-2v9h6z',
weight:'M1 10h2V6h3v12H3v-4H1zm6-7h3v7h4V3h3v18h-3v-7h-4v7H7zm11 3h3v4h2v4h-2v4h-3z'};
const icon=(t,w=22,c)=>ico(paths[t],w,c);
const kin=[
 [['Mossby','Mossbell','Grovecrest'],'Leaf','Steady and sweet. Packs a clover for good luck on leg day.','#2b7547','#d9f0b2'],
 [['Cinder','Flintuff','Solram'],'Fire','A little fireball who cheers for every rep you finish.','#a63a19','#ffd9b6'],
 [['Ripplet','Tideroll','Oceara'],'Water','Playful and curious. Makes a splash after every set.','#12559c','#cdf0ff']
];
const em=[
'<path fill="#154634" d="M1 18v-7h2V8h3V6h4V4h6V2h6v11h-2v4h-3v2H7v-2H5v4H1Z"/><path fill="#73d84e" d="M4 15V9h4V7h5V5h7v6h-2v4h-3v2H8v-2Z"/><path fill="#216238" d="M3 18v-3h4v-3h4v-2h4V8h2v3h-4v2H9v3H6v2Z"/>',
'<path fill="#612732" d="M9 1h4v3h3v4h4v3h2v8h-3v3H5v-3H2V9h3v2h2V7h2Z"/><path fill="#ff5d2e" d="M11 4h2v3h2v5h2v-2h2v3h1v5h-3v2H7v-2H4v-5h2v2h3v-4h2Z"/><path fill="#ffda48" d="M12 12h2v3h2v5H9v-4h3Z"/>',
'<path fill="#193871" d="M10 1h4v4h2v3h2v3h2v3h1v5h-3v3H6v-3H3v-5h1v-3h2V8h2V5h2Z"/><path fill="#38b8ff" d="M11 5h2v3h2v3h2v3h2v4h-3v2H8v-2H5v-4h2v-3h2V8h2Z"/><path fill="#dffbff" d="M7 14h2v-2h2v3H9v2H7Z"/>'];
const elem=i=>'<span class="type">'+svg(em[i],'1.12em')+'</span>';
const beast=(i,f=0)=>'<img alt="'+kin[i][0][f]+'" src="'+f+i+'.png" draggable="false">';
const place=['Daisy Lake','Bramble Pass','Sunpool','Stonefruit Hill','Cloudberry Wood','Starlit Shore'];
let db={pet:null,sound:false,week:0,logs:{},drafts:{},hearts:0,start:plan.defaultStart,refs:{}},pick=1,tm,ac,game,cur,focusLift=0,writeError=false;
try{let saved=JSON.parse(localStorage.getItem(key));if(saved?.logs)db=saved}catch{writeError=true}
function save(){try{localStorage.setItem(key,JSON.stringify(db));writeError=false;return true}catch{writeError=true;notice('Could not save here. Keep this tab open.');return false}}
function notice(t){let n=pop.open?$('#status'):$('#toast');if(!n)n=$('#toast');n.textContent=t;clearTimeout(tm);tm=setTimeout(()=>n.textContent='',2900)}
function chime(seq=[620]){if(!db.sound)return;try{ac??=new AudioContext();if(ac.state==='suspended')ac.resume();seq.forEach((freq,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+.1*i;o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(.07,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+.125)})}catch{}}
const count=()=>allEntries().length,level=()=>count()+1,stage=()=>+(level()>=5)+ +(level()>=11);
const nameAt=(i=db.pet,s=stage())=>kin[i][0][s],cleared=w=>!!(db.logs[w+'A']&&db.logs[w+'B']),clears=()=>(db.past?.length ? 6 : plan.weeks.filter((_,i)=>cleared(i)).length);
function header(){return '<header><div class="logo outline">'+svg('<path stroke="#152433" stroke-width="3" paint-order="stroke" fill="#ffd244" d="M1 10h2V6h2V4h4v6h6V4h4v2h2v4h2v4h-2v4h-2v2h-4v-6H9v6H5v-2H3v-4H1Z"/><path fill="#fff3a7" d="M5 5h2v11H5zm11 0h2v11h-2zM9 10h6v1H9z"/>',49)+'Liftlings</div><div class=tools>'+tool('sound',db.sound?'Mute sounds':'Turn on sounds',db.sound?'sound':'mute')+tool('help','How to play','help')+'</div></header>'}
const tool=(a,title,ic)=>'<button class="square" title="'+title+'" aria-label="'+title+'" data-act="'+a+'">'+icon(ic)+'</button>';
function show(html){app.innerHTML=header()+html+(writeError?'<p class=warn>Local save unavailable. Keep this page open.</p>':'');window.scrollTo(0,0)}
function dialog(title,content){pop.innerHTML='<div class="line top"><h2 id=dt>'+title+'</h2>'+tool('close','Close','cross')+'</div>'+content+'<div id=status role=status></div>';pop.setAttribute('aria-labelledby','dt');if(!pop.open)pop.showModal();pop.scrollTop=0}
const marker='<svg class=marker width=42 height=37 viewBox="0 0 14 12" shape-rendering="crispEdges" aria-hidden=true><path fill="#172738" d="M0 0H14V5H12V7H10V9H8V11H6V9H4V7H2V5H0Z"/><path fill="#ffcf32" d="M1 1H13V4H11V6H9V8H8V9H6V8H5V6H3V4H1Z"/><path fill="#fff19c" d="M1 1H13V2H1Z"/></svg>';
function choose(){show('<main class=landing><div class=hero><h1><span class=spark></span>Choose your starter<span class=spark></span></h1><p>Every workout helps your partner grow.</p></div><div class=choices aria-label="Starter creatures">'+kin.map(([names],i)=>'<button class="choice '+(pick===i?'active':'')+'" data-act="pick:'+i+'" aria-pressed="'+(pick===i)+'">'+marker+'<span class=beast>'+beast(i)+'</span><span class=nametag>'+elem(i)+names[0]+'</span></button>').join('')+'</div><section class="speech panel line" aria-live=polite><div><div class=row><h2>'+kin[pick][0][0]+'</h2><span class=typebadge style="color:'+kin[pick][3]+';border-color:currentColor;background:'+kin[pick][4]+'">'+elem(pick)+kin[pick][1]+'</span></div><p>'+kin[pick][2]+'</p></div>'+button('adopt',icon('paw')+'Choose '+kin[pick][0][0],'btn gold')+'</section></main>')}

const tabs=null;
const day=(n)=>{let d=new Date(db.start+'T12:00:00');d.setDate(d.getDate()+n);return d};
const shortDate=d=>(d.getMonth()+1)+'.'+d.getDate(),period=w=>shortDate(day(w*7))+'-'+shortDate(day(w*7+6));
function camp(){
const i=db.pet,w=db.week,id=!db.logs[w+'A']?'A':!db.logs[w+'B']?'B':'',s=plan.weeks[w],xp=count()*100;
show('<main class=camp><section class="panel stat"><div class=line><h2>'+nameAt()+'</h2><span class=bit>Lv. '+level()+'</span></div><div class=bar><i style="width:'+(stage()===2?100:Math.min(100,(level()-(stage()===0?1:5))/(stage()===0?4:6)*100))+'%"></i></div><div class=line><span>'+xp+' XP</span><span>'+(stage()===2?'Final form':'Evolves at Lv. '+(stage()?11:5))+'</span></div></section><button data-act="pat" class=buddy aria-label="Pet '+nameAt()+'"><span class=beast>'+beast(i,stage())+'</span></button><section class="panel dock"><div class=line><span class=bit>Week '+(w+1)+' of 6</span><button class=link data-act=plan>View plan</button></div><div class=line><h2>'+(id?'Full body '+id:'Week cleared!')+'</h2><div class=center>'+['A','B'].map(l=>'<span class="token '+(db.logs[w+l]?'done':'')+'">'+l+'</span>').join('')+'</div></div>'+
(id?'<p>'+s.sessions.find(v=>v.id===id).exercises.length+' exercises · '+s.focus+'</p><div class=actions>'+button('log:'+w+id,db.drafts[w+id]?'Resume':'Start workout','btn gold')+button('log:'+w+id+':short','Short')+'</div>':'<p>'+place[w]+' is open. Rest as long as you need.</p>'+button(w===5?'end':'next',w===5?'View journey':'Next week','btn gold wide'))+
(w>1&&!db.logs[w+'C']?button('log:'+w+'C','Optional arms & delts','link'):'')+'</section></main><nav>'+button('play',icon('heart',20,'#e45b51')+'Play','btn')+button('guide',icon('paw',20,'#216456')+'Collection','btn')+button('journal',icon('book')+'Journal','btn')+'</nav>')}
function render(){db.pet===null?choose():camp()}
function guide(){
let stages=stage(),unlocked=clears();
dialog('Field guide','<p>Your partner changes at levels 5 and 11. Every pair of A and B workouts brings a new friend to camp.</p>'+kin.map(([names,type],i)=>'<h3>'+type+' family</h3><div class=trio>'+names.map((n,j)=>{let got=i===db.pet?stages>=j:unlocked>j*2+(i===(db.pet+1)%3?0:1);return '<div class="tile '+(got?'':'locked')+'">'+beast(i,j)+'<span>'+(got?n:i===db.pet?'Lv. '+[1,5,11][j]:'Habitat '+(j*2+(i===(db.pet+1)%3?1:2)))+'</span></div>'}).join('')+'</div>').join('')+'<p>With '+clears()+' of 6 habitats open, you’ve met '+(1+stages+clears())+' of 9 forms.</p>'+button('journey','Explore habitats','btn wide gold'))
}
function journey(){dialog('Island trail',place.map((p,i)=>'<div class="line card"><div><h3>'+p+'</h3><p>Week '+(i+1)+' · '+period(i)+'</p></div>'+(cleared(i)?beast((db.pet+1+i%2)%3,Math.floor((plan.weeks.slice(0,i+1).filter((_,j)=>cleared(j)).length-1)/2)):'<strong>Find A + B</strong>')+'</div>').join('')+button('guide','Collection','btn wide'))}
function planView(w=db.week){const t=plan.weeks[w];dialog('Workout plan','<p>'+new Date(day(0)).getFullYear()+' · Starts '+day(0).toLocaleDateString()+'</p><div class=weeks>'+plan.weeks.map((_,i)=>button('week:'+i,period(i),'chip '+(w==i?'selected':''))).join('')+'</div><h3>Week '+(w+1)+' of 6</h3><p>'+t.effort+'</p>'+t.sessions.map(s=>{let id=w+s.id,done=db.logs[id],open=w===db.week&&!done;return '<section class=card><h3>'+s.id+'. '+s.name+(s.optional?' (optional)':'')+'</h3>'+s.exercises.map(e=>'<div class="line lift"><span>'+e.name+'</span><b>'+e.sets+' × '+e.repRange.join('–')+'</b></div>').join('')+(done?button('record:'+id,'View visit','link'):open?'<div class=actions>'+button('log:'+id,db.drafts[id]?'Resume':'Full workout','btn gold')+(s.optional?'':button('log:'+id+':short','Short'))+'</div>':'')+'</section>'}).join('')+'<p>Days are flexible. Leave a full rest day between sessions. No catch-up sets.</p>'+button('dates','Change start date','btn wide'))}
function explain(){dialog('How to play','<div class=trio>'+[0,1,2].map((j)=>'<div class=tile>'+beast(db.pet??pick,j)+'<span>Lv. '+[1,5,11][j]+'</span></div>').join('')+'</div><h3>Train together</h3><p>Choose a partner. Finish a workout for 100 XP and a level. Pick Short for one set of the first three lifts in A or B. Both versions count equally.</p><h3>Meet new friends</h3><p>Finish A and B to open a habitat. The optional C session starts in week 3. You can skip it and still see every form.</p><h3>Rest and play</h3><p>Take a full rest day between gym visits. Play the matching game for hearts anytime. Time away never takes away levels.</p><p>Your visits and partner are saved only in this browser. Clearing its data resets the game.</p>'+button('close','Got it','btn wide gold'))}
const session=id=>plan.weeks[+id[0]].sessions.find(s=>s.id===id[1]);
const getLifts=(id,short)=>session(id).exercises.slice(0,short?3:undefined).map(e=>({...e,sets:short?1:e.sets}));
const total=log=>Object.values(log.sets).filter(x=>x.done).length;
const last=(id,name)=>Object.entries(db.logs).filter(([k])=>+k[0]===+id[0]-1).map(([k,l])=>Object.entries(l.sets).find(([code,x])=>code.endsWith('.0')&&x.done&&x.name===name)?.[1]).find(Boolean);
function workout(id,short){if(!session(id)||db.logs[id]||+id[0]!==db.week)return;
if(!db.drafts[id])db.drafts[id]={sets:{},short:short,notes:'',enjoy:'',names:{},rest:0};
let draft=db.drafts[id];if(short)draft.short=true;cur=id;save();logger()}
function logger(){const d=db.drafts[cur],w=plan.weeks[+cur[0]],lifts=getLifts(cur,d.short);
let str='<div class="line"><span class=bit>Week '+(w.week)+' / '+cur[1]+'</span>'+button('home','Save & leave','link')+'</div><h2>'+session(cur).name+'</h2><p>'+w.effort+'</p><details><summary>Warm-up & logging</summary><p>'+w.warmup+' Log lb per dumbbell or machine. Use 0 for bodyweight. Skip painful lifts. Leave a full rest day between visits.</p></details>';
if(cur[1]!=='C')str+='<div class="actions modes">'+['Full','Short'].map((x,k)=>button('mode:'+k,x,'btn '+(!!k===d.short?'gold':''))).join('')+'</div>';
str+=lifts.map((e,i)=>{let name=d.names[i]||e.name,prev=last(cur,name),h='<section class=card id="ex'+i+'"><div class=line><h3>'+esc(name)+'</h3>'+button('swap:'+i,'Swap','link')+'</div><p>'+e.sets+' × '+e.repRange.join('–')+' reps'+(prev?' · Last week: '+prev.lb+' lb × '+prev.rep:'')+'</p>';
for(let j=0;j<e.sets;j++){let k=i+'.'+j,x=d.sets[k]||{};h+='<div class=setrow><span>Set '+(1+j)+'</span><label>lb<input data-code="'+k+'" data-f="lb" aria-label="'+esc(name)+' set '+(j+1)+' pounds" inputmode=decimal type=number min=0 step=any value="'+esc(x.lb)+'" '+(x.done?'disabled':'')+'></label><label>Reps<input data-code="'+k+'" data-f="rep" aria-label="'+esc(name)+' set '+(j+1)+' reps" inputmode=numeric type=number min=1 value="'+esc(x.rep)+'" '+(x.done?'disabled':'')+'></label>'+button('set:'+k,x.done?'Edit':'Log set','btn '+(x.done?'mint':'gold'))+'</div>'}
return h+'</section>'}).join('');
dialog('Training',str+'<p>'+total(d)+' working sets saved. Switching modes keeps your logged sets.</p><label>Next time<input id=notes maxlength=200 placeholder="A lift to keep or change" value="'+esc(d.notes)+'"></label><div class=line>Enjoyed it? <select id=feel><option value="">Optional</option>'+['Yes','So-so','No'].map(n=>'<option '+(n===d.enjoy?'selected':'')+'>'+n+'</option>').join('')+'</select></div><div class=foot><div id=clock></div>'+button('finish','Finish workout','btn gold wide')+'</div>');clock()}
function set(k){let d=db.drafts[cur],x=d.sets[k],i=+k.split('.')[0],name=d.names[i]||session(cur).exercises[i].name,scroll=pop.scrollTop;
if(x?.done){x.done=false;d.rest=0}else{if(!x||x.lb==null||x.lb===''||!Number.isFinite(+x.lb)||+x.lb<0||!Number.isInteger(+x.rep)||+x.rep<1)return notice('Enter pounds (0 for bodyweight) and whole reps.');x.name=name;x.done=true;d.rest=Date.now()+(cur[1]!=='C'&&i<3?120000:60000);chime([590,790])}save();logger();pop.scrollTop=scroll}
function clock(){const c=$('#clock');if(!c||!cur)return;let n=Math.ceil(((db.drafts[cur]?.rest||0)-Date.now())/1000);if(n<1){c.innerHTML='';return}if(!$('#seconds'))c.innerHTML='<div class=line><span id=seconds></span>'+button('rest','Skip timer','link')+'</div>';$('#seconds').textContent='Rest '+Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
setInterval(clock,500);
function finish(id){let d=db.drafts[id];if(db.logs[id]||!d||!total(d))return;
let old=stage();let record=JSON.parse(JSON.stringify(d));record.time=Date.now();delete record.rest;for(let k in record.sets)if(!record.sets[k].done)delete record.sets[k];
db.logs[id]=record;delete db.drafts[id];if(!save()){delete db.logs[id];db.drafts[id]=d;return}
cur=null;camp();chime([440,555,660,880]);let gained=!db.past?.length&&cleared(+id[0])&&id[1]!=='C',n=clears()-1;
dialog(stage()>old?'Evolution!':'Level up!', '<div class=celebrate>'+beast(db.pet,stage())+'<h2>'+nameAt()+' • Lv. '+level()+'</h2><p>+100 XP · '+total(record)+' sets logged</p></div>'+(gained?'<div class="line card">'+beast((db.pet+1+n%2)%3,Math.floor(n/2))+'<div><h3>'+place[+id[0]]+'</h3><p>'+nameAt((db.pet+1+n%2)%3,Math.floor(n/2))+' joined your collection!</p></div></div>':'')+'<p>Enjoy the rest day. Your partner will be here when you get back.</p>'+button('home','Back to camp','btn wide gold'))}

function journal(){dialog('Training journal','<div class="line card"><span>'+count()+' visits</span><span>'+count()*100+' XP</span><span>♥ '+db.hearts+'</span></div><p>Saved on this browser only. Download a copy before clearing site data.</p>'+button('export','Download history','btn wide')+plan.weeks.map((t,w)=>'<section class=card><h3>'+period(w)+' · '+day(w*7).getFullYear()+'</h3>'+t.sessions.map(s=>{let id=w+s.id,v=db.logs[id];return '<div class="line lift"><span>'+s.id+' · '+s.name+'</span>'+(v?button('record:'+id,(v.short?'Short':'Full')+' · '+total(v)+' sets','link'):db.drafts[id]?button('log:'+id,'Resume','link'):'<span>'+(s.optional?'Optional':'Not logged')+'</span>')+'</div>'}).join('')+'<label>'+t.reflection+'<input data-ref="'+w+'" value="'+esc(db.refs[w])+'" maxlength=180></label></section>').join(''))}
function record(id){let v=db.logs[id];dialog('Workout '+id[1],'<p>Week '+(+id[0]+1)+' · '+new Date(v.time).toLocaleDateString()+' · '+(v.short?'Short':'Full')+'</p>'+Object.entries(v.sets).map(([code,x])=>'<div class="line card"><div>'+esc(x.name)+'<p>Set '+(+code.at(-1)+1)+'</p></div><b>'+x.lb+' lb × '+x.rep+'</b>'+button('edit:'+id+':'+code,'Edit','link')+'</div>').join('')+'<p>Enjoyed it? '+esc(v.enjoy||'Not rated')+'</p><p>Next time: '+esc(v.notes||'—')+'</p>'+button('journal','Journal','btn wide'))}
function play(){
let a=[0,1,2,3,0,1,2,3];for(let i=7;i;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
game={a,face:[],pairs:[],moves:0,won:false};board()}
function board(){let g=game;dialog('Meadow match','<p>Find four pairs to earn a heart. Play even on rest days. Hearts are for fun and don’t change XP.</p><div class="line bit"><span>'+g.moves+' guesses</span><span style="color:#a22f48">♥ '+db.hearts+'</span></div><div class=board>'+g.a.map((x,i)=>{let revealed=g.pairs.includes(x)||g.face.includes(i);return '<button aria-label="'+(revealed?(x===3?'Heart':kin[x][0][0]):'Tile '+(i+1))+'" class="tilecard px '+(revealed?'turned':'')+'" data-act="flip:'+i+'" '+(revealed?'disabled':'')+'>'+(revealed?x===3?icon('heart',39,'#eb5461'):beast(x):'?')+'</button>'}).join('')+'</div>'+(g.won?'<h3>All matched! +1 heart</h3>'+button('play','Play again','btn wide gold'):'')+button('home','Back to camp','btn wide'))}
function flip(n){const g=game;if(!g||g.pairs.includes(g.a[n])||g.face.includes(n)||g.face.length===2)return;g.face.push(n);if(g.face.length===2){g.moves++;if(g.a[n]===g.a[g.face[0]]){g.pairs.push(g.a[n]);g.face=[];chime([780,990]);if(g.pairs.length===4&&!g.won){g.won=true;db.hearts++;save()}}else{setTimeout(()=>{if(game===g&&pop.open&&$('.board')){g.face=[];board()}},800)}}board()}
document.addEventListener('input',e=>{let t=e.target,v=t.value,k=t.dataset.code;if(k){let x=db.drafts[cur].sets[k]??={};x[t.dataset.f]=v}
else if(t.id==='notes')db.drafts[cur].notes=v;
else if(t.id==='feel')db.drafts[cur].enjoy=v;
else if(t.dataset.ref!=null)db.refs[t.dataset.ref]=v;else return;save()});
function perform(a){const [cmd,id,arg]=a.split(':'),i=+id,d=db.drafts[cur];
switch(cmd){
case 'pick':pick=i;choose();chime([523,659,784].slice(0,1+i));break;
case 'sound':db.sound=!db.sound;save();$('header').outerHTML=header();chime([660,880]);break;
case 'help':explain();break;
case 'adopt':if(db.pet!==null)break;db.pet=pick;save();chime([392,494,587,784]);camp();break;
case 'close':pop.close();break;
case 'home':pop.close();cur=null;game=null;render();break;
case 'pat':$('.buddy').animate?.([{scale:1},{scale:1.09},{scale:1}],{duration:360});notice(nameAt()+' ♥');chime([650,820]);break;
case 'guide':guide();break;
case 'journey':journey();break;
case 'journal':journal();break;
case 'record':record(id);break;
case 'edit':{let x=db.logs[id].sets[arg];dialog('Edit set','<h3>'+esc(x.name)+'</h3><label>Weight in lb<input id=load type=number min=0 step=any value="'+esc(x.lb)+'"></label><label>Reps<input id=reps type=number min=1 value="'+esc(x.rep)+'"></label>'+button('update:'+id+':'+arg,'Save changes','btn wide gold'));break}
case 'update':{let lb=$('#load').value.trim(),rep=$('#reps').value.trim();if(!lb||!Number.isFinite(+lb)||+lb<0||!rep||!Number.isInteger(+rep)||+rep<=0)return notice('Check pounds and reps.');Object.assign(db.logs[id].sets[arg],{lb,rep});save();record(id);break}
case 'play':play();break;
case 'flip':flip(i);break;
case 'plan':planView();break;
case 'week':planView(i);break;
case 'dates':dialog('Schedule','<p>Choose the first day of your six-week plan. This moves the weekly labels, not your workout history.</p><input type=date id=start min=2000-01-01 max=2099-12-31 value="'+db.start+'">'+button('calendar','Set start date','btn wide gold'));break;
case 'calendar':if(!$('#start').value||!$('#start').checkValidity())return notice('Choose a valid start date.');db.start=$('#start').value;save();planView();break;
case 'next':if(cleared(db.week)&&db.week<5){if(db.week>=2&&!db.logs[db.week+'C'])dialog('Move on?','<p>Arms and delts are optional. Moving on closes this week’s optional visit. No friend or evolution requires it.</p>'+button('advance','Start next week','btn gold wide')+button('home','Stay here','btn wide'));else perform('advance')}break;
case 'advance':if(cleared(db.week)&&db.week<5){db.week++;save();perform('home')}break;
case 'end':dialog('All six habitats!', '<div class=celebrate>'+beast(db.pet,stage())+'</div><h3>'+count()+' visits with '+nameAt()+'</h3><p>You can keep all your visits and start another six weeks together. Your partner keeps every level.</p>'+button('new','Start another cycle','btn gold wide')+button('guide','Field guide','btn wide'));break;
case 'new':if(plan.weeks.every((_,w)=>cleared(w))){db.past??=[];db.past.push({logs:db.logs,refs:db.refs,start:db.start});db.week=0;db.start=shortDateISO(new Date());db.logs={};db.refs={};db.drafts={};save();perform('home')}break;
case 'log':if(db.logs[id])return;{let previous=Math.max(0,...allEntries().map(v=>v.time)),lastVisit=new Date(previous);lastVisit.setHours(0,0,0,0);lastVisit.setDate(lastVisit.getDate()+2);
if(Date.now()<+lastVisit&&!db.drafts[id]){dialog('Recovery day','<p>Leave a full rest day between sessions. Your next suggested visit is '+lastVisit.toLocaleDateString()+'. Your level is safe.</p>'+button('play','Play Meadow match','btn wide gold')+button('backlog:'+id+':'+(arg||'full'),'Log a visit I already did','link'));break}workout(id,arg==='short');break}
case 'backlog':workout(id,arg==='short');break;
case 'mode':d.short=!!i;save();logger();break;
case 'set':set(id);break;
case 'rest':d.rest=0;save();clock();break;
case 'swap':{let e=session(cur).exercises[i];dialog('Change lift','<p>'+esc(e.swapOrNote)+'</p><label>Exercise name<input id=change maxlength=65 value="'+esc(d.names[i]||e.name)+'"></label><p>Existing sets keep their original names.</p>'+button('name:'+i,'Use this lift','btn gold wide')+button('default:'+i,'Use original','btn wide'));break}
case 'default':delete d.names[i];save();logger();break;
case 'name':if(!$('#change').value.trim())return notice('Enter an exercise.');d.names[i]=$('#change').value.trim();save();logger();break;
case 'finish':if(!total(d))return notice('Log at least one working set to finish.');dialog('Finish this visit?','<p>'+total(d)+' sets logged. Unlogged sets will be skipped. A short visit earns the same level.</p>'+button('complete:'+cur,'Finish & level up','btn gold wide')+button('resume','Back to workout','btn wide'));break;
case 'resume':logger();break;
case 'complete':finish(id);break;
case 'export':{let link=document.createElement('a');link.download='liftlings-history.json';link.href=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);break}
}}
const shortDateISO=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const allEntries=()=>[...(db.past||[]),db].flatMap(p=>Object.values(p.logs));
document.addEventListener('click',ev=>{let b=ev.target.closest('[data-act]');if(!b||b.disabled)return;if(!b.dataset.act.startsWith('sound'))chime([460]);perform(b.dataset.act)});
window.addEventListener('storage',e=>{if(e.key!==key||!e.newValue)return;let incoming;try{incoming=JSON.parse(e.newValue)}catch{return notice('Ignored unreadable update from another tab.')}if(!incoming||typeof incoming!=='object'||!incoming.logs||typeof incoming.logs!=='object')return;let activeDraft=cur&&db.drafts[cur]?db.drafts[cur]:null;db=incoming;db.drafts??={};if(activeDraft){db.drafts[cur]=activeDraft;notice('Updated from another tab. Active draft kept.');return}pop.close();cur=null;render();notice('Updated from another tab.')});
render();
