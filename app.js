(function(){
"use strict";
var D,PLAN,CAL,META;
function setData(j){D=j;PLAN=j.plan;CAL=j.calendar;META=j.meta;}
function loadInitialData(){
  try{var c=JSON.parse(localStorage.getItem('pai_data_cache')); if(c&&c.plan&&c.calendar&&c.meta) return c;}catch(e){}
  return window.APP_DATA;
}
setData(loadInitialData());
var app = document.getElementById('app');
var DOWS = ['周一','周二','周三','周四','周五','周六']; // Mon..Sat
var CATNAME = {base:'基础课 Attività di Base', char:'特征课 Attività Caratterizzanti',
  affini:'相关与补充 Affini e Integrative', other:'其它活动', final:'毕业论文'};
var YEARNAME = {1:'大一',2:'大二',3:'大三'};
var PASSYEAR = {1:'第一年',2:'第二年',3:'第三年'};
var TODAY = isoToday();

// ---------- state ----------
var KEY='pai_cal_state_v2';
var S = load();
function load(){ try{return JSON.parse(localStorage.getItem('pai_cal_state_v2'))||migrate()}catch(e){return{}} }
function migrate(){ // from v1 (passed:true booleans)
  try{var old=JSON.parse(localStorage.getItem('pai_cal_state_v1'));
    if(old){var p={}; Object.keys(old.passed||{}).forEach(function(k){p[k]=old.passedYear&&old.passedYear[k]||(META.currentYear||2);});
      return {passed:p, notes:old.notes||{}, emails:{}, tt:old.tt};}
  }catch(e){} return {};
}
function save(){ localStorage.setItem(KEY, JSON.stringify(S)); }
S.passed = S.passed||{};   // id -> passYear (1/2/3)
S.notes = S.notes||{};
S.emails = S.emails||{};
S.tt = S.tt||{year:META.currentYear||2, sem:1, week:'all', mine:false};
S.settings = S.settings||{dataUrl:'./data.json', lastSync:null, lastVersion:null};
// normalize any legacy boolean true
Object.keys(S.passed).forEach(function(k){ if(S.passed[k]===true) S.passed[k]=META.currentYear||2; });

// ---------- helpers ----------
function el(tag, cls, html){var e=document.createElement(tag); if(cls)e.className=cls; if(html!=null)e.innerHTML=html; return e;}
function mins(t){var p=t.split(':');return (+p[0])*60+(+p[1]);}
function isoToday(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function inRange(iso,a,b){return iso>=a && iso<=b;}
function clear(){ while(app.firstChild) app.removeChild(app.firstChild); } // robust clear (fixes residual render)

// ================= VIEW: TIMETABLE =================
function viewTimetable(){
  clear();
  app.appendChild(el('div','hint','显示 PAI 本科课表。默认<strong>大二</strong>。必修实心、<strong>选修</strong>（虚线）可在下方勾选加入“我的课表”。<b style="color:#3f6f8f">A 周</b>/<b style="color:#7a5a8f">B 周</b>交替；标 <span class="warn-chip">★ 已按你的说明修正</span> / ⚠ 的为与官方课表不同或待核对处（悬停看说明）。'));
  var c = el('div','controls');
  c.appendChild(segment('学年',[1,2,3].map(function(y){return{v:y,label:YEARNAME[y]}}), S.tt.year, function(v){S.tt.year=v;save();viewTimetable();}));
  c.appendChild(segment('学期',[{v:1,label:'第一学期'},{v:2,label:'第二学期'}], S.tt.sem, function(v){S.tt.sem=v;save();viewTimetable();}));
  c.appendChild(segment('周次',[{v:'all',label:'全部'},{v:'A',label:'A 周'},{v:'B',label:'B 周'}], S.tt.week, function(v){S.tt.week=v;save();viewTimetable();}));
  var sw=el('label','switch'); var cb=el('input'); cb.type='checkbox'; cb.checked=!!S.tt.mine;
  cb.onchange=function(){S.tt.mine=cb.checked;save();viewTimetable();};
  sw.appendChild(cb); sw.appendChild(document.createTextNode('只看我的课表（含已选选修）'));
  c.appendChild(sw);
  app.appendChild(c);

  var items=[];
  PLAN.forEach(function(p){
    if(p.year!==S.tt.year || !p.sessions.length) return;
    var isEl = !!p.group;
    var chosen = isEl ? (S['grp_'+p.group]===p.id) : true;
    if(S.tt.mine && isEl && !chosen) return;
    p.sessions.forEach(function(ss){
      if(ss.semesters.indexOf(S.tt.sem)<0) return;
      if(S.tt.week!=='all' && ss.week!=='AB' && ss.week!==S.tt.week) return;
      items.push({p:p, s:ss, isEl:isEl});
    });
  });

  var card=el('div','card');
  if(!items.length){ card.appendChild(el('p','catnote','该学年/学期/周次下没有课次。试试切换学期或周次，或关闭“只看我的课表”。')); }
  else { card.appendChild(buildGrid(items)); card.appendChild(legendTT()); }
  app.appendChild(card);

  var groups=groupMap(S.tt.year);
  if(Object.keys(groups).length){
    var ec=el('div','card');
    ec.appendChild(el('div','sechead','<h2>选修选择</h2><span class="pill">'+YEARNAME[S.tt.year]+'</span>'));
    ec.appendChild(el('p','catnote','按学院学习计划，这一学年需在下列各组里各选一门；选择后计入“我的课表”和学分计划。'));
    Object.keys(groups).forEach(function(g){
      var box=el('div','elgroup'); box.appendChild(el('h4',null,groupTitle(g)));
      groups[g].forEach(function(p){
        var o=el('div','opt'); var r=el('input'); r.type='radio'; r.name='grp_'+g; r.id='r_'+p.id; r.checked=(S['grp_'+g]===p.id);
        r.onchange=function(){S['grp_'+g]=p.id;save();viewTimetable();};
        var lab=el('label'); lab.htmlFor='r_'+p.id;
        lab.innerHTML='<b>'+p.zh+'</b> <span style="color:#8a7f72">'+p.it+'</span> · '+p.cfa+' CFA'+(p.corrected?' <span class="warn-chip">★ 已修正</span>':(p.uncertain?' <span class="warn-chip">⚠ 待核对</span>':''));
        o.appendChild(r); o.appendChild(lab); box.appendChild(o);
      });
      ec.appendChild(box);
    });
    app.appendChild(ec);
  }
}
function groupMap(year){var m={}; PLAN.forEach(function(p){ if(p.group && p.year===year){(m[p.group]=m[p.group]||[]).push(p);} }); return m;}
function groupTitle(g){var req=META.groupReq[g]||0;
  return ({'1A1':'基础选修组 1A1（'+req+' CFA，任选一门）','2A2':'特征选修组 2A2（'+req+' CFA，任选一门）','3A1':'相关选修组 3A1（'+req+' CFA，任选一门）'})[g]||g;}

function buildGrid(items){
  var START=8*60+30, END=18*60+30;
  var wrap=el('div','ttwrap'); var grid=el('div','grid');
  grid.appendChild(el('div','ghead','时间'));
  DOWS.forEach(function(d){grid.appendChild(el('div','ghead',d));});
  var tcol=el('div','gcol gtime'); tcol.style.borderLeft='0';
  for(var h=8;h<18;h++) tcol.appendChild(el('div','tlabel',(h<10?'0':'')+h+':30'));
  grid.appendChild(tcol);
  var cols=[];
  for(var i=0;i<6;i++){var col=el('div','gcol'); col.style.height=(END-START)+'px'; cols.push(col); grid.appendChild(col);}
  cols.forEach(function(col){ for(var h=9;h<=18;h++){var line=el('div','gcell'); line.style.top=((h*60)-START)+'px'; line.style.borderTop='1px solid #f0ece3'; line.style.height='0'; col.appendChild(line);} });
  items.forEach(function(it){
    var s=it.s, day=s.day; if(day<0||day>5) return;
    var top=Math.max(0,mins(s.start)-START), bot=Math.min(END-START,mins(s.end)-START);
    var b=el('div','block '+s.week+(it.isEl?' elective':'')+((it.p.corrected||it.p.uncertain)?' warn':''));
    b.style.top=top+'px'; b.style.height=Math.max(26,(bot-top))+'px';
    var badge=(s.week!=='AB'?'<span class="badge">'+s.week+'周</span>':'')+(it.isEl?'<span class="badge">选修</span>':'');
    b.innerHTML='<div class="bt">'+it.p.zh+badge+'</div><div class="bm">'+s.start+'–'+s.end+(s.room?' · '+s.room:'')+(it.p.teacher?' · '+it.p.teacher:'')+'</div>';
    b.title=it.p.it+(it.p.note?'\n'+(it.p.corrected?'★ ':'⚠ ')+it.p.note:'');
    cols[day].appendChild(b);
  });
  wrap.appendChild(grid); return wrap;
}
function legendTT(){var l=el('div','legend');
  l.innerHTML='<span><i class="sw" style="background:#3f6f8f"></i>A 周课</span><span><i class="sw" style="background:#7a5a8f"></i>B 周课</span><span><i class="sw" style="background:#6b6257"></i>每周都有(AB)</span><span>★ 已按你的说明修正</span><span style="color:#8a7f72">悬停色块看原意语课名/说明</span>';
  return l;}

// ================= VIEW: CREDITS (by pass-year) =================
function cfaPassed(){
  var total=0, byYear={1:0,2:0,3:0}, groupPassed={};
  PLAN.forEach(function(p){
    var py=S.passed[p.id]; if(!py) return;
    if(p.group){ if(!groupPassed[p.group]){groupPassed[p.group]=true; var add=Math.min(p.cfa,META.groupReq[p.group]); total+=add; byYear[py]=(byYear[py]||0)+add;} }
    else { total+=p.cfa; byYear[py]=(byYear[py]||0)+p.cfa; }
  });
  return {total:total, byYear:byYear};
}
function viewCredits(){
  clear();
  var agg=cfaPassed();
  var sum=el('div','card');
  sum.appendChild(el('div','sechead','<h2>学分总览 · 按实际通过学年统计</h2><span class="pill">PAI 三年制 · 共 '+META.totalCFA+' CFA</span>'));
  sum.appendChild(el('p','catnote','勾选“已过”后，请在该科右侧选择<strong>你是第几学年通过的</strong>；系统据此按学年汇总，方便你核对每年进度与奖学金申请条件（具体学分门槛以学院通知为准）。'));
  var g=el('div','summary');
  g.appendChild(stat(agg.total,'已获学分 CFA（合计）'));
  g.appendChild(stat(agg.byYear[1]||0,'第一年 获得'));
  g.appendChild(stat(agg.byYear[2]||0,'第二年 获得'));
  g.appendChild(stat(agg.byYear[3]||0,'第三年 获得'));
  g.appendChild(stat(META.totalCFA-agg.total,'剩余 CFA'));
  sum.appendChild(g);
  var bar=el('div','bar'); bar.appendChild(el('i')); bar.firstChild.style.width=Math.round(agg.total/META.totalCFA*100)+'%'; sum.appendChild(bar);
  sum.appendChild(el('p','catnote','总进度 '+Math.round(agg.total/META.totalCFA*100)+'%（'+agg.total+' / '+META.totalCFA+' CFA）。数据仅存于本机。'));
  var rb=el('button','btn-reset','清空我的勾选与备注'); rb.style.marginTop='8px';
  rb.onclick=function(){ if(confirm('确定清空所有“已过”、通过学年与备注？')){S.passed={};S.notes={};save();viewCredits();} };
  sum.appendChild(rb);
  app.appendChild(sum);

  ['base','char','affini','other','final'].forEach(function(cat){
    var subs=PLAN.filter(function(p){return p.cat===cat;});
    if(!subs.length) return;
    var card=el('div','card catblock');
    card.appendChild(el('div','sechead','<h2>'+CATNAME[cat]+'</h2>'));
    subs.filter(function(p){return !p.group;}).forEach(function(p){ card.appendChild(subjRow(p)); });
    var gs={}; subs.filter(function(p){return p.group;}).forEach(function(p){(gs[p.group]=gs[p.group]||[]).push(p);});
    Object.keys(gs).forEach(function(gr){ var box=el('div','elgroup'); box.appendChild(el('h4',null,groupTitle(gr)));
      gs[gr].forEach(function(p){ box.appendChild(subjRow(p,true)); }); card.appendChild(box); });
    app.appendChild(card);
  });
}
function stat(n,l){var s=el('div','stat'); s.appendChild(el('div','n',n)); s.appendChild(el('div','l',l)); return s;}
function subjRow(p){
  var passed=!!S.passed[p.id];
  var row=el('div','subj'+(passed?' passed':''));
  var chk=el('input','chk'); chk.type='checkbox'; chk.checked=passed; chk.title='标记为已过';
  chk.onchange=function(){ if(chk.checked)S.passed[p.id]=S.passed[p.id]||(META.currentYear||2); else delete S.passed[p.id]; save(); viewCredits(); };
  var mid=el('div');
  mid.appendChild(el('div','name', p.zh + (p.code?' <span style="color:#b8893b;font-weight:600;font-size:11px">'+p.code+'</span>':'')));
  var meta=el('div','meta');
  meta.innerHTML='<span style="color:#8a7f72">'+p.it+'</span><span class="ybadge">课程属 '+YEARNAME[p.year]+'</span>'
    +(p.group?'<span class="grp">'+p.group+' 选修</span>':'')+(p.teacher?'<span>教师 '+p.teacher+'</span>':'')
    +(p.corrected?'<span class="warn-chip">★ '+(p.note||'已修正')+'</span>':(p.uncertain?'<span class="warn-chip">⚠ '+(p.note||'待核对')+'</span>':''));
  mid.appendChild(meta);
  var note=el('div','note'); var ni=el('input'); ni.type='text'; ni.placeholder='备注（成绩、日期、想法…）';
  ni.value=S.notes[p.id]||''; ni.oninput=function(){S.notes[p.id]=ni.value;save();};
  note.appendChild(ni); mid.appendChild(note);
  var right=el('div'); right.style.textAlign='right';
  right.appendChild(el('div','cfa',p.cfa+' CFA'));
  if(passed){
    var sel=el('select','passyr-sel');
    [1,2,3].forEach(function(y){var o=el('option',null,PASSYEAR[y]+'通过'); o.value=y; if(S.passed[p.id]==y)o.selected=true; sel.appendChild(o);});
    sel.onchange=function(){S.passed[p.id]=+sel.value;save();viewCredits();};
    right.appendChild(sel);
  }
  row.appendChild(chk); row.appendChild(mid); row.appendChild(right);
  return row;
}

// ================= VIEW: TEACHER CONTACTS =================
function viewContacts(){
  clear();
  app.appendChild(el('div','hint','授课老师联系方式，按课程所属学年分组。邮箱于 2026-12-11 从学院官网 <code>albertina-academy.it</code> 各老师页面<strong>逐一核实</strong>（非推测格式），标 <span class="warn-chip">✓ 官网核实</span>。你也可以直接编辑覆盖，改动存本机。“待公布(Docente da nominare)”的课暂无邮箱。'));
  [1,2,3].forEach(function(y){
    var subs=PLAN.filter(function(p){return p.year===y && p.teacher;});
    if(!subs.length) return;
    var card=el('div','card');
    card.appendChild(el('div','sechead','<h2>'+YEARNAME[y]+' 课程老师</h2><span class="pill">'+subs.length+' 门</span>'));
    subs.forEach(function(p){
      var tbn=(p.teacher||'').toLowerCase().indexOf('nominare')>=0;
      var override=S.emails[p.id];
      var val=(override!==undefined && override!=='')?override:(p.email||'');
      var verified=!!p.email && (override===undefined||override==='');
      var r=el('div','contact');
      var info=el('div');
      info.appendChild(el('div','name',p.zh+(p.group?' <span class="grp">'+p.group+' 选修</span>':'')+(verified?' <span class="warn-chip" style="background:var(--okbg);color:var(--ok);border-color:#bcd9c3">✓ 官网核实</span>':'')));
      info.appendChild(el('div','meta','<span style="color:#8a7f72">'+p.it+'</span>'));
      info.appendChild(el('div','teacher-line', tbn?'授课老师：<span style="color:#b8893b">待学院公布</span>':'授课老师：<strong>'+p.teacher+'</strong>'));
      var em=el('div','email-row');
      var inp=el('input'); inp.type='email'; inp.placeholder=tbn?'老师待公布，暂无邮箱':'邮箱（可编辑覆盖）';
      inp.value=val; inp.oninput=function(){S.emails[p.id]=inp.value;save();};
      var copy=el('button','btn-reset'); copy.textContent='复制'; copy.style.whiteSpace='nowrap';
      copy.onclick=function(){ if(inp.value){ try{navigator.clipboard.writeText(inp.value);copy.textContent='已复制';setTimeout(function(){copy.textContent='复制';},1200);}catch(e){} } };
      em.appendChild(el('span','email-label','✉')); em.appendChild(inp); if(!tbn)em.appendChild(copy);
      info.appendChild(em);
      r.appendChild(info); card.appendChild(r);
    });
    app.appendChild(card);
  });
}

// ================= VIEW: CALENDAR =================
function dayType(iso, dow){
  for(var i=0;i<CAL.holidays.length;i++){var h=CAL.holidays[i]; if(inRange(iso,h.start,h.end)) return {cls:'d-holi',lab:'假',title:h.zh};}
  for(var j=0;j<CAL.weeks.length;j++){var w=CAL.weeks[j]; if(inRange(iso,w.start,w.end)){
    if(w.type==='exam') return {cls:'d-exam',lab:'考',title:w.label};
    if(w.type==='exam-prep') return {cls:'d-prep',lab:'备',title:w.label};
    if(w.type==='presentation') return {cls:'d-pres',lab:'',title:w.label};
    if(w.type==='lesson'){ if(dow>=1&&dow<=6) return {cls:'d-lesson'+w.ab,lab:w.ab,title:w.label+' · '+w.ab+'周'}; return null; }
  }}
  return null;
}
function viewCalendar(){
  clear();
  app.appendChild(el('div','hint','按学院官方校历显示 2026/27 学年。<b style="color:#3f6f8f">A 周</b>/<b style="color:#7a5a8f">B 周</b>交替；<b style="color:#c7703b">备考期</b>、<b style="color:#9c3d2e">考试季</b>、<b style="color:#4c8a5a">假期</b>均已标注。今天是 '+TODAY+'。'));
  var card=el('div','card'); card.appendChild(legendCal());
  var months=el('div','months');
  [[2026,10],[2026,11],[2026,12],[2027,1],[2027,2],[2027,3],[2027,4],[2027,5],[2027,6],[2027,7]].forEach(function(ym){ months.appendChild(monthBlock(ym[0],ym[1])); });
  card.appendChild(months); app.appendChild(card);
  var ec=el('div','card');
  ec.appendChild(el('div','sechead','<h2>考试季安排</h2><span class="pill">Sessioni d\'esame</span>'));
  var t=el('table','exam'); t.innerHTML='<tr><th>考试季</th><th>考试 Esami</th><th>毕业考 Diploma</th><th>入学考 Ammissione</th></tr>';
  CAL.examSessions.forEach(function(s){var tr=el('tr'); tr.innerHTML='<td>'+s.zh+'</td><td>'+s.esami+'</td><td>'+s.diploma+'</td><td>'+s.ammissione+'</td>'; t.appendChild(tr);});
  ec.appendChild(t); ec.appendChild(el('p','catnote','来源：calendario-2026-27.pdf 第 2 页。标“待定”者官方尚未公布具体日期。'));
  app.appendChild(ec);
}
function monthBlock(y,m){
  var mb=el('div','month'); mb.appendChild(el('h3',null, y+' 年 '+m+' 月'));
  var g=el('div','mgrid'); ['一','二','三','四','五','六','日'].forEach(function(d){g.appendChild(el('div','dow',d));});
  var startDow=(new Date(y,m-1,1).getDay()+6)%7;
  for(var i=0;i<startDow;i++) g.appendChild(el('div','day empty'));
  var dim=new Date(y,m,0).getDate();
  for(var d=1;d<=dim;d++){
    var iso=y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
    var info=dayType(iso,new Date(y,m-1,d).getDay());
    var cell=el('div','day'+(info?' '+info.cls:'')+(iso===TODAY?' today':''));
    cell.innerHTML='<span class="dn">'+d+'</span>'+(info&&info.lab?'<small>'+info.lab+'</small>':'');
    if(info&&info.title) cell.title=info.title; g.appendChild(cell);
  }
  mb.appendChild(g); return mb;
}
function legendCal(){var l=el('div','legend'); l.style.marginBottom='10px';
  l.innerHTML='<span><i class="sw" style="background:#e3edf3;border:1px solid #c5dae6"></i>A 周教学</span><span><i class="sw" style="background:#efe8f3;border:1px solid #dccce6"></i>B 周教学</span><span><i class="sw" style="background:#fbeee0;border:1px solid #f0d6b8"></i>备考期</span><span><i class="sw" style="background:#f6e1dd;border:1px solid #eec3ba"></i>考试季</span><span><i class="sw" style="background:#e5f1e8;border:1px solid #c6e2cd"></i>假期</span><span><i class="sw" style="background:#eceef0;border:1px solid #d8dbdf"></i>介绍周</span>';
  return l;}

// ---------- controls ----------
function segment(label, opts, cur, cb){
  var w=el('div','ctl'); if(label)w.appendChild(el('span',null,label));
  var seg=el('div','seg');
  opts.forEach(function(o){ var b=el('button',o.v===cur?'on':null,o.label); b.onclick=function(){cb(o.v);}; seg.appendChild(b); });
  w.appendChild(seg); return w;
}

// ================= VIEW: SETTINGS =================
function fmtTime(ts){ if(!ts)return '从未'; var d=new Date(ts); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); }
function viewSettings(){
  clear();
  app.appendChild(el('div','hint','这是一个可安装的离线应用（PWA）：添加到主屏后有图标、可全屏、断网也能用。数据<strong>本地优先</strong>——先用本机缓存，联网时自动检查并拉取最新数据；你的勾选/备注/邮箱始终存在本机，更新数据时<strong>不会被覆盖</strong>。'));

  // data source
  var c1=el('div','card');
  c1.appendChild(el('div','sechead','<h2>数据更新</h2><span class="pill">本地优先</span>'));
  var cur = (localStorage.getItem('pai_data_cache')?'本机缓存':'内置数据');
  c1.appendChild(el('p','catnote','当前数据版本：<strong>'+(META.generated||'—')+'</strong>（来源：'+cur+'）。上次检查更新：<strong>'+fmtTime(S.settings.lastSync)+'</strong>。'+(S.settings.lastVersion?'已同步版本：'+S.settings.lastVersion:'')));
  var urlRow=el('div','email-row'); urlRow.style.maxWidth='560px';
  urlRow.appendChild(el('span','email-label','🔗'));
  var ui=el('input'); ui.type='url'; ui.placeholder='数据文件地址，如 https://你的名字.github.io/xueye/data.json'; ui.value=S.settings.dataUrl||'./data.json';
  ui.oninput=function(){S.settings.dataUrl=ui.value;save();};
  urlRow.appendChild(ui);
  c1.appendChild(el('p','catnote','数据文件地址（默认同目录下 <code>data.json</code>，一般不用改；若把数据单独放别处可改这里）：'));
  c1.appendChild(urlRow);
  var btnRow=el('div','row'); btnRow.style.marginTop='12px';
  var sync=el('button','btn-primary','立即检查更新'); sync.onclick=function(){maybeSync(true);};
  var reset=el('button','btn-reset','清除数据缓存（恢复内置）'); reset.onclick=function(){ if(confirm('清除已缓存的数据，恢复到应用内置版本？你的勾选/备注不受影响。')){localStorage.removeItem('pai_data_cache');setData(window.APP_DATA);S.settings.lastSync=null;S.settings.lastVersion=null;save();toast('已恢复内置数据');render('settings');} };
  btnRow.appendChild(sync); btnRow.appendChild(reset);
  c1.appendChild(btnRow);
  app.appendChild(c1);

  // install help
  var c2=el('div','card');
  c2.appendChild(el('div','sechead','<h2>安装到手机/电脑</h2>'));
  c2.appendChild(el('div',null,'<p style="font-size:13px;margin-bottom:8px"><strong>iPhone / iPad（Safari）：</strong>打开网址 → 点底部“分享”⬆️ → “添加到主屏幕” → 完成。之后像 App 一样从主屏打开，可全屏、离线用。</p>'
    +'<p style="font-size:13px;margin-bottom:8px"><strong>Android（Chrome）：</strong>打开网址 → 右上 ⋮ → “安装应用／添加到主屏幕”。</p>'
    +'<p style="font-size:13px"><strong>电脑（Chrome/Edge）：</strong>地址栏右侧的“安装”图标 ⊕ → 安装。</p>'));
  c2.appendChild(el('p','catnote','注意：安装与离线功能需要用网址（https）打开；直接双击本地 html 文件只能预览、不能安装。发布方法见随附的《发布与安装说明》。'));
  app.appendChild(c2);

  // data mgmt
  var c3=el('div','card');
  c3.appendChild(el('div','sechead','<h2>我的数据</h2>'));
  c3.appendChild(el('p','catnote','勾选、备注、老师邮箱、选修选择都只存在这台设备的浏览器里，不会上传。换设备或清理浏览器会清空。'));
  var exp=el('button','btn-reset','导出我的勾选/备注为文件');
  exp.onclick=function(){ var blob=new Blob([JSON.stringify({passed:S.passed,notes:S.notes,emails:S.emails,grp:pickGrp()},null,2)],{type:'application/json'}); var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='我的学业日历-个人数据.json'; a.click(); };
  c3.appendChild(exp);
  app.appendChild(c3);
}
function pickGrp(){var o={};Object.keys(S).forEach(function(k){if(k.indexOf('grp_')===0)o[k]=S[k];});return o;}

// ---------- toast & remote sync ----------
var _toastT;
function toast(msg){ var t=document.getElementById('toast'); if(!t)return; t.textContent=msg; t.hidden=false; clearTimeout(_toastT); _toastT=setTimeout(function(){t.hidden=true;},2600); }
function maybeSync(manual){
  var url=(S.settings&&S.settings.dataUrl)||'./data.json';
  if(!url){ if(manual)toast('未设置数据地址'); return; }
  if(!navigator.onLine){ if(manual)toast('当前离线，使用本机缓存数据'); return; }
  if(manual)toast('正在检查更新…');
  fetch(url,{cache:'no-store'}).then(function(r){ if(!r.ok)throw new Error('HTTP '+r.status); return r.json(); }).then(function(j){
    if(!(j&&j.plan&&j.calendar&&j.meta)) throw new Error('数据格式不对');
    var changed = !S.settings.lastVersion || S.settings.lastVersion!==(j.meta&&j.meta.generated) || !localStorage.getItem('pai_data_cache');
    localStorage.setItem('pai_data_cache', JSON.stringify(j));
    setData(j); S.settings.lastSync=Date.now(); S.settings.lastVersion=j.meta&&j.meta.generated; save();
    render(currentView);
    if(manual) toast(changed?'已更新到最新数据（'+(j.meta.generated||'')+'）':'已是最新（'+(j.meta.generated||'')+'）');
    else if(changed) toast('数据已更新到最新版');
  }).catch(function(e){ if(manual)toast('更新失败：'+e.message+'（继续用本机数据）'); });
}

// ---------- router ----------
var VIEWS={timetable:viewTimetable,credits:viewCredits,contacts:viewContacts,calendar:viewCalendar,settings:viewSettings};
var currentView='timetable';
function render(v){
  currentView=v;
  document.querySelectorAll('.tab').forEach(function(t){t.classList.toggle('active',t.dataset.view===v);});
  (VIEWS[v]||viewTimetable)();
  window.scrollTo(0,0);
}
document.querySelectorAll('.tab').forEach(function(t){ t.onclick=function(){render(t.dataset.view);}; });
render('timetable');
// 启动后静默检查更新（联网时）
setTimeout(function(){ maybeSync(false); }, 800);
window.addEventListener('online', function(){ maybeSync(false); });
})();
