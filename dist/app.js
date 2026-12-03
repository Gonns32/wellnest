import {defaults,categories,workouts,metrics,dateKey,dateFrom,shift,suggestion,emptyDay,seed,starterSteps} from './data.js';
import {glucoseContexts,contextLabel,glucoseForDisplay,isLowGlucose,glucoseCsv} from './diabetes.js';
import {icons} from './icons.js';

const storageKey = 'wellnest.v1';
const $ = (selector) => document.querySelector(selector);
const view = $('#view');
const dialog = $('#dialog');
const tabs = [['today','Home','house'],['meals','Meals','utensils'],['fitness','Fitness','dumbbell'],['health','Health','heart-pulse'],['progress','Progress','activity'],['settings','Settings','bell']];
const weekday = new Intl.DateTimeFormat(undefined,{weekday:'short'});
const fullDate = new Intl.DateTimeFormat(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const carbNames = ['Breakfast','Lunch','Dinner','Snack'];
let mealTab='plan', mealQuery='', setupStep=0, setupDraft;
const reminderTypes = {workout:'Workout',water:'Water break',meal:'Meal',glucose:'Glucose check'};
const nutrientKeys = ['calories','protein','carbs','fats'];
const fmt = new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
const longDate = new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'});
const shortDate = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'});
const esc = (value) => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const icon = (name) => icons[name] || '';
const tile = (name,tone='') => `<span class="tile ${tone}">${icon(name)}</span>`;
const n = (number) => fmt.format(number);
const percent = (value, goal) => Math.max(0,Math.min(100, Math.round(value/goal*100)));
const bar = (value, goal, label, color) => `<div class="track" role="progressbar" aria-label="${label}" aria-valuenow="${percent(value,goal)}" style="--fill:${color}"><i style="width:${percent(value,goal)}%"></i></div>`;
let state;
try { state = JSON.parse(localStorage.getItem(storageKey)); } catch {}
state ||= seed();
let selected = dateKey();
let lastToday = selected;
let currentTab = '';
let toastTimer;
let audio;
let readyWorker;
let activeAlerts = [];
let deferredInstallPrompt;

function save() {
  try { localStorage.setItem(storageKey,JSON.stringify(state)); }
  catch { toast('Storage is unavailable. Changes are saved for this session only.'); }
}
function day(create=false) {
  return state.days[selected] ?? (create ? (state.days[selected]=emptyDay()) : emptyDay());
}
function toast(message) {
  const target = $('#toast');
  target.textContent=message;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>target.textContent='',2800);
}
function button(action,label,style='secondary',extra='') {
  return `<button type="button" class="${style}" data-action="${action}" ${extra}>${label}</button>`;
}
function summary(day) {
  return Object.fromEntries(nutrientKeys.map(key=>[key,day.meals.reduce((sum,meal)=>sum+meal[key],0)]));
}
function activeMinutes(day) {
  return workouts.reduce((sum,[id,,,,duration])=>sum+(day.workouts.includes(id)?duration:0),0);
}
function pageHeading(title, subtitle='', action='') {
  return `<div class="page-heading"><div><h1>${title}</h1>${subtitle?`<p>${subtitle}</p>`:''}</div>${action}</div>`;
}
function weekStrip() {
  const monday=shift(selected,-((dateFrom(selected).getDay()+6)%7));
  return `<div class="view-date"><button type="button" class="date-button" id="date-label" data-action="date">${selected===dateKey()?'Today · ':''}${fullDate.format(dateFrom(selected))}</button><div class="week-strip" aria-label="Choose a day">
    ${Array.from({length:7},(_,i)=>{
      const date=shift(monday,i), local=dateFrom(date);
      return `<button type="button" class="week-day" data-action="pick-day" data-date="${date}" aria-label="${longDate.format(local)}" aria-pressed="${date===selected}" ${date>dateKey()?'disabled':''}><span>${weekday.format(local).slice(0,1)}</span><b>${local.getDate()}</b></button>`;
    }).join('')}</div></div>`;
}
function dial(progress,color,label) {
  return `<svg viewBox="0 0 94 94" role="img" aria-label="${label}"><circle cx="47" cy="47" r="39" fill="none" stroke="#e4e4df" stroke-width="7"/><circle cx="47" cy="47" r="39" pathLength="100" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${progress} 100" opacity="${progress?1:0}"/></svg>`;
}
function todayPage() {
  const data=day(), totals=summary(data), targets=state.targets;
  const active=activeMinutes(data), progress=percent(totals.calories,targets.calories);
  const difference=targets.calories-totals.calories;
  const weight=Array.from({length:7},(_,i)=>state.days[shift(selected,-i)]?.health?.weight).find(Number.isFinite);
  const glucose=[...(data.glucose??[])].sort((a,b)=>b.time.localeCompare(a.time))[0];
  const habits=[['water',`Drink ${n(targets.water/1000)} L of water`],['stretch','Take a stretch break'],['steps',`Aim for ${n(targets.steps)} steps`],['sugar','Choose water for everyday hydration'],['late','Avoid heavy meals close to bedtime'],['sit','Break up long periods of sitting']];
  const habitRows=items=>items.map(([key,label])=>`<label class="habit"><input type="checkbox" data-habit="${key}" ${data.habits[key]?'checked':''}><span>${label}</span></label>`).join('');
  return `${pageHeading(`Magandang araw, ${esc(targets.name)}`,'',button('quick-add','+ Add food','primary desktop-add'))}
  ${weekStrip()}
  <section class="nutrition-grid" aria-label="Daily nutrition">
    <a class="card calorie-card" href="#progress"><div><span class="subtext">Calories ${difference<0?'over':'left'}</span><strong class="calorie-value">${n(Math.abs(difference))}</strong><span class="subtext">${n(totals.calories)} / ${n(targets.calories)} kcal eaten</span></div><div class="calorie-ring">${dial(progress,'#171717',`${progress}% of calorie goal`)}<span aria-hidden="true"><strong>${progress}%</strong><small>eaten</small></span></div></a>
    ${[['protein','Protein','#f16e61'],['carbs','Carbs','#e49a29'],['fats','Fat','#6691f0']].map(([key,label,color])=>`<div class="card macro-card"><div class="macro-dial">${dial(percent(totals[key],targets[key]),color,`${label} goal progress`)}</div><strong>${n(Math.abs(targets[key]-totals[key]))}<sup> g</sup></strong><span class="subtext">${label} ${totals[key]>targets[key]?'over':'left'}</span></div>`).join('')}
  </section>
  <section class="summary-grid" aria-label="Daily stats">
    <div class="card summary-card"><div class="summary-label">Water ${icon('droplet')}</div><strong>${n(data.water)} <small>ml</small></strong><span class="subtext">of ${n(targets.water)} ml</span><div class="summary-actions">${button('water','+250 ml','mini')}${data.water?button('unwater','Undo','text-button','aria-label="Remove 250 ml"'):''}</div></div>
    <a class="card summary-card" href="#fitness"><div class="summary-label">Active minutes ${icon('zap')}</div><strong>${active} <small>min</small></strong><span class="subtext">of ${n(targets.active)} min</span></a>
    <a class="card summary-card latest-weight" href="#health"><div class="summary-label">Latest weight ${icon('scale')}</div><strong>${weight===undefined?'—':n(weight)} <small>kg</small></strong><span class="subtext">Past 7 days</span></a>
  </section>
  <section class="card glucose-summary"><div><h2>Blood glucose</h2><p class="subtext">${glucose?esc(glucoseForDisplay(glucose,state.glucoseUnit??glucose.unit)+' '+(state.glucoseUnit??glucose.unit)+' · '+glucose.time+' · '+contextLabel(glucose.context)):'No readings logged for this day'}</p></div>${button('glucose','Log reading','primary')}</section>
  <section aria-labelledby="menu-heading"><div class="section-title"><h2 id="menu-heading">Today’s menu</h2><a href="#meals" class="text-button">View all</a></div>
  <div class="home-menu">${categories.map((category,index)=>mealCard(index,false)).join('')}</div></section>
  <div class="plan-links">
    ${button('starter',`<strong>7-day starter</strong><small>${state.program?`${state.program.done.length} of 7 steps complete`:'Build one habit at a time'}</small>`,'plan-card')}
    ${button('streak','<strong>Logging streak</strong><small>See your recent days</small>','plan-card')}
    ${state.profile?'':button('setup','<strong>Set up my plan</strong><small>Choose your goals</small>','plan-card')}
  </div>
  <details class="card checklist"><summary>Daily checklist</summary><div class="habit-head">What to Do Today</div>${habitRows(habits.slice(0,3))}<div class="habit-head avoid">What to Avoid Today</div>${habitRows(habits.slice(3))}</details>`;
}
function mealEntry(meal) {
  return `<button type="button" class="meal-entry" data-action="edit-food" data-id="${esc(meal.id)}">
    ${tile(categories[meal.category][1])}<span><strong>${esc(meal.name)}</strong><small>${n(meal.calories)} kcal · ${n(meal.carbs)} g total carbs${meal.time?` · ${esc(meal.time)}`:''}</small></span><span class="edit-label">Edit</span>
  </button>`;
}
const foodPhotos = {'Tortang talong':0,'Ginisang monggo at malunggay':1,'Paksiw na tilapia':2,'Singkamas with calamansi':3};
function mealPhoto(meal,index) {
  const photo=foodPhotos[meal.name];
  return photo===undefined
    ? `<span class="food-art food-fallback" aria-hidden="true">${icon(categories[index][1])}</span>`
    : `<span class="food-art food-photo photo-${photo}" role="img" aria-label="${esc(meal.name)} serving illustration"></span>`;
}
function mealCard(index,detail=true) {
  const data=day(), [label]=categories[index];
  const meal=suggestion(selected,index,data.swaps[index]);
  const logged=data.meals.find(item=>item.id===`meal-${index}`);
  const checked=(logged?.planName??logged?.name)===meal.name;
  const liked=(state.favorites??[]).includes(meal.name);
  return `<article class="card meal-card">
    ${mealPhoto(meal,index)}
    <div class="meal-body"><div class="meal-eyebrow">${label}</div><h3>${esc(meal.name)}</h3>
    <p class="subtext">${n(meal.calories)} kcal · ${n(meal.carbs)} g total carbs · ${meal.prep} min</p>
    ${detail?`<p class="meal-note">${esc(meal.note)}</p>`:''}
    <div class="meal-buttons">
      ${detail?button('swap','Swap','secondary',`data-index="${index}" ${checked?'disabled':''}`):''}
      ${button('review-meal',checked?'✓ Logged':'Log meal',checked?'secondary':'primary',`data-index="${index}"`)}
      ${detail?button('favorite',icon('heart-pulse'),'icon-button',`data-index="${index}" aria-label="Favorite ${esc(meal.name)}" aria-pressed="${liked}"`):''}
    </div></div></article>`;
}
function mealsPage() {
  const data=day();
  let body;
  if(mealTab==='history'){
    const entries=data.meals.filter(meal=>meal.name.toLowerCase().includes(mealQuery.toLowerCase()));
    body=`<div class="stack">${entries.length?entries.map(mealEntry).join(''):'<p class="card muted">No food entries found for this day.</p>'}</div>`;
  } else if(mealTab==='favorites'){
    const favorites=categories.flatMap(([label,,,recipes],index)=>recipes.filter(([name])=>(state.favorites??[]).includes(name)&&name.toLowerCase().includes(mealQuery.toLowerCase())).map(([name,prep,calories,protein,carbs,fats,note])=>({name,prep,calories,protein,carbs,fats,note,index,label})));
    body=`<div class="meal-grid">${favorites.map(meal=>`<article class="card meal-card">${mealPhoto(meal,meal.index)}<div class="meal-body"><div class="meal-eyebrow">${meal.label}</div><h3>${esc(meal.name)}</h3><p class="subtext">${meal.calories} kcal · ${meal.carbs} g total carbs</p>${button('favorite-log','Log meal','primary',`data-index="${meal.index}" data-name="${esc(meal.name)}"`)}</div></article>`).join('')||'<p class="card muted">No favorites found.</p>'}</div>`;
  } else {
    const matches=categories.map((_,index)=>index).filter(index=>suggestion(selected,index,data.swaps[index]).name.toLowerCase().includes(mealQuery.toLowerCase()));
    body=`<div class="meal-grid">${matches.map(index=>mealCard(index)).join('')||'<p class="card muted">No suggestions match that search.</p>'}</div>`;
  }
  return `${pageHeading('Meals','Affordable Filipino meals with estimated total carbs.',button('quick-add','+ Add food','primary desktop-add'))}
    <div class="meal-toolbar"><div class="pills" aria-label="Meal lists">${[['plan','For you'],['favorites','Favorites'],['history','History']].map(([key,label])=>button('meal-tab',label,'pill',`data-key="${key}" aria-pressed="${mealTab===key}"`)).join('')}</div>
    ${form('meal-search',field('search','Search meals',{type:'search',value:mealQuery,required:false,placeholder:'Search meals'}),'Search')}</div>
    ${mealTab==='history'?weekStrip():''}${body}
    <details class="card meal-guide"><summary>Planning meals with diabetes</summary><p>For a balanced plate, try half non-starchy vegetables, a quarter protein, and a quarter carb foods like rice. Count the total carbs in the portion you actually eat. Use any meal targets you’ve agreed on with your care team.</p><p><a href="https://www.cdc.gov/diabetes/healthy-eating/diabetes-meal-planning.html" target="_blank" rel="noopener">CDC meal planning guide</a></p></details>`;
}
function fitnessPage() {
  const data=day(), minutes=activeMinutes(data), target=state.targets.active;
  return `${pageHeading('Fitness','A little movement goes a long way.',button('reminders','Reminders','secondary'))}${weekStrip()}
  <section class="card"><div class="card-top">${tile('activity','mint')} Active minutes</div><div class="stat-number">${minutes} <small>/ ${n(target)} min</small></div>${bar(minutes,target,'Active minutes','#171717')}</section>
  <div class="section-title"><h2>Today’s movement</h2><span class="subtext">${data.workouts.length} of ${workouts.length} done</span></div>
  <div class="stack">${workouts.map(([id,name,symbol,tone,duration,intensity,detail])=>`<article class="card list-row">${tile(symbol,tone)}<div class="row-text"><h3>${name}</h3><p class="subtext">${duration} min · ${intensity}</p><p class="subtext">${detail}</p></div>${button('workout',icon(data.workouts.includes(id)?'check':'plus'),'check',`data-id="${id}" aria-label="${name} completed" aria-pressed="${data.workouts.includes(id)}"`)}</article>`).join('')}
  ${button('reminders','Manage reminders','secondary full')}</div>`;
}
function sparkline(values,label) {
  const recorded=values.filter(value=>Number.isFinite(value));
  if(!recorded.length) return '<p class="chart-label">No entries in this period</p>';
  const low=Math.min(...recorded), high=Math.max(...recorded);
  const points=values.map((value,i)=>Number.isFinite(value)?[6+i*51,high===low?26:46-38*(value-low)/(high-low)]:null);
  let path='', connected=false;
  for(const point of points) {
    if(point) path+=`${connected?'L':'M'}${point.join(' ')} `;
    connected=Boolean(point);
  }
  const description=values.map((value,i)=>`${shortDate.format(dateFrom(shift(selected,i-6)))} ${value??'no entry'}`).join(', ');
  return `<svg class="chart" viewBox="0 0 318 54" preserveAspectRatio="none" role="img" aria-label="${label}: ${description}"><path d="M6 46H312 M6 26H312 M6 8H312" stroke="#e9e9e4" stroke-dasharray="4 4"/><path d="${path}" fill="none" stroke="#171717" stroke-width="2" vector-effect="non-scaling-stroke"/>${points.filter(Boolean).map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3" fill="#171717"/>`).join('')}</svg><div class="chart-dates"><span>${shortDate.format(dateFrom(shift(selected,-6)))}</span><span>${shortDate.format(dateFrom(selected))}</span></div>`;
}
function healthPage() {
  const data=day(), readings=[...(data.glucose??[])].sort((a,b)=>b.time.localeCompare(a.time));
  const weightValues=Array.from({length:7},(_,i)=>state.days[shift(selected,i-6)]?.health?.weight);
  const unit=state.glucoseUnit??'mg/dL';
  const glucoseDays=Array.from({length:7},(_,i)=>state.days[shift(selected,i-6)]?.glucose??[]);
  const graph=glucoseDays.map(items=>{
    const latest=[...items].sort((a,b)=>b.time.localeCompare(a.time))[0];
    return latest?Number(glucoseForDisplay(latest,unit)):undefined;
  });
  return `${pageHeading('Health','Weight, blood glucose, and daily trends.',button('health','Add health entry','secondary'))}${weekStrip()}
    <section class="card weight-card"><div class="subtext">Weight</div><div class="stat-number">${weightValues[6]===undefined?'—':n(weightValues[6])} <small>kg</small></div>${sparkline(weightValues,'Weight')}</section>
    <section><div class="section-title"><h2>Blood glucose</h2>${button('glucose','+ Log reading','primary')}</div>
    <p class="subtext glucose-metadata">${n(glucoseDays.reduce((sum,items)=>sum+items.length,0))} readings in the past 7 days · ${unit}</p>
    ${graph.some(Number.isFinite)?`<div class="card glucose-plot"><h3>Latest reading each day</h3><p class="subtext">Readings can be from different times relative to meals.</p>${sparkline(graph,'Latest daily glucose in '+unit)}</div>`:''}
    <div class="stack">${readings.length?readings.map(item=>{
      const linked=data.meals.find(meal=>meal.id===item.meal);
      return `<button type="button" class="meal-entry glucose-entry" data-action="edit-glucose" data-id="${esc(item.id)}">
        ${tile('droplet')}<span><strong>${esc(glucoseForDisplay(item,unit))} ${unit}${isLowGlucose(item)?' · Low':''}</strong><small>${esc(item.time)} · ${contextLabel(item.context)}${linked?` · ${esc(linked.name)} · ${n(linked.carbs)} g carbs`:''}</small>${item.unit!==unit?`<small>Entered as ${n(item.value)} ${item.unit}</small>`:''}${item.note?`<small>${esc(item.note)}</small>`:''}</span><span class="edit-label">Edit</span></button>`;
    }).join(''):'<p class="card muted">No readings for this day.</p>'}</div>
    <div class="inline-actions">${button('export-glucose','Download glucose CSV','secondary')}${button('diabetes-settings','Glucose units & carb targets','secondary')}</div>
    <p class="subtext">Manual entries help you review patterns. Follow the testing schedule and target ranges from your care team. <a class="reference" href="https://www.cdc.gov/diabetes/treatment/" target="_blank" rel="noopener">CDC blood sugar guide</a></p></section>
    <div class="section-title"><h2>Daily trends</h2>${state.demo?'<span class="subtext">Includes sample data</span>':''}</div>
    <div class="health-grid">${metrics.slice(1).map(([key,label,unit,symbol])=>{
      const values=Array.from({length:7},(_,i)=>state.days[shift(selected,i-6)]?.health?.[key]);
      return `<article class="card"><div class="list-row"><div class="card-top">${tile(symbol)} ${label}</div><span class="stat-value">${values[6]===undefined?'—':n(values[6])+' '+unit}</span></div>${sparkline(values,label)}</article>`;
    }).join('')}</div>`;
}
function settingsPage() {
  return `${pageHeading('Settings','Make it yours.')}
    <div class="settings-grid">
      <section class="card"><div class="list-row"><div><span class="subtext">Name</span><h2>${esc(state.targets.name)}</h2></div>${button('settings','Edit','secondary')}</div></section>
      <section class="card"><h2>Daily targets</h2><dl>${[['Calories','calories','kcal'],['Protein','protein','g'],['Total carbs','carbs','g'],['Fat','fats','g']].map(([label,key,unit])=>`<div><dt>${label}</dt><dd>${n(state.targets[key])} ${unit}</dd></div>`).join('')}</dl>${button('settings','Edit targets','secondary')}</section>
      <section class="card"><h2>Diabetes tracking</h2><p class="subtext">Glucose units and optional meal carb goals.</p>${button('diabetes-settings','Edit tracking preferences','secondary')}</section>
      <section class="card"><h2>Reminders</h2><p class="subtext">${state.reminders.length} scheduled</p>${button('reminders','Manage reminders','secondary')}</section>
      <section class="card"><h2>Personal plan</h2><p class="subtext">${state.profile?esc(goalLabel(state.profile.goal)):'Choose a goal and review your starting targets.'}</p>${button('setup',state.profile?'Review setup':'Set up my plan','secondary')}</section>
      <section class="card"><h2>Reset tracking data</h2><p class="subtext">Clear logged entries and restart tracking.</p>${button('reset','Clear tracking data','secondary danger')}</section>
    </div>`;
}
function syncInstallButton() {
  const installed=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const supported=Boolean(deferredInstallPrompt);
  document.querySelectorAll('[data-action="install"]').forEach(button=>{
    button.hidden=installed;
    button.classList.toggle('install-ready',supported);
    const label=button.querySelector('[data-install-label]');
    if(label)label.textContent=supported?'Install as app':'How to install';
    else if(!supported)button.textContent='Install';
  });
}
function render() {
  const tab=location.hash.slice(1);
  const route=tabs.some(([key])=>key===tab)?tab:'today';
  if(currentTab!==route) {
    currentTab=route;
    window.scrollTo(0,0);
  }
  $('.avatar').textContent=Array.from(state.targets.name)[0].toUpperCase();
  syncInstallButton();
  $('#sidebar-name').textContent=state.targets.name;
  const link=([key,title,symbol])=>`<a href="#${key}" class="nav-item" ${key===route?'aria-current="page"':''}>${icon(symbol)}<span>${title}</span></a>`;
  $('#desktop-navigation').innerHTML=tabs.map(link).join('');
  $('#navigation').innerHTML=tabs.slice(0,4).map(link).join('');
  $('#navigation').children[1].insertAdjacentHTML('afterend',button('quick-add',icon('plus'),'quick-add','aria-label="Quick log"'));
  view.innerHTML=({today:todayPage,meals:mealsPage,fitness:fitnessPage,health:healthPage,progress:progressPage,settings:settingsPage})[route]();
}
function field(name,label,{type='number',min,max,step=1,value='',required=true,placeholder=''}={}) {
  return `<label class="field">${label}<input name="${name}" type="${type}" ${min===undefined?'':`min="${min}"`} ${max===undefined?'':`max="${max}"`} ${type==='number'?`step="${step}" inputmode="${step===1?'numeric':'decimal'}"`:''} ${type==='text'?'maxlength="100"':''} value="${esc(value)}" placeholder="${esc(placeholder)}" ${required?'required':''}></label>`;
}
function select(name,label,options,current='') {
  return `<label class="field">${label}<select name="${name}" aria-label="${esc(label)}">${options.map(([value,text])=>`<option value="${esc(value)}" ${value===current?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
}
function modal(title,body) {
  dialog.className='';
  dialog.innerHTML=`<div class="modal-head"><h2 id="dialog-title">${title}</h2>${button('close',icon('x'),'icon-button','aria-label="Close dialog"')}</div>${body}`;
  if(!dialog.open) dialog.showModal();
}
function form(kind,body,submit) {
  return `<form data-form="${kind}">${body}<button class="primary" type="submit">${submit}</button></form>`;
}
function localTime() {
  const now=new Date();
  return [now.getHours(),now.getMinutes()].map(value=>String(value).padStart(2,'0')).join(':');
}
function foodDialog(meal, mode='manual') {
  const fields=[['calories','Calories (kcal)'],['carbs','Total carbs (g)'],['fiber','Fiber (g, optional)'],['protein','Protein (g)'],['fats','Fat (g)']];
  modal(meal?'Edit food':mode==='camera'?'Photo meal log':mode==='barcode'?'Barcode meal log':'Log custom food',
    (mode==='camera'?'<p class="subtext">Take or attach a photo, then enter the portion and nutrition details. The photo stays on this device.</p>':'')+
    (mode==='barcode'?'<p class="subtext">Enter a package barcode to reuse a matching entry from your history, or enter the nutrition from the label.</p>':'')+
    form('food',
    (meal?`<input type="hidden" name="id" value="${esc(meal.id)}">`:'')+
    (mode==='camera'||meal?.photo?`<div class="photo-input">${meal?.photo?.startsWith('data:image/jpeg;base64,')?`<img src="${esc(meal.photo)}" alt="Logged meal photo">`:'<img alt="Meal photo preview" hidden>'}<label class="field">Meal photo<input type="file" name="photo" accept="image/*" capture="environment"></label></div>`:'')+
    (mode==='barcode'||meal?.barcode?field('barcode','Barcode',{type:'text',value:meal?.barcode,required:false})+(mode==='barcode'?button('barcode-find','Find in my history','secondary'):''):'')+
    field('name','Food name',{type:'text',placeholder:'e.g. Chicken tinola',value:meal?.name})+
    `<div class="form-grid">${select('category','Meal',categories.map(([label],index)=>[index,label]),meal?.category)}${field('time','Meal time',{type:'time',value:meal?.time??localTime()})}</div>`+
    field('portion','Portion eaten',{type:'text',value:meal?.portion,required:false,placeholder:'e.g. ½ cup rice and 1 bowl tinola'})+
    `<div class="form-grid">${fields.map(([key,label])=>field(key,label,{min:0,max:key==='calories'?12000:1000,step:.1,value:meal?.[key],required:key!=='fiber'})).join('')}</div>`,
    meal?'Save changes':'Save food')+
    (meal?button('remove-meal','Remove food','secondary danger full modal-section',`data-id="${esc(meal.id)}"`):''));
}
function mealReview(meal,index,fromPlan=true) {
  const goal=state.mealCarbs?.[index];
  modal('Review food',`<div class="review-intro">${mealPhoto(meal,index)}<div><h2>${esc(meal.name)}</h2><p class="subtext">Estimated nutrition per serving</p></div></div>
    <p class="subtext">${esc(meal.note)}</p><div class="meal-nutrients">${[['calories','kcal'],['carbs','g total carbs'],['protein','g protein'],['fats','g fat']].map(([key,label])=>`<span class="chip" data-nutrient="${key}" data-value="${meal[key]}">${n(meal[key])} ${label}</span>`).join('')}</div>
    ${goal?`<p class="subtext">Your ${carbNames[index].toLowerCase()} carb goal is ${n(goal)} g.</p>`:''}
    ${form('planned-food',`<input type="hidden" name="index" value="${index}"><input type="hidden" name="recipe" value="${esc(meal.name)}"><input type="hidden" name="plan" value="${fromPlan?1:0}">
    <div class="form-grid">${field('servings','Servings eaten',{min:.25,max:10,step:.25,value:1})}${field('time','Meal time',{type:'time',value:localTime()})}</div>
    ${field('portion','Portion note',{type:'text',required:false,placeholder:'e.g. Half the recommended rice'})}`,'Add to log')}`);
}
function glucoseDialog(reading) {
  const data=day(), unit=reading?.unit??state.glucoseUnit??'mg/dL';
  modal(reading?'Edit glucose reading':'Log blood glucose',
    `<p class="subtext">${fullDate.format(dateFrom(selected))}. Enter the value as it appears on your meter or CGM.</p>`+
    form('glucose',
      (reading?`<input type="hidden" name="id" value="${esc(reading.id)}">`:'')+
      `<div class="form-grid">${field('value','Reading',{min:.1,max:2000,step:.1,value:reading?.value})}${select('unit','Unit',[['mg/dL','mg/dL'],['mmol/L','mmol/L']],unit)}
      ${field('time','Reading time',{type:'time',value:reading?.time??localTime()})}${select('context','When taken',glucoseContexts,reading?.context??'other')}</div>`+
      select('meal','Related meal (optional)',[['','No meal linked'],...data.meals.map(meal=>[meal.id,`${meal.name} · ${n(meal.carbs)} g total carbs`])],reading?.meal)+
      field('note','Note (optional)',{type:'text',required:false,value:reading?.note,placeholder:'e.g. 2 hours after lunch'})+
      '<p class="subtext">Record medication, symptoms, or activity in the note if helpful when reviewing your readings.</p>',
      'Save reading')+
      (reading?button('remove-glucose','Remove reading','secondary danger full modal-section',`data-id="${esc(reading.id)}"`):''));
}
function diabetesDialog() {
  modal('Glucose units & carb targets',`<p class="subtext">Add only the meal carb targets you’ve agreed on with your care team. Leave them blank to track grams without a target.</p>`+
    form('diabetes',select('unit','Preferred glucose unit',[['mg/dL','mg/dL'],['mmol/L','mmol/L']],state.glucoseUnit??'mg/dL')+
    `<div class="form-grid">${carbNames.map((label,index)=>field('carbs'+index,label+' carbs (g)',{min:1,max:300,value:state.mealCarbs?.[index],required:false})).join('')}</div>`,'Save preferences'));
}
const goals=[['lose','Lose weight','Work toward a lower weight'],['maintain','Maintain weight','Maintain a weight that feels right for you'],['gain','Gain weight','Work toward a higher weight']];
const activityLevels=[['sitting','Mostly sitting'],['light','Lightly active'],['active','Active'],['very','Very active']];
const goalLabel=value=>goals.find(([key])=>key===value)?.[1]??'Personal plan';
function setupDialog() {
  const titles=['What’s your goal?','Tell us about you','Your starting point','How active are you?','Your goal weight','Made for you'];
  const help=['Choose your goal.','Start with the name you want to see in the app.','Measurements are optional.','Think of a typical week.','Add your goal weight if you track it.','Review these starting targets and edit them anytime.'];
  const choices=(name,items)=>`<div class="choice-list">${items.map(([key,label,detail])=>`<label class="choice"><input type="radio" name="${name}" value="${key}" ${setupDraft[name]===key?'checked':''} required><span><strong>${label}</strong>${detail?`<small>${detail}</small>`:''}</span></label>`).join('')}</div>`;
  const steps=[
    ()=>choices('goal',goals),
    ()=>field('name','Name',{type:'text',value:setupDraft.name})+field('age','Age (optional)',{min:18,max:120,value:setupDraft.age,required:false}),
    ()=>field('height','Height (cm, optional)',{min:40,max:260,step:.1,value:setupDraft.height,required:false})+field('weight','Weight (kg, optional)',{min:10,max:600,step:.1,value:setupDraft.weight,required:false}),
    ()=>choices('activity',activityLevels),
    ()=>field('weightGoal','Target weight (kg, optional)',{min:10,max:600,step:.1,value:setupDraft.weightGoal,required:false}),
    ()=>`<div class="card setup-summary"><span class="subtext">Your daily energy</span><strong>${n(state.targets.calories)} <small>kcal</small></strong><p>${n(state.targets.protein)} g protein · ${n(state.targets.carbs)} g total carbs · ${n(state.targets.fats)} g fat</p></div><div class="card"><strong>${esc(goalLabel(setupDraft.goal))}</strong>${setupDraft.weightGoal?`<p class="subtext">Target weight: ${n(Number(setupDraft.weightGoal))} kg</p>`:''}</div><p class="subtext">These are your current app targets. You can enter nutrition and carb goals from your care team in Settings.</p>`
  ];
  modal(titles[setupStep],`<div class="setup-top">${setupStep>0?button('setup-back','Back','text-button'):''}<span class="meta">Step ${setupStep+1} of 6</span></div>
    ${bar(setupStep+1,6,'Setup progress','#171717')}<p class="subtext modal-section">${help[setupStep]}</p>
    ${form('setup',steps[setupStep](),setupStep===5?'Start':setupStep===4?'See my plan':'Continue')}`);
  dialog.classList.add('setup-dialog');
}
function streakDialog() {
  const logging=key=>Boolean(state.days[key]?.meals.length||state.days[key]?.glucose?.length);
  let cursor=selected, streak=0;
  while(logging(cursor)){streak++;cursor=shift(cursor,-1);}
  modal('Logging streak',`<div class="streak"><span class="streak-icon">${icon('flame')}</span><h3>${n(streak)} day${streak===1?'':'s'}</h3><p class="subtext">Consecutive days with food or glucose logged through the selected date.</p>
    <div class="streak-days">${Array.from({length:7},(_,i)=>{const key=shift(selected,i-6);return `<span><small>${weekday.format(dateFrom(key)).slice(0,1)}</small><b class="${logging(key)?'done':''}">${logging(key)?'✓':dateFrom(key).getDate()}</b></span>`;}).join('')}</div></div>${button('close','Keep it going','primary full')}`);
}
function progressPage() {
  const dates=Array.from({length:7},(_,i)=>shift(selected,i-6));
  const amounts=dates.map(key=>{const record=state.days[key];return record?.meals.length?summary(record):null;});
  const logged=amounts.filter(Boolean), divisor=logged.length||1;
  const average=key=>logged.length?n(logged.reduce((sum,item)=>sum+item[key],0)/divisor):'—';
  const max=Math.max(1,...logged.map(item=>item.calories));
  return `${pageHeading('Weekly progress','Trends for the seven days ending on the selected date.')}${weekStrip()}
    <section class="card progress-card"><span class="subtext">Average daily calories</span><div class="stat-number">${average('calories')} <small>kcal</small></div><p class="subtext">${logged.length} of 7 days with food logged${state.demo?' · Includes sample data':''}</p>
    <div class="weekly-bars" aria-label="Calories logged by day">${dates.map((date,i)=>`<div><span>${amounts[i]?n(amounts[i].calories):'—'}</span><div class="bar-space"><i style="height:${amounts[i]?Math.max(3,100*amounts[i].calories/max):2}%"></i></div><strong>${weekday.format(dateFrom(date)).slice(0,1)}</strong></div>`).join('')}</div></section>
    <div class="section-title"><h2>Average macros</h2></div><div class="progress-macros">${[['protein','Protein'],['carbs','Total carbs'],['fats','Fat']].map(([key,label])=>`<div class="card"><strong>${average(key)} g</strong><p class="subtext">${label}</p></div>`).join('')}</div>
    <div class="section-title"><h2>Log consistency</h2></div>${button('streak','View logging streak','secondary')}`;
}
function starterDialog() {
  const program=state.program;
  const done=program?.done??[];
  const available=program?dateKey():null;
  modal('7-day starter',`<p class="subtext">One small food, movement, or tracking habit each day.</p>
    ${program?`<div class="program-progress">${bar(done.length,7,'Starter steps complete','#c9f56d')}<span>${done.length} of 7 complete</span></div>`:button('start-program','Start today','primary full modal-section')}
    <ol class="program-list">${starterSteps.map(([title,detail,route,link],index)=>{
      const date=program?shift(program.start,index):null;
      const ready=date&&date<=available;
      const complete=done.includes(index);
      return `<li><span class="program-day">${index+1}</span><div><h3>${title}</h3><p class="subtext">${detail}</p>
      ${ready?`<div class="step-actions">${index===6?button('report',link,'text-button'):`<a class="text-button" href="#${route}" data-close-dialog>${link}</a>`}
      ${button('complete-step',complete?'Completed':'Mark done','mini',`data-index="${index}" aria-pressed="${complete}"`)}</div>`:''}</div></li>`;
    }).join('')}</ol>`);
}
function reportDialog() {
  const days=Array.from({length:7},(_,i)=>state.days[shift(selected,i-6)]);
  const logged=days.filter(item=>item?.meals.length);
  const totals=logged.map(summary);
  const average=key=>logged.length?n(totals.reduce((sum,item)=>sum+item[key],0)/logged.length):'—';
  const energy=days.map(item=>item?.meals.length?summary(item).calories:undefined);
  modal('7-day nutrition report',`<p class="subtext">${shortDate.format(dateFrom(shift(selected,-6)))} – ${shortDate.format(dateFrom(selected))} · ${logged.length} of 7 days logged${state.demo?' · Includes sample data':''}</p>
    <div class="report-grid">${[['calories','Calories','kcal'],['carbs','Carbs','g'],['protein','Protein','g'],['fats','Fat','g']].map(([key,label,unit])=>`<div class="card"><span class="subtext">${label} per logged day</span><div class="stat-number">${average(key)} <small>${unit}</small></div></div>`).join('')}</div>
    <h3 class="modal-section">Calories by day</h3>${sparkline(energy,'Calories')}`);
}
function healthDialog() {
  modal('Record health metrics',`<p class="subtext">${longDate.format(dateFrom(selected))} · Fill in any metrics you want to track. To remove a reading, clear its field.</p>`+form('health',`<div class="form-grid">${metrics.map(([key,label,unit,,,min,max,step])=>field(key,`${label} (${unit})`,{min,max,step,required:false,value:day().health[key]??''})).join('')}</div>`,'Save health entry'));
}
function settingsDialog() {
  const goals=[['calories','Calories (kcal)',20000],['protein','Protein (g)',1000],['carbs','Carbs (g)',2000],['fats','Fats (g)',1000],['water','Water (ml)',15000],['active','Active time (min)',1440],['steps','Steps',100000]];
  modal('Personal targets',form('settings',field('name','Display name',{type:'text',value:state.targets.name})+`<div class="form-grid">${goals.map(([key,label,max])=>field(key,label,{min:1,max,value:state.targets[key]})).join('')}</div>`,'Save targets')+
  `<div class="stack modal-section">${button('default-targets','Restore default targets','secondary full')}${button('reset','Clear all tracking data','secondary danger full')}</div>`);
}
function reminderDialog() {
  const status=globalThis.Notification?.permission;
  const ordered=[...state.reminders].sort((a,b)=>a.time.localeCompare(b.time));
  modal('Reminders',`<p class="subtext">Daily reminders run while Wellnest is open. Sound and vibration depend on your device settings.</p>
    <div class="stack modal-section">${ordered.map(({id,type,time})=>`<div class="card list-row"><div class="row-text"><h3>${reminderTypes[type]}</h3><span class="subtext">${time}</span></div>${button('edit-reminder','Edit','secondary',`data-id="${id}"`)}${button('delete-reminder',icon('trash-2'),'icon-button',`data-id="${id}" aria-label="Delete ${reminderTypes[type]} reminder at ${time}"`)}</div>`).join('')}</div>
    ${reminderForm()}${status==='default'?button('notifications','Enable browser notifications','secondary full modal-section'):`<p class="subtext modal-section">${status==='granted'?'Browser notifications enabled.':status==='denied'?'Browser notifications are blocked in your browser settings.':'Browser notifications are unavailable here.'}</p>`}`);
}
function reminderForm(reminder) {
  const options=Object.entries(reminderTypes).map(([value,label])=>`<option value="${value}" ${reminder?.type===value?'selected':''}>${label}</option>`).join('');
  return form('reminder',`${reminder?`<input type="hidden" name="id" value="${reminder.id}">`:''}<div class="form-grid"><label class="field">Remind me about<select name="type">${options}</select></label>${field('time','Time',{type:'time',value:reminder?.time??''})}</div>`,reminder?'Update reminder':'Add reminder');
}
function unlockAudio() {
  try {
    audio ||= new AudioContext();
    if(audio.state==='suspended') audio.resume().catch(()=>{});
  } catch {}
}
function notify(reminder) {
  const title=`Time for your ${reminderTypes[reminder.type].toLowerCase()}`;
  activeAlerts.push({id:reminder.id,title});
  $('#alerts').innerHTML=activeAlerts.map(({id,title})=>`<div class="banner">${icon('bell')} <strong>${title}</strong>${button('dismiss',icon('x'),'icon-button',`data-id="${id}" aria-label="Dismiss reminder"`)}</div>`).join('');
  navigator.vibrate?.(160);
  if(audio?.state==='running') {
    const oscillator=audio.createOscillator(), gain=audio.createGain();
    oscillator.frequency.value=660;
    gain.gain.setValueAtTime(.12,audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.3);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime+.32);
  }
  if(globalThis.Notification?.permission==='granted') {
    const options={body:'Open Wellnest to track your day.',icon:'./icon-192.png',tag:reminder.id};
    if(readyWorker) readyWorker.showNotification(title,options).catch(()=>{});
    else { try { new Notification(title,options); } catch {} }
  }
}
function clock() {
  const now=new Date(), today=dateKey(now);
  if(today!==lastToday) {
    const followToday=selected===lastToday;
    lastToday=today;
    state.fired={};
    if(followToday){selected=today;if(dialog.open) dialog.close();}
    render();
    save();
  }
  const minute=`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
  for(const reminder of state.reminders) {
    if(reminder.time!==minute || state.fired[reminder.id]===today) continue;
    state.fired[reminder.id]=today;
    save();
    notify(reminder);
  }
}
const actions={
  async install(){
    if(deferredInstallPrompt){
      deferredInstallPrompt.prompt();
      const result=await deferredInstallPrompt.userChoice;
      deferredInstallPrompt=null;
      syncInstallButton();
      if(result.outcome==='accepted')toast('Wellnest is installing');
      return;
    }
    modal('Install Wellnest',`<p class="subtext">Add Wellnest to your home screen for an app-style shortcut.</p>
      <div class="install-instructions"><section><h3>iPhone or iPad</h3><p>Open this site in Safari, tap Share, then choose <strong>Add to Home Screen</strong>.</p></section>
      <section><h3>Android</h3><p>Open this site in Chrome, tap the menu, then choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p></section>
      <p class="subtext">Installation needs the published HTTPS site. If you don’t see the install option, open the link in Safari or Chrome.</p></div>`);
  },
  'pick-day'(control){selected=control.dataset.date;render();},
  'meal-tab'(control){mealTab=control.dataset.key;mealQuery='';render();},
  'review-meal'(control){
    const index=Number(control.dataset.index);
    const meal=suggestion(selected,index,day().swaps[index]);
    const logged=day().meals.find(item=>item.id===`meal-${index}`&&(item.planName??item.name)===meal.name);
    if(logged)foodDialog(logged);
    else mealReview(meal,index);
  },
  favorite(control){
    const index=Number(control.dataset.index), name=suggestion(selected,index,day().swaps[index]).name;
    const favorites=state.favorites??[];
    state.favorites=favorites.includes(name)?favorites.filter(item=>item!==name):[...favorites,name];
    save();
    render();
  },
  'favorite-log'(control){
    const index=Number(control.dataset.index);
    const [name,prep,calories,protein,carbs,fats,note]=categories[index][3].find(([key])=>key===control.dataset.name);
    mealReview({name,prep,calories,protein,carbs,fats,note},index,false);
  },
  'food-history'(){dialog.close();mealTab='history';mealQuery='';location.hash='meals';render();},
  'food-camera'(){foodDialog(null,'camera');},
  'food-barcode'(){foodDialog(null,'barcode');},
  'barcode-find'(){
    const form=dialog.querySelector('form'), code=form.elements.barcode.value.trim();
    const item=code&&Object.values(state.days).flatMap(day=>day.meals).find(meal=>meal.barcode===code);
    if(!item){toast('No matching barcode in your history');return;}
    for(const key of ['name','calories','protein','carbs','fats','fiber','portion','category'])form.elements[key].value=item[key]??'';
    toast('Meal details found');
  },
  glucose(){glucoseDialog();},
  'edit-glucose'(control){glucoseDialog(day().glucose?.find(item=>item.id===control.dataset.id));},
  'remove-glucose'(control){day(true).glucose=day().glucose.filter(item=>item.id!==control.dataset.id);save();dialog.close();render();},
  'diabetes-settings':diabetesDialog,
  'export-glucose'(){
    const url=URL.createObjectURL(new Blob(['\ufeff',glucoseCsv(state.days)],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;link.download='wellnest-glucose.csv';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  },
  setup(){setupStep=0;setupDraft={goal:'maintain',activity:'light',...state.profile,name:state.targets.name};setupDialog();},
  'setup-back'(){setupStep--;setupDialog();},
  streak:streakDialog,
  date(){modal('Choose a date',form('date',field('date','Date',{type:'date',max:dateKey(),value:selected}),'Go to date')+button('jump-today','Back to today','secondary full modal-section'));},
  'jump-today'(){selected=dateKey();dialog.close();render();},
  water(){day(true).water+=250;save();render();toast('Added 250 ml of water');},
  unwater(){day(true).water=Math.max(0,day(true).water-250);save();render();toast('Removed 250 ml of water');},
  swap(control){const data=day(true), index=Number(control.dataset.index);data.swaps[index]=((data.swaps[index]??0)+1)%categories[index][3].length;save();render();},
  'remove-meal'(control){day(true).meals=day(true).meals.filter(meal=>meal.id!==control.dataset.id);save();if(dialog.open)dialog.close();render();toast('Food removed');},
  workout(control){
    const data=day(true), id=control.dataset.id;
    data.workouts=data.workouts.includes(id)?data.workouts.filter(item=>item!==id):[...data.workouts,id];
    save();render();
  },
  starter:starterDialog,report:reportDialog,
  'start-program'(){state.program||={start:dateKey(),done:[]};save();render();starterDialog();},
  'complete-step'(control){
    const index=Number(control.dataset.index), program=state.program;
    if(!program||shift(program.start,index)>dateKey())return;
    program.done=program.done.includes(index)?program.done.filter(step=>step!==index):[...program.done,index];
    save();render();starterDialog();
    dialog.querySelector(`[data-index="${index}"]`)?.focus();
  },
  'edit-food'(control){const meal=day().meals.find(item=>item.id===control.dataset.id);if(meal)foodDialog(meal);},
  food(){foodDialog();},health:healthDialog,settings:settingsDialog,reminders:reminderDialog,
  'quick-add'(){
    modal('Add food',`<div class="quick-list">${[
      ['food-camera','Photo meal log','Attach a photo and enter details','activity'],
      ['food-barcode','Enter barcode','Find a package in your history','utensils'],
      ['food','Type it in','Add nutrition and portions yourself','plus'],
      ['food-history','Food history','Browse your saved meals','calendar-days'],
      ['glucose','Log blood glucose','Record a meter or CGM reading','droplet'],
      ['quick-water','Add 250 ml water','','droplet'],
      ['health','Record health metrics','','heart-pulse']
    ].map(([action,label,detail,symbol])=>button(action,`${icon(symbol)}<span><strong>${label}</strong>${detail?`<small>${detail}</small>`:''}</span>`,'quick-row')).join('')}</div>`);
    dialog.classList.add('bottom-sheet');
  },
  'quick-water'(){dialog.close();actions.water();},
  close(){dialog.close();},
  'default-targets'(){state.targets={...defaults,name:state.targets.name};save();render();settingsDialog();toast('Default targets restored');},
  reset(){modal('Clear all tracking data?',`<p class="subtext">This deletes your meals, activity, health history, reminders and sample entries on this device.</p><div class="stack modal-section">${button('confirm-reset','Clear tracking data','secondary danger full')}${button('settings','Cancel','secondary full')}</div>`);},
  'confirm-reset'(){state={targets:state.targets,profile:state.profile,glucoseUnit:state.glucoseUnit,mealCarbs:state.mealCarbs,days:{},reminders:[],fired:{},demo:false};activeAlerts=[];$('#alerts').replaceChildren();save();dialog.close();selected=dateKey();render();toast('Tracking data cleared');},
  'edit-reminder'(control){const reminder=state.reminders.find(item=>item.id===control.dataset.id);modal('Edit reminder',reminderForm(reminder));},
  'delete-reminder'(control){state.reminders=state.reminders.filter(item=>item.id!==control.dataset.id);delete state.fired[control.dataset.id];save();reminderDialog();},
  async notifications(){
    try {await Notification.requestPermission();} catch {toast('Notification permission is unavailable');}
    reminderDialog();
  },
  dismiss(control){activeAlerts=activeAlerts.filter(alert=>alert.id!==control.dataset.id);control.closest('.banner').remove();}
};
const submits={
  date(values){selected=values.date;},
  'meal-search'(values){mealQuery=values.search.trim();},
  'planned-food'(values){
    const index=Number(values.index);
    const [name,prep,calories,protein,carbs,fats,note]=categories[index][3].find(([key])=>key===values.recipe);
    const data=day(true), id=values.plan==='1'?`meal-${index}`:crypto.randomUUID();
    const servings=Number(values.servings);
    const totals=Object.fromEntries(Object.entries({calories,protein,carbs,fats}).map(([key,value])=>[key,Math.round(value*servings*10)/10]));
    const existing=data.meals.find(meal=>meal.id===id);
    if(existing){
      existing.id=crypto.randomUUID();
      for(const reading of data.glucose??[])if(reading.meal===id)reading.meal=existing.id;
    }
    data.meals.push({name,prep,note,planName:name,id,category:index,servings,time:values.time,portion:values.portion,...totals});
    toast('Meal logged');
  },
  glucose(values){
    const data=day(true);
    data.glucose??=[];
    const item={...values,value:Number(values.value),id:values.id||crypto.randomUUID()};
    const index=data.glucose.findIndex(entry=>entry.id===item.id);
    if(index>=0)data.glucose[index]=item;else data.glucose.push(item);
    toast(isLowGlucose(item)?'Low reading logged. If current, follow your low blood sugar plan.':'Glucose reading saved');
  },
  diabetes(values){state.glucoseUnit=values.unit;state.mealCarbs=carbNames.map((_,i)=>Number(values['carbs'+i])||null);toast('Preferences saved');},
  setup(values){
    Object.assign(setupDraft,values);
    if(setupStep<5){setupStep++;setupDialog();return false;}
    state.profile={...setupDraft,name:setupDraft.name.trim()};
    state.targets.name=setupDraft.name.trim();
    selected=dateKey();
    if(setupDraft.weight&&!day().health.weight)day(true).health.weight=Number(setupDraft.weight);
    location.hash='today';
    toast('Personal plan saved');
  },
  food(values){
    const data=day(true);
    const update={name:values.name.trim(),category:Number(values.category),...Object.fromEntries(nutrientKeys.map(key=>[key,Number(values[key])]))};
    update.time=values.time||localTime();
    update.portion=values.portion??'';
    if(values.fiber)update.fiber=Number(values.fiber);
    else if('fiber' in values)update.fiber=undefined;
    if(typeof values.photo==='string')update.photo=values.photo;
    if('barcode' in values)update.barcode=values.barcode.trim();
    const meal=data.meals.find(item=>item.id===values.id);
    if(meal) {
      if(meal.id.startsWith('meal-')) meal.planName??=meal.name;
      Object.assign(meal,update);
    } else {
      data.meals.push({...update,id:crypto.randomUUID()});
    }
    toast(meal?'Food updated':'Food logged');
  },
  health(values){day(true).health=Object.fromEntries(metrics.filter(([key])=>values[key]!=='').map(([key])=>[key,Number(values[key])]));toast('Health entry saved');},
  settings(values){state.targets=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,key==='name'?value.trim():Number(value)]));toast('Personal targets saved');},
  reminder(values){
    if(values.id) state.reminders=state.reminders.map(item=>item.id===values.id?values:item);
    else state.reminders.push({...values,id:crypto.randomUUID()});
    toast('Reminder saved');
  }
};
document.addEventListener('click',event=>{
  unlockAudio();
  if(event.target.closest('[data-close-dialog]'))dialog.close();
  const control=event.target.closest('button[data-action]');
  if(!control) return;
  const insideMain=view.contains(control);
  const previousAction=control.dataset.action;
  const index=control.dataset.index;
  const id=control.dataset.id;
  actions[previousAction]?.(control);
  if(insideMain&&!dialog.open&&!control.isConnected) {
    const replacement=[...view.querySelectorAll('button[data-action]')].find(candidate=>candidate.dataset.action===previousAction&&candidate.dataset.index===index&&candidate.dataset.id===id&&candidate.dataset.date===control.dataset.date&&candidate.dataset.key===control.dataset.key);
    replacement?.focus({preventScroll:true});
  }
});
document.addEventListener('change',event=>{
  const input=event.target;
  if(input.name==='photo'&&input.files?.[0]){
    const preview=dialog.querySelector('.photo-input img');
    const source=URL.createObjectURL(input.files[0]);
    preview.onload=()=>{preview.hidden=false;URL.revokeObjectURL(source);};
    preview.onerror=()=>{preview.hidden=true;URL.revokeObjectURL(source);};
    preview.src=source;
    return;
  }
  if(!input.dataset.habit) return;
  day(true).habits[input.dataset.habit]=input.checked;
  save();render();
  view.querySelector(`[data-habit="${input.dataset.habit}"]`)?.focus({preventScroll:true});
});
async function photoData(file) {
  if(file.size>15*1024*1024)throw new Error('Photo is over 15 MB');
  const bitmap=await createImageBitmap(file);
  try {
    const scale=Math.min(1,512/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',.72);
  } finally {bitmap.close();}
}
dialog.addEventListener('input',event=>{
  if(event.target.name!=='servings')return;
  const servings=Number(event.target.value);
  for(const chip of dialog.querySelectorAll('[data-nutrient]')){
    const unit={calories:'kcal',carbs:'g total carbs',protein:'g protein',fats:'g fat'}[chip.dataset.nutrient];
    chip.textContent=`${n(Number(chip.dataset.value)*servings)} ${unit}`;
  }
});
document.addEventListener('submit',async event=>{
  event.preventDefault();
  const target=event.target;
  if(!target.dataset.form)return;
  const values=Object.fromEntries(new FormData(target));
  if('name' in values&&!values.name.trim()) {
    const input=target.elements.name;
    input.setCustomValidity('Enter a name.');
    input.addEventListener('input',()=>input.setCustomValidity(''),{once:true});
    input.reportValidity();
    return;
  }
  const kind=target.dataset.form;
  if(kind==='meal-search'){submits[kind](values);render();$('#view input[type="search"]')?.focus();return;}
  if(kind==='glucose'){
    const max=values.unit==='mmol/L'?110:2000;
    if(Number(values.value)>max){toast(`Check the reading and unit (${values.unit}).`);return;}
  }
  if(kind==='food'&&values.photo?.size){
    const submit=target.querySelector('[type="submit"]');
    const entryDate=selected;
    submit.disabled=true;
    try {values.photo=await photoData(values.photo);}
    catch {toast('Use a readable photo under 15 MB');return;}
    finally {submit.disabled=false;}
    if(!target.isConnected||!dialog.open||selected!==entryDate)return;
  }
  if(submits[kind](values)===false)return;
  if(kind!=='date') save();
  if(target.dataset.form==='reminder') {reminderDialog();clock();}
  else dialog.close();
  render();
});
dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
window.addEventListener('hashchange',render);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)clock();});
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  deferredInstallPrompt=event;
  syncInstallButton();
});
window.addEventListener('appinstalled',()=>{deferredInstallPrompt=null;syncInstallButton();toast('Wellnest added to your device');});
document.querySelectorAll('[data-icon]').forEach(element=>element.innerHTML=icon(element.dataset.icon));
if('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(registration=>{readyWorker=registration;}).catch(()=>{});
}
save();
render();
clock();
setInterval(clock,1000);
