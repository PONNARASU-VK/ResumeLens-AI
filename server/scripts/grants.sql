-- Run as migration owner against the application's dedicated database.
-- First create a login role named resumelens_app using your password manager.
GRANT USAGE ON SCHEMA public TO resumelens_app;
GRANT SELECT, DELETE ON users TO resumelens_app;
GRANT INSERT (name,email,password_hash), UPDATE (name,password_hash,updated_at,auth_version) ON users TO resumelens_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON session, reset_tokens, resumes, job_applications TO resumelens_app;
GRANT SELECT, INSERT ON resume_versions TO resumelens_app;
GRANT SELECT, INSERT, DELETE ON analyses TO resumelens_app;
