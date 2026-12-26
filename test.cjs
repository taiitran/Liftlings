const vm=require('vm'),fs=require('fs'),assert=require('node:assert/strict');
const code=['plan.js','play.js'].map(n=>fs.readFileSync('dist/'+n,'utf8')).join('\n');
let str=null;
const nodes={},sel=s=>nodes[s]??={setAttribute(){},showModal(){this.open=true},close(){this.open=false},animate(){},scrollTop:0,innerHTML:'',textContent:'',value:''};
let timer=0;
function load(){
 const listeners={};
 let ctx={document:{querySelector:sel,addEventListener(){}},window:{addEventListener(t,fn){(listeners[t]??=[]).push(fn)},scrollTo(){}},emit:(t,ev)=>(listeners[t]||[]).forEach(fn=>fn(ev)),localStorage:{getItem:()=>str,setItem:(k,v)=>str=v},setInterval(){},setTimeout(){},clearTimeout(){},assert,console}
 vm.createContext(ctx);vm.runInContext(code,ctx);return query=>vm.runInContext(query,ctx)}
let r=load();r(`assert(app.innerHTML.includes('Choose your starter'));perform('help');perform('close');perform('pick:0');perform('adopt');perform('play');for(let v=0;v<4;v++)game.a.forEach((t,i)=>{if(v===t)flip(i)});assert.equal(db.hearts,1);assert.equal(level(),1);perform('home');perform('guide');perform('journey');for(let w=0;w<6;w++){planView(w);assert(!pop.innerHTML.includes('undefined'))}
perform('log:0A:short');assert.equal(getLifts(cur,true).length,3);db.drafts[cur].sets['0.0']={lb:'0',rep:'9'};perform('set:0.0');assert.equal(total(db.drafts[cur]),1);`);
r=load();r(`assert.equal(level(),1);assert.equal(db.drafts['0A'].sets['0.0'].lb,'0');perform('log:0A');perform('finish');perform('complete:0A');perform('complete:0A');assert.equal(level(),2);assert.equal(db.logs['0A'].short,true);perform('record:0A');perform('journal');
for(let w=0;w<6;w++){for(let a of ['A','B']){let id=w+a;if(!db.logs[id]){perform('backlog:'+id);db.drafts[id].sets['0.0']={lb:'20',rep:'10'};perform('set:0.0');perform('finish');perform('complete:'+id);assert(!pop.innerHTML.includes('undefined'));perform('home');}}
assert(cleared(w));perform('guide');perform('journey');perform('home');if(w<5){perform('next');if(db.week===w)perform('advance')}}
assert.equal(level(),13);assert.equal(stage(),2);assert.equal(clears(),6);perform('journal');perform('end');perform('new');assert.equal(count(),12);assert.equal(db.week,0);console.log('PASS: starter, rest match, 6 weeks, drafts, reload, short, XP, no duplicate, evolution, new cycle');`);
str=null;r=load();r(`perform('pick:2');perform('adopt');for(let w=0;w<6;w++){for(let s of plan.weeks[w].sessions){let id=w+s.id;workout(id,false);db.drafts[id].sets['0.0']={lb:'1',rep:'10'};perform('set:0.0');finish(id)}if(w<5)perform('advance')}assert.equal(level(),17);assert.equal(clears(),6);assert(app.innerHTML.includes('width:100%'));assert(app.innerHTML.includes('Final form'));console.log('PASS: optional C visits')`);
// Regression: whitespace-only weight rejected on update, valid update accepted
str=null;r=load();r(`perform('pick:0');perform('adopt');workout('0A',false);db.drafts['0A'].sets['0.0']={lb:'25',rep:'10'};perform('set:0.0');finish('0A');perform('edit:0A:0.0');
$('#load').value='   ';$('#reps').value='10';perform('update:0A:0.0');assert.equal(db.logs['0A'].sets['0.0'].lb,'25');assert.equal($('#status').textContent,'Check pounds and reps.');
$('#load').value='25';$('#reps').value='   ';perform('update:0A:0.0');assert.equal(db.logs['0A'].sets['0.0'].rep,'10');assert.equal($('#status').textContent,'Check pounds and reps.');
$('#load').value=' 0 ';$('#reps').value='12';perform('update:0A:0.0');assert.equal(db.logs['0A'].sets['0.0'].lb,'0');assert.equal(db.logs['0A'].sets['0.0'].rep,'12');
console.log('PASS: update rejects whitespace-only inputs')`);
// Regression: Stage 2 XP bar fills to 100% at Lv. 11+
str=null;r=load();r(`perform('pick:1');perform('adopt');for(let i=0;i<10;i++){db.logs[Math.floor(i/2)+(i%2?'B':'A')]={sets:{'0.0':{lb:'10',rep:'10',done:true,name:'Test'}},short:true,time:i+1};}
assert.equal(level(),11);assert.equal(stage(),2);camp();assert(app.innerHTML.includes('width:100%'));assert(app.innerHTML.includes('Final form'));
db.logs['5A']={sets:{'0.0':{lb:'10',rep:'10',done:true,name:'Test'}},short:true,time:11};assert.equal(level(),12);camp();assert(app.innerHTML.includes('width:100%'));
console.log('PASS: Stage 2 XP bar at 100% for Lv. 11+')`);
// Regression: storage event handles bad JSON and preserves active draft
str=null;r=load();r(`perform('pick:0');perform('adopt');workout('0A',false);db.drafts['0A'].sets['0.0']={lb:'45',rep:'8',done:true,name:'Incline machine press'};pop.open=true;
emit('storage',{key:'liftlings.v1',newValue:'{not valid json'});assert.equal(cur,'0A');assert.equal(pop.open,true);assert.equal(db.drafts['0A'].sets['0.0'].lb,'45');
emit('storage',{key:'liftlings.v1',newValue:JSON.stringify({hello:'world'})});assert.equal(cur,'0A');assert.equal(pop.open,true);assert.equal(db.drafts['0A'].sets['0.0'].lb,'45');
emit('storage',{key:'liftlings.v1',newValue:JSON.stringify({...db,hearts:7,drafts:{}})});assert.equal(cur,'0A');assert.equal(pop.open,true);assert.equal(db.hearts,7);assert.equal(db.drafts['0A'].sets['0.0'].lb,'45');
cur=null;pop.open=false;emit('storage',{key:'liftlings.v1',newValue:JSON.stringify({...db,hearts:9})});assert.equal(db.hearts,9);assert.equal(cur,null);
console.log('PASS: storage event try/catch and active draft safety')`);
