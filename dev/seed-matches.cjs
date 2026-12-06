// Only localhost fixtures: a category with A/B calendars for visual review.
async function seedMatches(db){await db.query(`insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,profile) values('demo-matches','Ejemplos locales',18501,'2026/2027','{"name":"Cadete de ejemplo","birth":"2011-04-15","category":"Cadete","division":"Masculino"}') on conflict do nothing`);}
module.exports={seedMatches};
