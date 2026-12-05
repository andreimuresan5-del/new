// Date de DEMONSTRAȚIE pentru varianta publicată ca pagină.
// NU sunt datele reale din baza locală — rețetele reale (Wings sous vide,
// Pulpe dezosate sous vide, Glazură BBQ) au parametri introduși de Andrei
// direct în Supabase local și nu există în `supabase/seed.sql`.
// Valorile de aici sunt plauzibile, ca ecranele să nu fie goale, dar sunt
// inventate pentru previzualizare. Nu le folosi ca referință de producție.

const LOC_DRUNKEN = '11111111-1111-1111-1111-111111111111'
const LOC_ASTUR = '22222222-2222-2222-2222-222222222222'
const LOC_CENTRU = '44444444-1111-4444-1111-444444444444'

const USER_ANDREI = '33333333-3333-3333-3333-333333333333'
const USER_MANAGER = '33333333-3333-3333-3333-444444444444'
const USER_OPERATOR = '33333333-3333-3333-3333-555555555555'

function daysAgo(n: number, hour = 9): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}

export const seed = {
  locations: [
    { id: LOC_DRUNKEN, name: 'Drunken Rat', address: null, is_production_center: false },
    { id: LOC_ASTUR, name: 'Astur', address: null, is_production_center: false },
    { id: LOC_CENTRU, name: 'Centru de producție', address: null, is_production_center: true },
  ],

  staff_profiles: [
    { id: USER_ANDREI, name: 'Andrei', role: 'owner', location_id: null, pin_code: '482913', auth_email: 'owner-andrei@kitchen.internal' },
    { id: USER_MANAGER, name: 'Manager bucătărie (demo)', role: 'kitchen_manager', location_id: LOC_CENTRU, pin_code: '100000', auth_email: 'manager@kitchen.internal' },
    { id: USER_OPERATOR, name: 'Operator producție (demo)', role: 'production_staff', location_id: LOC_CENTRU, pin_code: '200000', auth_email: 'operator@kitchen.internal' },
  ],

  ingredients: [
    { id: 'ing-01', name: 'Aripioare pui', unit: 'g' },
    { id: 'ing-02', name: 'Pulpe pui dezosate', unit: 'g' },
    { id: 'ing-03', name: 'Sare grunjoasă', unit: 'g' },
    { id: 'ing-04', name: 'Boia dulce', unit: 'g' },
    { id: 'ing-05', name: 'Piper negru măcinat', unit: 'g' },
    { id: 'ing-06', name: 'Cimbru uscat', unit: 'g' },
    { id: 'ing-07', name: 'Usturoi granulat', unit: 'g' },
    { id: 'ing-08', name: 'Ulei floarea soarelui', unit: 'ml' },
    { id: 'ing-09', name: 'Sos BBQ bază', unit: 'ml' },
    { id: 'ing-10', name: 'Miere', unit: 'g' },
    { id: 'ing-11', name: 'Oțet de mere', unit: 'ml' },
  ],

  recipes: [
    { id: 'rec-wings', name: 'Wings sous vide', category: 'Sous vide', current_version_id: 'ver-wings-2' },
    { id: 'rec-pulpe', name: 'Pulpe dezosate sous vide', category: 'Sous vide', current_version_id: 'ver-pulpe-1' },
    { id: 'rec-bbq', name: 'Glazură BBQ', category: 'Glazură / Finisare', current_version_id: 'ver-bbq-1' },
  ],

  recipe_versions: [
    {
      id: 'ver-wings-1', recipe_id: 'rec-wings', version_number: 1, created_at: daysAgo(40), created_by: USER_ANDREI,
      sous_vide_temp_c: 65, sous_vide_time_min: 90,
      cooling_protocol: 'Răcire rapidă în apă cu gheață, sub 4°C în maximum 90 de minute.',
      finishing_time_cold: '7 min la 190°C', finishing_time_hot: '4 min la 190°C',
      notes: 'Prima variantă. Se finisează cu Glazură BBQ.',
      estimated_portions: 20, shelf_life_days: 5,
    },
    {
      id: 'ver-wings-2', recipe_id: 'rec-wings', version_number: 2, created_at: daysAgo(12), created_by: USER_ANDREI,
      sous_vide_temp_c: 66, sous_vide_time_min: 105,
      cooling_protocol: 'Răcire rapidă în apă cu gheață, sub 4°C în maximum 90 de minute. Se verifică la centru cu termometru sondă.',
      finishing_time_cold: '7 min la 190°C', finishing_time_hot: '4 min la 190°C',
      notes: 'Temperatură urcată cu 1°C și timp mărit — textura era prea fermă la lotul precedent. Se finisează cu Glazură BBQ.',
      estimated_portions: 20, shelf_life_days: 5,
    },
    {
      id: 'ver-pulpe-1', recipe_id: 'rec-pulpe', version_number: 1, created_at: daysAgo(30), created_by: USER_ANDREI,
      sous_vide_temp_c: 68, sous_vide_time_min: 150,
      cooling_protocol: 'Răcire rapidă în apă cu gheață, sub 4°C în maximum 90 de minute.',
      finishing_time_cold: '8 min la 190°C', finishing_time_hot: '5 min la 190°C',
      notes: 'Marinare peste noapte, sous vide a doua zi dimineață.',
      estimated_portions: 16, shelf_life_days: 5,
    },
    {
      id: 'ver-bbq-1', recipe_id: 'rec-bbq', version_number: 1, created_at: daysAgo(30), created_by: USER_ANDREI,
      sous_vide_temp_c: null, sous_vide_time_min: null,
      cooling_protocol: null, finishing_time_cold: null, finishing_time_hot: null,
      notes: 'Componentă de finisare. Rețetă separată ca să aibă cost urmăribil independent.',
      estimated_portions: 40, shelf_life_days: 14,
    },
  ],

  recipe_ingredients: [
    { id: 'ri-01', recipe_version_id: 'ver-wings-2', ingredient_id: 'ing-01', quantity: 5000, unit: 'g', is_primary: true },
    { id: 'ri-02', recipe_version_id: 'ver-wings-2', ingredient_id: 'ing-03', quantity: 90, unit: 'g', is_primary: false },
    { id: 'ri-03', recipe_version_id: 'ver-wings-2', ingredient_id: 'ing-04', quantity: 35, unit: 'g', is_primary: false },
    { id: 'ri-04', recipe_version_id: 'ver-wings-2', ingredient_id: 'ing-05', quantity: 12, unit: 'g', is_primary: false },
    { id: 'ri-05', recipe_version_id: 'ver-wings-2', ingredient_id: 'ing-07', quantity: 25, unit: 'g', is_primary: false },
    { id: 'ri-06', recipe_version_id: 'ver-wings-2', ingredient_id: 'ing-08', quantity: 120, unit: 'ml', is_primary: false },

    { id: 'ri-07', recipe_version_id: 'ver-wings-1', ingredient_id: 'ing-01', quantity: 5000, unit: 'g', is_primary: true },
    { id: 'ri-08', recipe_version_id: 'ver-wings-1', ingredient_id: 'ing-03', quantity: 80, unit: 'g', is_primary: false },

    { id: 'ri-09', recipe_version_id: 'ver-pulpe-1', ingredient_id: 'ing-02', quantity: 4000, unit: 'g', is_primary: true },
    { id: 'ri-10', recipe_version_id: 'ver-pulpe-1', ingredient_id: 'ing-03', quantity: 72, unit: 'g', is_primary: false },
    { id: 'ri-11', recipe_version_id: 'ver-pulpe-1', ingredient_id: 'ing-06', quantity: 8, unit: 'g', is_primary: false },
    { id: 'ri-12', recipe_version_id: 'ver-pulpe-1', ingredient_id: 'ing-07', quantity: 20, unit: 'g', is_primary: false },

    { id: 'ri-13', recipe_version_id: 'ver-bbq-1', ingredient_id: 'ing-09', quantity: 1000, unit: 'ml', is_primary: true },
    { id: 'ri-14', recipe_version_id: 'ver-bbq-1', ingredient_id: 'ing-10', quantity: 180, unit: 'g', is_primary: false },
    { id: 'ri-15', recipe_version_id: 'ver-bbq-1', ingredient_id: 'ing-11', quantity: 60, unit: 'ml', is_primary: false },
  ],

  production_logs: [
    {
      id: 'log-01', recipe_version_id: 'ver-wings-2', location_id: LOC_CENTRU, user_id: USER_OPERATOR,
      created_at: daysAgo(3, 8), started_at: daysAgo(4, 20), finished_at: daysAgo(3, 11),
      batch_size: 5400, actual_temp_c: 66, actual_time_min: 105, portions_produced: 22,
    },
    {
      id: 'log-02', recipe_version_id: 'ver-pulpe-1', location_id: LOC_CENTRU, user_id: USER_OPERATOR,
      created_at: daysAgo(2, 8), started_at: daysAgo(3, 21), finished_at: daysAgo(2, 12),
      batch_size: 4200, actual_temp_c: 68, actual_time_min: 150, portions_produced: 17,
    },
    {
      id: 'log-03', recipe_version_id: 'ver-bbq-1', location_id: LOC_CENTRU, user_id: USER_MANAGER,
      created_at: daysAgo(2, 14), started_at: daysAgo(2, 14), finished_at: daysAgo(2, 15),
      batch_size: 1000, actual_temp_c: null, actual_time_min: null, portions_produced: 40,
    },
    {
      id: 'log-04', recipe_version_id: 'ver-wings-2', location_id: LOC_CENTRU, user_id: USER_OPERATOR,
      created_at: daysAgo(0, 7), started_at: daysAgo(1, 20), finished_at: null,
      batch_size: 5100, actual_temp_c: null, actual_time_min: null, portions_produced: null,
    },
  ],

  haccp_logs: [
    { id: 'hc-01', production_log_id: 'log-01', checkpoint_name: 'Temperatură la intrare sous vide', temp_c: 4, timestamp: daysAgo(3, 8) },
    { id: 'hc-02', production_log_id: 'log-01', checkpoint_name: 'Temperatură la ieșire din baie', temp_c: 66, timestamp: daysAgo(3, 10) },
    { id: 'hc-03', production_log_id: 'log-01', checkpoint_name: 'Răcire rapidă — sub 4°C', temp_c: 3, timestamp: daysAgo(3, 11) },
    { id: 'hc-04', production_log_id: 'log-02', checkpoint_name: 'Temperatură la intrare sous vide', temp_c: 4, timestamp: daysAgo(2, 8) },
    { id: 'hc-05', production_log_id: 'log-02', checkpoint_name: 'Răcire rapidă — sub 4°C', temp_c: 3, timestamp: daysAgo(2, 12) },
    { id: 'hc-06', production_log_id: 'log-04', checkpoint_name: 'Temperatură la intrare sous vide', temp_c: 4, timestamp: daysAgo(0, 7) },
  ],

  stock_movements: [
    { id: 'sm-01', recipe_id: 'rec-wings', location_id: LOC_CENTRU, quantity: 22, movement_type: 'productie', production_log_id: 'log-01', notes: null, created_at: daysAgo(3, 11) },
    { id: 'sm-02', recipe_id: 'rec-pulpe', location_id: LOC_CENTRU, quantity: 17, movement_type: 'productie', production_log_id: 'log-02', notes: null, created_at: daysAgo(2, 12) },
    { id: 'sm-03', recipe_id: 'rec-bbq', location_id: LOC_CENTRU, quantity: 40, movement_type: 'productie', production_log_id: 'log-03', notes: null, created_at: daysAgo(2, 15) },
    { id: 'sm-04', recipe_id: 'rec-wings', location_id: LOC_CENTRU, quantity: -10, movement_type: 'transfer_out', production_log_id: null, notes: 'Transfer la Drunken Rat', created_at: daysAgo(2, 16) },
    { id: 'sm-05', recipe_id: 'rec-wings', location_id: LOC_DRUNKEN, quantity: 10, movement_type: 'transfer_in', production_log_id: null, notes: 'Transfer de la centru', created_at: daysAgo(2, 16) },
    { id: 'sm-06', recipe_id: 'rec-pulpe', location_id: LOC_CENTRU, quantity: -8, movement_type: 'transfer_out', production_log_id: null, notes: 'Transfer la Astur', created_at: daysAgo(1, 10) },
    { id: 'sm-07', recipe_id: 'rec-pulpe', location_id: LOC_ASTUR, quantity: 8, movement_type: 'transfer_in', production_log_id: null, notes: 'Transfer de la centru', created_at: daysAgo(1, 10) },
  ],

  stock_par_levels: [
    { id: 'par-01', recipe_id: 'rec-wings', location_id: LOC_DRUNKEN, target_portions: 16, updated_by: USER_ANDREI, updated_at: daysAgo(5) },
    { id: 'par-02', recipe_id: 'rec-pulpe', location_id: LOC_DRUNKEN, target_portions: 12, updated_by: USER_ANDREI, updated_at: daysAgo(5) },
    { id: 'par-03', recipe_id: 'rec-pulpe', location_id: LOC_ASTUR, target_portions: 12, updated_by: USER_ANDREI, updated_at: daysAgo(5) },
  ],
}

export const IDS = { LOC_DRUNKEN, LOC_ASTUR, LOC_CENTRU, USER_ANDREI, USER_MANAGER, USER_OPERATOR }
