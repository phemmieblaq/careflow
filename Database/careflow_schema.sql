create table wards (
	id uuid primary key default gen_random_uuid(),
	name varchar(100) not null unique,
	is_active boolean not null default true,
	created_at timestamptz not null default now()
);

create table users (
	id uuid primary key default gen_random_uuid(),
	first_name varchar(100) not null,
	last_name varchar(100) not null,
	email varchar(100) not null unique,
	password_hash text not null,
	role varchar(30) not null
	 check (role in ('hca', 'nurse' , 'admin' ) ),
	is_active boolean  not null default true,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
	
)

create sequence patient_code_seq
 start with 1001
 increment by 1 ;


 create table patients(
	 patient_id uuid primary key default gen_random_uuid(),
	 patient_code varchar(30) not null unique
	 	default ('PT-' ||nextval('patient_code_seq')::text),

	 first_name varchar(100) not null,
	 last_name varchar(100) not null,
	 ward_id uuid not null references  wards(id),
	 status varchar(20) not null default 'active'
    	check (status in ('active', 'discharged', 'archived')),
	 created_at timestamptz not null default now(),
	 updated_at timestamptz not null default now()
	 )
create table patient_obs (
    obs_id uuid primary key default gen_random_uuid(),

    patient_id uuid not null references patients(patient_id),
    recorded_by uuid not null references users(id),

    respiratory_rate smallint not null
        check (respiratory_rate between 0 and 100),

    spo2 smallint not null
        check (spo2 between 0 and 100),

    supplemental_oxygen boolean not null,

    systolic_bp smallint not null
        check (systolic_bp between 0 and 300),

    pulse smallint not null
        check (pulse between 0 and 300),

    temperature numeric(4,1) not null
        check (temperature between 25.0 and 45.0),

    consciousness varchar(20) not null
        check (
            consciousness in (
                'alert',
                'new_confusion',
                'voice',
                'pain',
                'unresponsive'
            )
        ),

    news2_score smallint not null
        check (news2_score between 0 and 20),

    news2_version varchar(30) not null default 'news2_scale1_v1',

    observed_at timestamptz not null,
    created_at timestamptz not null default now()
);


create table escalations (
    escalation_id uuid primary key default gen_random_uuid(),

    obs_id uuid not null references patient_obs(obs_id),

    status varchar(20) not null default 'pending'
        check (status in (
            'pending',
            'acknowledged',
            'in_review',
            'closed'
        )),

    priority varchar(20) not null
        check (priority in ('low', 'medium', 'high', 'critical')),

    acknowledged_by uuid references users(id),
    acknowledged_at timestamptz,

    closed_by uuid references users(id),
    closed_at timestamptz,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    constraint acknowledgment_fields_together
        check (
            (acknowledged_by is null and acknowledged_at is null)
            or
            (acknowledged_by is not null and acknowledged_at is not null)
        ),

    constraint closure_fields_together
        check (
            (closed_by is null and closed_at is null)
            or
            (closed_by is not null and closed_at is not null)
        ),

    constraint closed_requires_closure
        check (
            status <> 'closed'
            or
            (closed_by is not null and closed_at is not null)
        )
);

create table handover_notes (
    handover_id uuid primary key default gen_random_uuid(),

    patient_id uuid not null references patients(patient_id),

    created_by uuid not null references users(id),

    note text not null
        check (length(trim(note)) > 0),

    priority varchar(20) not null default 'normal'
        check (priority in ('normal', 'urgent')),

    shift varchar(20) not null
        check (shift in ('morning', 'afternoon', 'night')),



    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

select current_database(), current_schema();
--         (select id from wards where name = 'Mayflower ward'));
	
-- -- select * from wards 
-- select * from patients