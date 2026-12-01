-- Persist the public class directory and album assets currently bundled with the frontend.
alter table public.graduates
  add column if not exists registration_number text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'graduates_registration_number_format_check'
      and conrelid = 'public.graduates'::regclass
  ) then
    alter table public.graduates
      add constraint graduates_registration_number_format_check
      check (registration_number is null or registration_number ~ '^[0-9]{8,20}$') not valid;
  end if;
end;
$$;

create unique index if not exists graduates_registration_number_unique_idx
  on public.graduates (registration_number)
  where registration_number is not null;

insert into public.graduates (full_name, slug, registration_number, programme, graduation_year, photo_url, personal_message, entry_year, study_years, is_featured, approval_status)
values
  ('PATRICK DAUDI ABICHI', 'patrick-daudi-abichi', '22171356041', 'Bachelor of Science in Computer Science', 2026, '/graduates/22171356041.webp', 'A future-ready journey begins here.', 2022, 4, false, 'approved'),
  ('DANIEL EMMANUEL MUTEMI', 'daniel-emmanuel-mutemi', '23171356001', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356001.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ESTER YOHANA MJENDA', 'ester-yohana-mjenda', '23171356002', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356002.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('Kassim ', '23171356005', '23171356005', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356005.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('John Allen', '23171356006', '23171356006', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356006.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('RAMADHAN MOHAMED ABDALLAH', 'ramadhan-mohamed-abdallah', '23171356007', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356007.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('BENJAMIN EDWARD', 'benjamin-edward', '23171356010', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356010.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('MUSA HAMISI', 'musa-hamisi', '23171356011', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356011.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('JOYCE VENANCE KIMARIO', 'joyce-venance-kimario', '23171356012', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356012.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('KELLY BENITO DICKSON', 'kelly-benito-dickson', '23171356014', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356014.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ERICK STEVEN KARUGILA', 'erick-steven-karugila', '23171356015', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356015.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('GENES J MADUHU', 'genes-j-maduhu', '23171356017', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356017.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('RAHMAN MAULID MWINYI', 'rahman-maulid-mwinyi', '23171356018', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356018.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ELIEZA MWAKYOMA', 'elieza-mwakyoma', '23171356019', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356019.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('DENIS JOSEPH MSAFIRI', 'denis-joseph-msafiri', '23171356020', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356020.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('TONNY JONAS MAKIGI', 'tonny-jonas-makigi', '23171356021', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356021.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ZUHURA ZAHORO MARUNGA', 'zuhura-zahoro-marunga', '23171356022', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356022.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('EMILIANA HAMISI BALAMA', 'emiliana-hamisi-balama', '23171356023', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356023.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('CONSOLATHA FRANCIS MASAO', 'consolatha-francis-masao', '23171356024', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356024.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('SALHA MUSSA OMARY', 'salha-mussa-omary', '23171356025', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356025.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('SAMWELI APOLINARY MASHIMBI', 'samweli-apolinary-mashimbi', '23171356026', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356026.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('Haggai Kilupa', '23171356027', '23171356027', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356027.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ILUMINATHA BARNABA MATONYA', 'iluminatha-barnaba-matonya', '23171356028', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356028.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('CHARLES KENNEDY RWECHUNGURA', 'charles-kennedy-rwechungura', '23171356029', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356029.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('JOSEPH ALFRED GAMBE', 'joseph-alfred-gambe', '23171356030', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356030.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('NICE ATHUMANI MUSHI', 'nice-athumani-mushi', '23171356031', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356031.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('DICKSON EDWARD SILAYO', 'dickson-edward-silayo', '23171356032', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356032.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('STEVEN TIMOTHY MSONGOLE', 'steven-timothy-msongole', '23171356033', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356033.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('CHRISTOPHER JOACHIM TURUKA', 'christopher-joachim-turuka', '23171356035', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356035.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('GLORIA PAMACK NYONI', 'gloria-pamack-nyoni', '23171356036', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356036.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('"NYANG''WA DAUD KULWA"', 'nyangwa-daud-kulwa', '23171356039', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356039.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('NASRA ABDALAH SHARIPH', 'nasra-abdalah-shariph', '23171356040', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356040.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('SHUKURANI M IREMA', 'shukurani-m-irema', '23171356041', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356041.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('TABIANA VITUS MSAKA', 'tabiana-vitus-msaka', '23171356042', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356042.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('HAMFREY IDIFOSY MLOMO', 'hamfrey-idifosy-mlomo', '23171356043', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356043.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('LUQMAN ABDI ALI', 'luqman-abdi-ali', '23171356045', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356045.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('EMANUEL LUDWING NGAKOKA', 'emanuel-ludwing-ngakoka', '23171356046', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356046.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('BENARD KAHAYI BARAKA', 'benard-kahayi-baraka', '23171356047', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356047.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('MICHAEL S MALIMA', 'michael-s-malima', '23171356048', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356048.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('GILBERTY HOMBO MVUNGI', 'gilberty-hombo-mvungi', '23171356049', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356049.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('AMONI MEGABE MUGANDA', 'amoni-megabe-muganda', '23171356051', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356051.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('NOEL AUDAX KUTAGA', 'noel-audax-kutaga', '23171356052', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356052.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('JOYCE FAHAMUEL WILDAD', 'joyce-fahamuel-wildad', '23171356053', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356053.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('PAUL LUCAS MAGUTA', 'paul-lucas-maguta', '23171356054', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356054.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('JEMA WOLTER MKONYI', 'jema-wolter-mkonyi', '23171356055', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356055.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('SARA MACMILIAN JONATHAN', 'sara-macmilian-jonathan', '23171356056', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356056.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('SAMWEL A MHANZI', 'samwel-a-mhanzi', '23171356057', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356057.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('MKAMA MAGAI', 'mkama-magai', '23171356058', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356058.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('SHAMILA OMARI MWENDA', 'shamila-omari-mwenda', '23171356059', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356059.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('EVA NAMALA KAIZA', 'eva-namala-kaiza', '23171356061', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356061.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ELIAS SYLVESTER MSALIKE', 'elias-sylvester-msalike', '23171356066', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356066.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('JOYCE FEDRICK DAVID', 'joyce-fedrick-david', '23171356067', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356067.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('LEONARD KWOLESHA SENGOMA', 'leonard-kwolesha-sengoma', '23171356068', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356068.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('FRANCISCA FRANCIS KAPOSO', 'francisca-francis-kaposo', '23171356069', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356069.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('SIBONA IDDI NKANABO', 'sibona-iddi-nkanabo', '23171356070', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356070.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('MARIEJEANNE P GAREYA', 'mariejeanne-p-gareya', '23171356071', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356071.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('"EDWARD NG''WANATUDO ROBERT"', 'edward-ngwanatudo-robert', '23171356073', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356073.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('DONALD JAPHET STOBINGI', 'donald-japhet-stobingi', '23171356074', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356074.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('HILALI HAMADI YAHYA', 'hilali-hamadi-yahya', '23171356076', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356076.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('JOSEPH JULIUS MWITA', 'joseph-julius-mwita', '23171356077', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356077.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('HAPPINESS M MPAZI', 'happiness-m-mpazi', '23171356078', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356078.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('GREGORY MATHIAS TILIA', 'gregory-mathias-tilia', '23171356079', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356079.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ISAACK J LUKUMAY', 'isaack-j-lukumay', '23171356080', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356080.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('KAREN NYASINDE MGABO', 'karen-nyasinde-mgabo', '23171356081', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356081.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('IRENE FELIX KIMARIO', 'irene-felix-kimario', '23171356082', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356082.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('CLETUS FAUSTINE KIWAMBO', 'cletus-faustine-kiwambo', '23171356084', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356084.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('KELVIN MJWAHUKI REVOCATUS', 'kelvin-mjwahuki-revocatus', '23171356085', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356085.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ANITHA E HUMBO', 'anitha-e-humbo', '23171356086', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356086.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('RENARDA ROBERT PATRICK', 'renarda-robert-patrick', '23171356087', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356087.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('NAJLA MOHAMED NASSORO', 'najla-mohamed-nassoro', '23171356093', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356093.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('RAHEL RAPHAEL YOTHAM', 'rahel-raphael-yotham', '23171356094', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356094.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('JONAS TUMAIN JOHN', 'jonas-tumain-john', '23171356096', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356096.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('DANIEL JOHN ROBERT', 'daniel-john-robert', '23171356097', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356097.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('LEVINA KALEBI CHIFIE', 'levina-kalebi-chifie', '23171356099', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356099.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('EDSON MCHUNGUZI LUKIZA', 'edson-mchunguzi-lukiza', '23171356100', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356100.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('GABRIEL KAZINJA GILBERT', 'gabriel-kazinja-gilbert', '23171356101', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356101.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('SHOMA ISAYA LIMBU', 'shoma-isaya-limbu', '23171356103', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356103.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('RASHID HARUNA MOHAMED', 'rashid-haruna-mohamed', '23171356105', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356105.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('HAPPYNESS LIVINGSTONE LYIMO', 'happyness-livingstone-lyimo', '23171356106', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356106.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('MOSES IGNATUS WABUKUNDI', 'moses-ignatus-wabukundi', '23171356107', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356107.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ALLY MOHAMED OMARY', 'ally-mohamed-omary', '23171356109', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356109.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ERIKI FANUELI KITILIA', 'eriki-fanueli-kitilia', '23171356110', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356110.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('DIARO GOZIBERT MALINZI', 'diaro-gozibert-malinzi', '23171356112', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356112.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ALES KEFAS MSONGOLE', 'ales-kefas-msongole', '23171356113', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356113.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('MARY CHACHA KEHENGU', 'mary-chacha-kehengu', '23171356114', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356114.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('JOHN EMMANUEL MAGAI', 'john-emmanuel-magai', '23171356116', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356116.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('BRIAN ASSENGA', 'brian-assenga', '23171356118', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356118.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ADELA JULIUS MBUGHI', 'adela-julius-mbughi', '23171356122', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356122.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('FESTO - JOHN', 'festo-john', '23171356123', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356123.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('MADUSI N NKURUKWA', 'madusi-n-nkurukwa', '23171356124', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356124.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('KHAMISI SULEIMAN KHAMISI', 'khamisi-suleiman-khamisi', '23171356126', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356126.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('SAMUEL ISAAC PONDA', 'samuel-isaac-ponda', '23171356127', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356127.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('FREDERICK JEROME FRANCIS', 'frederick-jerome-francis', '23171356128', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356128.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('NESTORY NJINGO KITOGWA', 'nestory-njingo-kitogwa', '23171356129', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356129.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('HEDRICK BUKWIMBA ABEL', 'hedrick-bukwimba-abel', '23171356130', 'Bachelor of Science in Computer Science', 2026, '/graduates/23171356130.webp', 'A future-ready journey begins here.', 2023, 3, false, 'approved'),
  ('ALEX BUPAMBA ROBERT', 'alex-bupamba-robert', '22171356002', 'Bachelor of Science in Computer Science', 2026, '/graduates/22171356002.webp', 'A future-ready journey begins here.', 2022, 4, false, 'approved'),
  ('HAMISI MEDSON SADI', 'hamisi-medson-sadi', '21171356003', 'Bachelor of Science in Computer Science', 2026, '/graduates/21171356003.webp', 'A future-ready journey begins here.', 2021, 5, false, 'approved')
on conflict (slug) do update set
  registration_number = excluded.registration_number,
  full_name = excluded.full_name,
  programme = excluded.programme,
  graduation_year = excluded.graduation_year,
  photo_url = excluded.photo_url,
  personal_message = excluded.personal_message,
  entry_year = excluded.entry_year,
  study_years = excluded.study_years,
  is_featured = excluded.is_featured,
  approval_status = 'approved';

create unique index if not exists graduation_memories_seed_media_url_idx
  on public.graduation_memories (media_url)
  where media_url like '/memories/memory-%.webp';

insert into public.graduation_memories (media_url, caption, approval_status)
values
  ('/memories/memory-01.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-02.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-03.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-04.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-05.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-06.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-07.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-08.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-09.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-10.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-11.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-12.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-13.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-14.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-15.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-16.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-17.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-18.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-19.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-20.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-21.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-22.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-23.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-24.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-25.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-26.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved'),
  ('/memories/memory-27.webp', 'A shared memory from the St. Joseph University Class of 2026.', 'approved')
on conflict do nothing;
