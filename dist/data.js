export const defaults = {name:'Alex', calories:2100, protein:130, carbs:240, fats:70, water:2000, active:45, steps:8000};
export const categories = [
  ['Breakfast','coffee','amber',[
    ['Ginisang kamatis at itlog',15,295,16,29,13,'Scramble 2 eggs with tomatoes and onion. Serve with ½ cup cooked rice and sliced cucumber.'],
    ['Banana peanut oats',10,280,13,43,7,'Cook ⅓ cup dry oats with ¾ cup low-fat milk. Top with ½ small banana and 1 tbsp chopped peanuts.'],
    ['Tortang talong',25,285,14,30,12,'Grill an eggplant, dip in beaten egg and cook with a little oil. Serve with ½ cup cooked rice.']]],
  ['Lunch','salad','mint',[
    ['Ginisang monggo at malunggay',35,380,20,52,10,'Simmer ¾ cup cooked mung beans with garlic, tomato and malunggay. Serve with ⅓ cup cooked rice and sautéed tofu.'],
    ['Sardinas with pechay',15,330,23,34,11,'Simmer canned sardines with tomato and 1 cup pechay. Serve with ½ cup cooked rice.'],
    ['Chicken tinola',35,360,31,33,11,'Simmer skinless chicken with ginger, sayote and malunggay. Serve with ½ cup cooked rice.']]],
  ['Dinner','utensils','purple',[
    ['Ginisang tokwa at repolyo',20,350,21,36,14,'Pan-sear 150 g firm tofu. Add cabbage, carrots and garlic. Serve with ½ cup cooked rice.'],
    ['Paksiw na tilapia',30,335,30,31,9,'Simmer tilapia in vinegar, ginger and pepper. Add eggplant or okra and serve with ½ cup cooked rice.'],
    ['Chicken adobo with kangkong',35,375,32,30,14,'Braise skinless chicken in vinegar, garlic and a little soy sauce. Serve with kangkong and ½ cup cooked rice.']]],
  ['Snacks','apple','rose',[
    ['Guava and roasted peanuts',5,135,5,17,6,'Slice a small guava and pair it with 1 tbsp unsalted roasted peanuts.'],
    ['Boiled saba and egg',12,160,7,23,5,'Serve 1 small boiled saba with 1 hard-boiled egg.'],
    ['Singkamas with calamansi',5,95,2,17,2,'Slice 1 cup singkamas and squeeze calamansi over it. Add 1 tsp chopped unsalted peanuts.']]],
];
export const workouts = [
  ['stretch','Morning mobility','activity','purple',10,'Light','Gentle shoulder, hip and ankle mobility.'],
  ['walk','Brisk walk','footprints','mint',20,'Moderate','Walk at a pace where you can still talk.'],
  ['strength','Full-body strength','dumbbell','amber',15,'Moderate','Cycle through squats, wall push-ups and glute bridges.']
];
export const metrics = [
  ['weight','Weight','kg','scale','purple',20,400,.1],
  ['sleep','Sleep','h','moon','purple',0,24,.1],
  ['heart','Resting heart rate','bpm','heart-pulse','rose',20,250,1],
  ['systolic','Systolic blood pressure','mmHg','activity','rose',40,300,1],
  ['diastolic','Diastolic blood pressure','mmHg','activity','rose',25,200,1],
  ['mood','Mood','/5','smile','amber',1,5,1],
  ['energy','Energy','/5','zap','mint',1,5,1],
  ['a1c','A1C','%','droplet','rose',2,25,.1]
];
export function dateKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
export function dateFrom(key) {
  const [y,m,d] = key.split('-').map(Number);
  return new Date(y,m-1,d,12);
}
export function shift(key, delta) {
  const date = dateFrom(key);
  date.setDate(date.getDate()+delta);
  return dateKey(date);
}
export function suggestion(key, index, offset=0) {
  const ordinal = Math.floor(Date.parse(key)/86400000);
  const choices = categories[index][3];
  const [name,prep,calories,protein,carbs,fats,note] = choices[(ordinal+index+offset)%choices.length];
  return {name,prep,calories,protein,carbs,fats,note};
}
export const emptyDay = () => ({water:0,meals:[],workouts:[],habits:{},swaps:{},health:{},glucose:[]});
export function seed() {
  const date = dateKey();
  const demo = {targets:{...defaults}, days:{}, reminders:[], fired:{}, demo:true};
  for(let i=0;i<7;i++){
    const key=shift(date,i-6);
    demo.days[key]={...emptyDay(), health:{weight:[71.8,71.6,71.7,71.5,71.6,71.4,71.3][i],sleep:[7.1,7.6,6.9,7.4,7.2,7.9,7.5][i],heart:[67,66,68,65,65,64,64][i],systolic:[119,120,118,119,117,118,116][i],diastolic:[79,78,79,77,78,77,76][i],mood:[3,4,3,3,4,5,4][i],energy:[3,3,4,3,4,4,5][i]}};
  }
  const featured=[2,0,1,2];
  const ordinal=Math.floor(Date.parse(date)/86400000);
  const swaps=Object.fromEntries(featured.map((choice,index)=>[index,(choice-(ordinal+index)%3+3)%3]));
  Object.assign(demo.days[date], {water:1250, workouts:['stretch','walk'], habits:{stretch:true}, swaps, meals:[
    {...suggestion(date,0,swaps[0]),id:'meal-0',category:0},
    {...suggestion(date,1,swaps[1]),id:'meal-1',category:1},
    {id:'demo-snack',name:'Greek yogurt, granola and berries',category:3,calories:320,protein:21,carbs:45,fats:8}
  ]});
  return demo;
}

export const starterSteps = [
  ['Log one meal','Pick one meal you already ate. Save its portion and estimated carbs.','meals','Open meals'],
  ['Measure your usual serving','Measure the rice, noodles or other carb food you usually serve. Log the portion you actually ate.','meals','Open meals'],
  ['Try a pantry meal','Pick a familiar, low-cost option like monggo, sardines with pechay, or tortang talong.','meals','Browse meal ideas'],
  ['Build a balanced plate','Try pairing your usual carb food with a protein and non-starchy vegetables.','meals','Browse meal ideas'],
  ['Try a short movement break','Choose gentle movement that fits your abilities and care plan, then record it.','fitness','Open fitness'],
  ['Record a health check-in','Log a metric you already track, such as hours slept or how you felt today.','health','Open health log'],
  ['Review your week','See which days you logged meals and choose one habit you’d like to keep.','today','View weekly report']
];
