\getenv app_password APP_PASSWORD
CREATE ROLE careflow_app LOGIN PASSWORD :'app_password';
GRANT USAGE ON SCHEMA public TO careflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO careflow_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO careflow_app;
