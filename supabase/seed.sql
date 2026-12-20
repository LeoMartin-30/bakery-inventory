-- Pilot bakery + a realistic French bakery catalogue. Idempotent: rerunning it changes nothing.
-- Prices HT are indicative orders of magnitude, to be replaced by the bakery's own supplier prices.
-- unit_price_ht and min_stock_alert are per stock_unit (per kg, or per counted unit).

insert into public.bakeries (slug, name) values ('pilote', 'Boulangerie pilote')
on conflict (slug) do nothing;

insert into public.products (bakery_id, sku, name, category, unit_type, stock_unit, nominal_weight_kg, unit_price_ht, min_stock_alert)
select b.id, p.sku, p.name, p.category, p.unit_type, p.stock_unit, p.nominal_weight_kg, p.unit_price_ht, p.min_stock_alert
from public.bakeries b
cross join (values
  -- flour (sacs de 25 kg)
  ('FAR-T45-25',    'Farine de gruau T45, sac 25 kg',                     'flour', 'bag', 'kg', 25.0, 1.05, 50.0),
  ('FAR-T55-25',    'Farine T55, sac 25 kg',                              'flour', 'bag', 'kg', 25.0, 0.85, 50.0),
  ('FAR-T65-25',    'Farine T65, sac 25 kg',                              'flour', 'bag', 'kg', 25.0, 0.90, 75.0),
  ('FAR-TRAD-25',   'Farine de tradition française Label Rouge, sac 25 kg','flour', 'bag', 'kg', 25.0, 1.10, 100.0),
  ('FAR-T80-25',    'Farine bise T80, sac 25 kg',                         'flour', 'bag', 'kg', 25.0, 1.15, 25.0),
  ('FAR-SEIG-25',   'Farine de seigle T130, sac 25 kg',                   'flour', 'bag', 'kg', 25.0, 1.20, 25.0),
  ('FAR-COMP-25',   'Farine complète T150, sac 25 kg',                    'flour', 'bag', 'kg', 25.0, 1.15, 25.0),
  ('FAR-CEREA-25',  'Mélange multi-céréales, sac 25 kg',                  'flour', 'bag', 'kg', 25.0, 1.80, 25.0),
  -- butter & dairy
  ('BEU-TOUR-10',   'Beurre de tourage AOP Charentes-Poitou 84 %, carton 10 kg (5 plaques de 2 kg)', 'butter_dairy', 'box', 'kg', 10.0, 9.50, 20.0),
  ('BEU-DOUX-10',   'Beurre doux AOP, carton 10 kg',                      'butter_dairy', 'box', 'kg', 10.0, 8.90, 10.0),
  ('CREME-35-6',    'Crème liquide 35 %, carton 6 × 1 L',                 'butter_dairy', 'box', 'kg', 6.0, 4.20, 6.0),
  ('LAIT-ENT-6',    'Lait entier UHT, carton 6 × 1 L',                    'butter_dairy', 'box', 'kg', 6.0, 1.10, 6.0),
  ('OEUF-30',       'Œufs frais calibre M, plateau de 30',                'butter_dairy', 'tray', 'unit', 1.8, 7.50, 4.0),
  ('FROM-EMM-1',    'Emmental râpé, sachet 1 kg',                         'butter_dairy', 'bag', 'kg', 1.0, 7.80, 2.0),
  -- sugar & chocolate
  ('SUC-SEMO-25',   'Sucre semoule, sac 25 kg',                           'sugar_chocolate', 'bag', 'kg', 25.0, 1.05, 25.0),
  ('SUC-GLACE-10',  'Sucre glace, sac 10 kg',                             'sugar_chocolate', 'bag', 'kg', 10.0, 1.60, 10.0),
  ('SUC-CASS-5',    'Sucre en grains (casson), sac 5 kg',                 'sugar_chocolate', 'bag', 'kg', 5.0, 2.40, 5.0),
  ('CHOC-NOIR-3',   'Pistoles chocolat noir Valrhona 66 %, sac 3 kg',     'sugar_chocolate', 'bag', 'kg', 3.0, 22.00, 6.0),
  ('CHOC-LAIT-3',   'Pistoles chocolat au lait Valrhona 40 %, sac 3 kg',  'sugar_chocolate', 'bag', 'kg', 3.0, 21.00, 3.0),
  ('CHOC-BAT-16',   'Bâtons chocolat boulanger 44 %, carton 1,6 kg (300 pièces)', 'sugar_chocolate', 'box', 'kg', 1.6, 12.50, 3.2),
  ('AMANDE-POU-5',  'Poudre d''amande blanchie, sac 5 kg',                'sugar_chocolate', 'bag', 'kg', 5.0, 11.00, 5.0),
  ('AMANDE-EFF-1',  'Amandes effilées, sachet 1 kg',                      'sugar_chocolate', 'bag', 'kg', 1.0, 13.00, 2.0),
  ('PRALINE-5',     'Praliné amande-noisette 50 %, seau 5 kg',            'sugar_chocolate', 'bucket', 'kg', 5.0, 14.00, 5.0),
  ('NAPPAGE-ABR-7', 'Nappage abricot, seau 7 kg',                         'sugar_chocolate', 'bucket', 'kg', 7.0, 4.50, 7.0),
  -- frozen
  ('SURG-FRAMB-1',  'Framboises entières surgelées IQF, sachet 1 kg',     'frozen', 'bag', 'kg', 1.0, 8.50, 2.0),
  ('SURG-PASSI-1',  'Purée de fruit de la passion surgelée, barquette 1 kg', 'frozen', 'tray', 'kg', 1.0, 9.50, 2.0),
  ('SURG-FEUIL-10', 'Pâte feuilletée pur beurre surgelée, carton 10 kg',  'frozen', 'box', 'kg', 10.0, 6.20, 10.0),
  -- packaging (counted in cartons)
  ('EMB-SAC-BAG',   'Sacs baguette kraft, carton de 1000',                'packaging', 'box', 'unit', null, 18.00, 2.0),
  ('EMB-SAC-VIEN',  'Sacs viennoiserie kraft, carton de 1000',            'packaging', 'box', 'unit', null, 24.00, 2.0),
  ('EMB-BOITE-24',  'Boîtes pâtissières 24 × 24 cm, carton de 50',        'packaging', 'box', 'unit', null, 22.00, 2.0),
  ('EMB-PAP-CUIS',  'Papier cuisson 40 × 60 cm, carton de 500 feuilles',  'packaging', 'box', 'unit', null, 28.00, 1.0),
  ('EMB-CAISSETTE', 'Caissettes plissées, carton de 1000',                'packaging', 'box', 'unit', null, 15.00, 1.0),
  -- other
  ('LEV-FRAI-500',  'Levure fraîche de boulanger, pain 500 g',            'other', 'unit', 'kg', 0.5, 3.20, 2.0),
  ('LEV-SECH-500',  'Levure sèche instantanée, paquet 500 g',             'other', 'unit', 'kg', 0.5, 9.00, 1.0),
  ('SEL-FIN-25',    'Sel fin, sac 25 kg',                                 'other', 'bag', 'kg', 25.0, 0.45, 10.0),
  ('AMEL-10',       'Améliorant de panification, sac 10 kg',              'other', 'bag', 'kg', 10.0, 3.80, 5.0),
  ('GRAIN-SES-5',   'Graines de sésame blond, sac 5 kg',                  'other', 'bag', 'kg', 5.0, 4.80, 2.0),
  ('GRAIN-PAV-1',   'Graines de pavot bleu, sachet 1 kg',                 'other', 'bag', 'kg', 1.0, 6.50, 1.0),
  ('MIEL-7',        'Miel toutes fleurs, seau 7 kg',                      'other', 'bucket', 'kg', 7.0, 9.00, 3.5),
  ('HUILE-TOUR-5',  'Huile de tournesol, bidon 5 L',                      'other', 'bucket', 'kg', 4.6, 2.40, 4.6)
) as p (sku, name, category, unit_type, stock_unit, nominal_weight_kg, unit_price_ht, min_stock_alert)
where b.slug = 'pilote'
on conflict (bakery_id, sku) do nothing;
