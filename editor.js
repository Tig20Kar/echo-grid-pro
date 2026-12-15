/* ECHO GRID Version 9 Pro — standalone Level Editor.
   The editor only authors level data; all gameplay rules remain in game.js. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = 'echoGridCustomLevelsV10';
  const tools = [
    { id: 'empty', label: '⌫ Դատարկ', code: 0 },
    { id: 'wall', label: '▧ Պատ', code: 1 },
    { id: 'blueGoal', label: '🔷 Կապույտ նպատակ', code: 2 },
    { id: 'orangeGoal', label: '🟠 Նարնջագույն նպատակ', code: 3 },
    { id: 'ice', label: '❄ Սառույց', code: 4 },
    { id: 'bomb', label: '✹ Ռումբ', code: 5 },
    { id: 'portalA', label: '◉ Պորտալ A', code: 6 },
    { id: 'portalB', label: '◉ Պորտալ B', code: 7 },
    { id: 'greenGoal', label: '▲ Կանաչ նպատակ', code: 8 },
    { id: 'pinkGoal', label: '▼ Վարդագույն նպատակ', code: 9 },
    { id: 'oneWayIn', label: '↗ Մուտքի պորտալ', code: 10 },
    { id: 'oneWayOut', label: '↘ Ելքի պորտալ', code: 11 },
    { id: 'key', label: '⚿ Բանալի', code: 12 },
    { id: 'door', label: '▣ Դուռ', code: 13 },
    { id: 'fragile', label: '▤ Փխրուն', code: 14 },
    { id: 'collapsed', label: '▥ Փլված', code: 15 },
    { id: 'p1', label: '◆ Կապույտ միավոր', player: 'p1' },
    { id: 'p2', label: '● Նարնջագույն միավոր', player: 'p2' }
  ];
  const symbols = {0:'',1:'',2:'◆',3:'●',4:'❄',5:'✹',6:'A',7:'B',8:'▲',9:'▼',10:'↗',11:'↘',12:'⚿',13:'▣',14:'▤',15:'▥'};
  const classes = {1:'wall',2:'goal',3:'goal',4:'ice',5:'bomb',6:'portal',7:'portal',8:'goal',9:'goal',10:'portal',11:'portal',12:'special',13:'special',14:'special',15:'special'};
  let model, selectedTool = 'wall', undoStack = [], redoStack = [], isOpen = false, wasTesting = false;
  let saved = [];

  function blankLevel(rows=8, cols=8) {
    const grid = Array.from({length:rows}, (_,y) => Array.from({length:cols}, (_,x) =>
      (y===0 || x===0 || y===rows-1 || x===cols-1) ? 1 : 0));
    grid[1][cols-2] = 2;
    grid[rows-2][1] = 3;
    return { name:'Իմ մակարդակը', par:8, grid, pieces:[{id:'p1',shape:'square',color:'#38bdf8',glow:'rgba(56, 189, 248, 0.5)',goalCell:2,rule:'same',x:1,y:1},{id:'p2',shape:'circle',color:'#fb923c',glow:'rgba(251, 146, 60, 0.5)',goalCell:3,rule:'opposite',x:cols-2,y:rows-2}], hints:['Համեմատիր երկու միավորների շարժման ուղղությունները։','Օգտագործիր դաշտի հատուկ սալիկները։','Փորձիր մի քանի քայլ առաջ պլանավորել։'] };
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function message(text, type='') { const el=$('editorMessage'); if(el){el.textContent=text;el.className='editor-note '+type;} }
  function pushUndo() { undoStack.push(clone(model)); if(undoStack.length>80) undoStack.shift(); redoStack=[]; }
  function toolFor(id) { return tools.find(t=>t.id===id); }
  function openLevelEditor() {
    isOpen=true; $('editorScreen').classList.add('open'); $('editorScreen').setAttribute('aria-hidden','false');
    if(!model) model=blankLevel();
    renderPalette(); renderBoard(); renderSaved(); message('Ընտրիր գործիքը, ապա սեղմիր խաղատախտակի վանդակի վրա։');
  }
  function closeLevelEditor() {
    isOpen=false; $('editorScreen').classList.remove('open'); $('editorScreen').setAttribute('aria-hidden','true');
  }
  function renderPalette() {
    const root=$('editorPalette'); root.innerHTML='';
    const entityTools = (model.pieces||[]).map((pc,i)=>({id:'piece'+i,label:`${['◆','●','▲','▼'][i]||'●'} Ֆիգուր ${i+1}`}));
    [...tools.filter(t=>!t.player), ...entityTools].forEach(t=>{ const b=document.createElement('button'); b.type='button'; b.className='editor-tool'+(selectedTool===t.id?' active':''); b.textContent=t.label; b.onclick=()=>{selectedTool=t.id;renderPalette();}; root.appendChild(b); });
    const settings=$('editorPieceSettings'); settings.innerHTML='<h3>Ֆիգուրների կարգավորումներ</h3>';
    const shapeNames={square:'Քառակուսի',circle:'Շրջան',triangle:'Եռանկյուն',triangleAlt:'Շրջված եռանկյուն'};
    const goalFor={square:2,circle:3,triangle:8,triangleAlt:9};
    (model.pieces||[]).forEach((pc,i)=>{
      const box=document.createElement('div'); box.className='piece-setting';
      const heading=document.createElement('strong'); heading.textContent=`Ֆիգուր ${i+1}`; box.appendChild(heading);
      const shape=document.createElement('select'); Object.entries(shapeNames).forEach(([v,n])=>{const o=document.createElement('option');o.value=v;o.textContent=n;shape.appendChild(o);}); shape.value=pc.shape;
      shape.onchange=()=>{const nextGoal=goalFor[shape.value]; if(model.pieces.some((other,j)=>j!==i&&other.goalCell===nextGoal)){message('Այդ տեսակի նպատակը արդեն օգտագործվում է։','error');shape.value=pc.shape;return;} pushUndo(); const oldGoal=pc.goalCell; const pos=model.grid.flatMap((row,y)=>row.map((v,x)=>v===oldGoal?{x,y}:null)).find(Boolean); if(pos)model.grid[pos.y][pos.x]=nextGoal; pc.shape=shape.value;pc.goalCell=nextGoal; const colors={square:['#38bdf8','rgba(56,189,248,.5)'],circle:['#fb923c','rgba(251,146,60,.5)'],triangle:['#a3e635','rgba(163,230,53,.5)'],triangleAlt:['#f472b6','rgba(244,114,182,.5)']};pc.color=colors[pc.shape][0];pc.glow=colors[pc.shape][1];message('Ֆիգուրի տեսակը փոխվեց։','success');renderBoard();renderPalette();};
      const rule=document.createElement('select'); [['same','Նույն ուղղությամբ'],['opposite','Հակառակ ուղղությամբ'],['perpCW','Ուղղահայաց՝ ժամացույցի սլաքով'],['perpCCW','Ուղղահայաց՝ հակառակ սլաքով']].forEach(([v,n])=>{const o=document.createElement('option');o.value=v;o.textContent=n;rule.appendChild(o);});rule.value=pc.rule;rule.onchange=()=>{pushUndo();pc.rule=rule.value;message(`Ֆիգուր ${i+1}-ի շարժման կանոնը փոխվեց։`,'success');};
      const sl=document.createElement('label');sl.textContent='Տեսակ';sl.appendChild(shape);const rl=document.createElement('label');rl.textContent='Շարժում';rl.appendChild(rule);
      const remove=document.createElement('button');remove.type='button';remove.className='editor-remove-piece';remove.textContent='Հեռացնել ֆիգուրը';remove.disabled=(model.pieces.length<=2);remove.onclick=()=>{if(model.pieces.length<=2)return;pushUndo();const goal=pc.goalCell;const pos=model.grid.flatMap((row,y)=>row.map((v,x)=>v===goal?{x,y}:null)).find(Boolean);if(pos)model.grid[pos.y][pos.x]=0;model.pieces.splice(i,1);selectedTool='wall';renderPalette();renderBoard();};
      box.append(sl,rl,remove);settings.appendChild(box);
    });
  }
  function renderBoard() {
    const board=$('editorBoard'); const rows=model.grid.length, cols=model.grid[0].length;
    board.style.gridTemplateColumns=`repeat(${cols}, minmax(0,1fr))`;
    board.innerHTML='';
    for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) {
      const code=model.grid[y][x], b=document.createElement('button');
      b.type='button'; b.className='editor-cell '+(classes[code]||'');
      const pieceIndex=(model.pieces||[]).findIndex(pc=>pc.x===x&&pc.y===y);
      if(pieceIndex>=0) b.classList.add('player');
      b.textContent=pieceIndex>=0?(['◆','●','▲','▼'][pieceIndex]||'●'):(symbols[code]||'');
      b.title=`Տող ${y+1}, սյունակ ${x+1} · կոդ ${code}`;
      b.onclick=()=>paintCell(x,y); board.appendChild(b);
    }
    $('editorRows').value=rows; $('editorCols').value=cols; $('editorPar').value=model.par; $('editorName').value=model.name||'Իմ մակարդակը';
  }
  function paintCell(x,y) {
    const t=toolFor(selectedTool); if(!t) return; pushUndo();
    if(selectedTool.startsWith('piece')) {
      const idx=Number(selectedTool.slice(5)), pc=model.pieces[idx];
      if(!pc) { undoStack.pop(); return; }
      if(model.grid[y][x]===1 || model.grid[y][x]===5 || model.grid[y][x]===13 || model.grid[y][x]===15 || model.pieces.some((other,i)=>i!==idx&&other.x===x&&other.y===y)) { undoStack.pop(); message('Ֆիգուրը չի կարող տեղադրվել այս վանդակում։','error'); return; }
      pc.x=x; pc.y=y;
    } else model.grid[y][x]=t.code;
    renderBoard();
  }
  function resizeEditorGrid() {
    const rows=Math.max(5,Math.min(12,Number($('editorRows').value)||8));
    const cols=Math.max(5,Math.min(12,Number($('editorCols').value)||8));
    pushUndo();
    const old=model, next=blankLevel(rows,cols);
    for(let y=0;y<Math.min(rows,old.grid.length);y++) {
      for(let x=0;x<Math.min(cols,old.grid[0].length);x++) next.grid[y][x]=old.grid[y][x];
    }
    next.par=old.par; next.name=old.name; next.hints=clone(old.hints||[]);

    // Goal tiles are restored from piece data below so shrinking cannot silently delete them.
    next.grid=next.grid.map(row=>row.map(v=>[2,3,8,9].includes(v)?0:v));
    const takenStarts=new Set();
    const findFree=(preferredX,preferredY,blocked=[])=>{
      const candidates=[];
      for(let y=1;y<rows-1;y++) for(let x=1;x<cols-1;x++) candidates.push({x,y});
      candidates.sort((a,b)=>
        (Math.abs(a.x-preferredX)+Math.abs(a.y-preferredY))-
        (Math.abs(b.x-preferredX)+Math.abs(b.y-preferredY))
      );
      return candidates.find(({x,y})=>
        next.grid[y][x]===0 && !takenStarts.has(`${x},${y}`) &&
        !blocked.includes(`${x},${y}`)
      ) || null;
    };
    next.pieces=clone(old.pieces||[]).map(pc=>{
      const sx=Math.max(1,Math.min(cols-2,pc.x));
      const sy=Math.max(1,Math.min(rows-2,pc.y));
      let start=(next.grid[sy][sx]===0 && !takenStarts.has(`${sx},${sy}`))?{x:sx,y:sy}:findFree(sx,sy);
      if(!start) start={x:sx,y:sy};
      takenStarts.add(`${start.x},${start.y}`);
      return {...pc,x:start.x,y:start.y};
    });

    for(const pc of next.pieces) {
      const oldGoal=old.grid.flatMap((row,y)=>row.map((v,x)=>v===pc.goalCell?{x,y}:null)).find(Boolean);
      const gx=Math.max(1,Math.min(cols-2,oldGoal?.x ?? cols-2));
      const gy=Math.max(1,Math.min(rows-2,oldGoal?.y ?? rows-2));
      const blocked=next.pieces.map(piece=>`${piece.x},${piece.y}`);
      let goal=(next.grid[gy][gx]===0 && !blocked.includes(`${gx},${gy}`))?{x:gx,y:gy}:findFree(gx,gy,blocked);
      if(goal) next.grid[goal.y][goal.x]=pc.goalCell;
    }
    model=next; renderPalette(); renderBoard(); message('Խաղատախտակի չափը փոխվեց։ Նպատակներն ու ֆիգուրները պահպանվեցին հնարավոր ազատ վանդակներում։');
  }
  function clearEditorGrid() { pushUndo(); const fresh=blankLevel(model.grid.length,model.grid[0].length); fresh.name=model.name; model=fresh; renderBoard(); renderPalette(); }
  function newEditorLevel() { pushUndo(); model=blankLevel(); renderBoard(); message('Ստեղծվեց նոր դատարկ մակարդակ։'); }
  function editorUndo() { if(!undoStack.length)return; redoStack.push(clone(model)); model=undoStack.pop(); selectedTool='wall'; renderPalette(); renderBoard(); }
  function editorRedo() { if(!redoStack.length)return; undoStack.push(clone(model)); model=redoStack.pop(); selectedTool='wall'; renderPalette(); renderBoard(); }
  function addEditorPiece(shape) {
    if(model.pieces.length>=4){message('Առավելագույնը 4 ֆիգուր կարող է լինել։','error');return;}
    const isTriangle=shape==='triangle', goalCell=isTriangle?8:9;
    if(model.pieces.some(pc=>pc.goalCell===goalCell) || model.grid.some(row=>row.includes(goalCell))) {
      message('Այս ֆիգուրի նպատակը արդեն օգտագործվում է։','error'); return;
    }
    const taken=new Set(model.pieces.map(pc=>`${pc.x},${pc.y}`));
    const empties=[];
    for(let y=1;y<model.grid.length-1;y++) for(let x=1;x<model.grid[0].length-1;x++) if(model.grid[y][x]===0&&!taken.has(`${x},${y}`)) empties.push({x,y});
    if(empties.length<2){message('Ֆիգուր ավելացնելու համար ազատ վանդակներ չկան։','error');return;}
    pushUndo(); const start=empties[0], goal=empties[empties.length-1];
    model.grid[goal.y][goal.x]=goalCell;
    const idx=model.pieces.length;
    model.pieces.push({id:`piece_${idx+1}`,shape,color:isTriangle?'#a3e635':'#f472b6',glow:isTriangle?'rgba(163,230,53,.5)':'rgba(244,114,182,.5)',goalCell,rule:isTriangle?'perpCW':'perpCCW',x:start.x,y:start.y});
    selectedTool=`piece${idx}`; renderPalette();renderBoard();message('Նոր ֆիգուրը ավելացվեց։ Կարող ես ընտրել նրա գործիքը և տեղափոխել։','success');
  }
  function validate(level=model) {
    const errors=[]; const g=level.grid, rows=g.length, cols=g[0]?.length||0;
    if(rows<5||rows>12||cols<5||cols>12) errors.push('Խաղատախտակը պետք է լինի 5×5-ից 12×12։');
    if(g.some(r=>r.length!==cols)) errors.push('Բոլոր տողերը պետք է ունենան նույն երկարությունը։');
    const count=(n)=>g.flat().filter(v=>v===n).length;
    const pieces=Array.isArray(level.pieces)?level.pieces:[];
    const safe=(p)=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<cols&&p.y<rows&&!([1,5,13,15].includes(g[p.y][p.x]));
    if(pieces.length<2||pieces.length>4) errors.push('Մակարդակը պետք է ունենա 2-ից 4 ֆիգուր։');
    const occupied=new Set();
    for(const pc of pieces) { const key=`${pc.x},${pc.y}`; if(!safe(pc)) errors.push('Ֆիգուրներից մեկի մեկնարկային դիրքը անցանելի չէ։'); if(occupied.has(key)) errors.push('Երկու ֆիգուր չեն կարող սկսել նույն վանդակից։'); occupied.add(key); if(!['square','circle','triangle','triangleAlt'].includes(pc.shape)) errors.push('Ֆիգուրի տեսակը սխալ է։'); if(![2,3,8,9].includes(pc.goalCell)) errors.push('Ֆիգուրի նպատակի տեսակը սխալ է։'); if(!['same','opposite','perpCW','perpCCW'].includes(pc.rule)) errors.push('Ֆիգուրի շարժման կանոնը սխալ է։'); if(count(pc.goalCell)!==1) errors.push(`Ֆիգուրի ${pc.id} նպատակը պետք է լինի ճիշտ մեկ անգամ։`); }
    if(count(6)!==count(7) || count(6)>1) errors.push('Երկկողմանի պորտալների համար տեղադրիր մեկ A և մեկ B։');
    if(count(10)!==count(11) || count(10)>1) errors.push('Միակողմանի պորտալների համար տեղադրիր մեկ մուտք և մեկ ելք։');
    if(count(12)!==count(13) && (count(12)>0||count(13)>0)) errors.push('Բանալին և դուռը պետք է տեղադրվեն զույգով։');
    if(g.some(r=>r.some(v=>!Number.isInteger(v)||v<0||v>15))) errors.push('Հայտնաբերվել է անհայտ սալիկի կոդ։');
    const validGoals=new Set(pieces.map(pc=>pc.goalCell));
    for(const goal of [2,3,8,9]) if(count(goal)>0&&!validGoals.has(goal)) errors.push('Կա նպատակային սալիկ, որին համապատասխան ֆիգուր չկա։');
    return errors;
  }
  function currentData() { const copy=clone(model); copy.par=Math.max(1,Math.min(99,Number($('editorPar').value)||8)); copy.name=($('editorName').value||'Իմ մակարդակը').trim().slice(0,48); return copy; }
  function testEditorLevel() {
    const level=currentData(), errors=validate(level);
    if(errors.length){message('Չի կարելի փորձարկել. '+errors.join(' '),'error');return;}
    model=level; wasTesting=true; closeLevelEditor(); window.startCustomLevel(level);
  }
  function exitCustomTest() { wasTesting=false; if(window.isCustomTesting!==undefined){} $('winScreen').classList.remove('open'); openLevelEditor(); }
  function readSaved() { try { const x=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]'); return Array.isArray(x)?x:[]; } catch { return []; } }
  function writeSaved() { localStorage.setItem(STORAGE_KEY,JSON.stringify(saved)); }
  function saveEditorLevel() {
    const level=currentData(), errors=validate(level);
    if(errors.length){message('Չի պահպանվել. '+errors.join(' '),'error');return;}
    const id=level.id||('custom_'+Date.now()); level.id=id;
    const index=saved.findIndex(x=>x.id===id); if(index>=0)saved[index]=level; else saved.push(level);
    model=level; writeSaved(); renderSaved(); message('Մակարդակը պահպանվեց այս սարքի բրաուզերում։','success');
  }
  function renderSaved() {
    const root=$('savedLevelList'); root.innerHTML='';
    if(!saved.length){root.textContent='Դեռ պահպանված մակարդակներ չկան։';root.style.color='#94a3b8';return;}
    saved.forEach(level=>{ const row=document.createElement('div'); row.className='saved-level-row'; const name=document.createElement('span'); name.textContent=`${level.name||'Մակարդակ'} · ${level.grid[0].length}×${level.grid.length}`; const actions=document.createElement('div');
      const load=document.createElement('button');load.textContent='Բացել';load.onclick=()=>{model=clone(level);undoStack=[];redoStack=[];renderPalette();renderBoard();message('Մակարդակը բացվեց։');};
      const play=document.createElement('button');play.textContent='▶';play.title='Փորձարկել';play.onclick=()=>{model=clone(level);renderBoard();testEditorLevel();};
      const del=document.createElement('button');del.textContent='Ջնջել';del.onclick=()=>{saved=saved.filter(x=>x.id!==level.id);writeSaved();renderSaved();};
      actions.append(load,play,del);row.append(name,actions);root.appendChild(row);
    });
  }
  function downloadJSON(data,filename) { const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}); const url=URL.createObjectURL(blob); const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); }
  function exportEditorLevel() { const level=currentData(),errors=validate(level); if(errors.length){message('Export-ից առաջ ուղղիր սխալները։ '+errors.join(' '),'error');return;} downloadJSON(level,'echo-grid-level.json'); message('JSON ֆայլը պատրաստ է։','success'); }
  function importEditorLevel(event) {
    const file=event.target.files?.[0]; if(!file)return; const reader=new FileReader();
    reader.onload=()=>{try{const data=JSON.parse(reader.result);const errors=validate(data);if(errors.length)throw new Error(errors.join(' '));pushUndo();model=data;renderPalette();renderBoard();message('Մակարդակը ներմուծվեց։','success');}catch(err){message('Ներմուծման սխալ. '+err.message,'error');}finally{event.target.value='';}}; reader.readAsText(file);
  }
  window.openLevelEditor=openLevelEditor; window.closeLevelEditor=closeLevelEditor;
  window.resizeEditorGrid=resizeEditorGrid;window.clearEditorGrid=clearEditorGrid;window.newEditorLevel=newEditorLevel;
  window.editorUndo=editorUndo;window.editorRedo=editorRedo;window.testEditorLevel=testEditorLevel;
  window.addGreenTriangle=()=>addEditorPiece('triangle'); window.addPinkTriangle=()=>addEditorPiece('triangleAlt');
  window.saveEditorLevel=saveEditorLevel;window.exportEditorLevel=exportEditorLevel;window.importEditorLevel=importEditorLevel;
  window.startCustomLevel=(level)=>{ if(typeof window.startCustomLevelFromEngine==='function') window.startCustomLevelFromEngine(level); else message('Խաղային շարժիչը դեռ պատրաստ չէ։','error'); };
  window.exitCustomTest=exitCustomTest;
  saved=readSaved();
  document.addEventListener('keydown',(e)=>{if(isOpen && (e.key==='Escape')){closeLevelEditor();} else if(!isOpen && wasTesting && e.key==='Escape'){exitCustomTest();}});
})();
