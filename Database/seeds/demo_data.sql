-- Optional local fixtures. No logins, passwords or clinical records.
BEGIN;

INSERT INTO wards (name)
VALUES ('Demo Ward 3'), ('Demo Ward 4')
ON CONFLICT DO NOTHING;

INSERT INTO patients (patient_code, first_name, last_name, ward_id, bed)
SELECT demo.code, demo.first_name, demo.last_name, w.id, demo.bed
FROM (VALUES
    ('DEMO-001', 'Alex', 'Lee', 'Demo Ward 3', 'A1'),
    ('DEMO-002', 'Taylor', 'James', 'Demo Ward 3', 'A2'),
    ('DEMO-003', 'Sam', 'River', 'Demo Ward 4', 'B1')
) AS demo(code, first_name, last_name, ward, bed)
JOIN wards w ON w.name = demo.ward AND w.is_active
ON CONFLICT DO NOTHING;

COMMIT;
