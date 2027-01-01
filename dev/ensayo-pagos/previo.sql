create temp table initial_fees as select id,bm_pinto.registration_membership_payment_plan(id) as plan from bm_pinto.registration_tests;
create temp table initial_activities as select id,bm_pinto.activity_balance_200(id) as balance from bm_pinto.activity_parties_200;
create temp table initial_refs as select id,reference,payment_status from bm_pinto.orders;
create temp table initial_files as select id,name,bucket_id,metadata from storage.objects;
create temp table initial_archive as select * from archivo.fuentes;
