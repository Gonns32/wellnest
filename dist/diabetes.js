export const glucoseContexts = [
  ['fasting', 'Fasting'], ['before', 'Before a meal'],
  ['after', 'After a meal'], ['bedtime', 'Bedtime'],
  ['exercise', 'Around exercise'], ['other', 'Other']
];

export const contextLabel = (key) => glucoseContexts.find(([value]) => value === key)?.[1] ?? 'Other';

export function glucoseInMg(value, unit) {
  return unit === 'mmol/L' ? Number(value) * 18 : Number(value);
}

export function glucoseForDisplay(reading, unit) {
  const mg = glucoseInMg(reading.value, reading.unit);
  return unit === 'mmol/L' ? (mg / 18).toFixed(1) : String(Math.round(mg));
}

// For mmol/L meters, use the published 3.9 mmol/L threshold directly.
export function isLowGlucose(reading) {
  return reading.unit === 'mmol/L' ? reading.value < 3.9 : reading.value < 70;
}

export function glucoseCsv(days) {
  const quote = (value) => {
    let cell = String(value ?? '');
    if (/^[\s]*[=+@-]|^[\r\t]/.test(cell)) cell = "'" + cell;
    return '"' + cell.replaceAll('"', '""') + '"';
  };
  const rows = [['Date','Time','Glucose','Unit','Timing','Meal','Logged meal carbs (g)','Note']];
  for (const [date, day] of Object.entries(days).sort(([a],[b])=>a.localeCompare(b))) {
    for (const item of [...(day.glucose ?? [])].sort((a,b)=>a.time.localeCompare(b.time))) {
      const meal=day.meals.find(entry=>entry.id===item.meal);
      rows.push([date,item.time,item.value,item.unit,contextLabel(item.context),meal?.name,meal?.carbs,item.note]);
    }
  }
  return rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}
