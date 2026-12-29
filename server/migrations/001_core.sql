CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email varchar(254) UNIQUE NOT NULL CHECK(email=lower(email)),
 name varchar(80) NOT NULL, password_hash text NOT NULL, auth_version integer NOT NULL DEFAULT 1,
 role text NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE session (
 sid varchar PRIMARY KEY, sess json NOT NULL, expire timestamp(6) NOT NULL
);
CREATE INDEX session_expiry ON session(expire);
CREATE INDEX session_owner ON session((sess->>'uid'));
CREATE TABLE reset_tokens (
 digest text PRIMARY KEY, user_id uuid NOT NULL UNIQUE REFERENCES users ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL
);
CREATE TABLE resumes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 name varchar(120) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,id)
);
CREATE INDEX resume_list ON resumes(user_id,updated_at DESC);
CREATE TABLE resume_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), resume_id uuid NOT NULL, user_id uuid NOT NULL,
 version integer NOT NULL CHECK(version>0), body text NOT NULL CHECK(length(body) BETWEEN 1 AND 60000),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,id), UNIQUE(resume_id,version),
 FOREIGN KEY (user_id,resume_id) REFERENCES resumes(user_id,id) ON DELETE CASCADE
);
CREATE TABLE analyses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 title varchar(120) NOT NULL, version_id uuid, score smallint NOT NULL CHECK(score BETWEEN 0 AND 100),
 algorithm text NOT NULL, job_hash text, report jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,id), FOREIGN KEY (user_id,version_id) REFERENCES resume_versions(user_id,id) ON DELETE SET NULL (version_id)
);
CREATE INDEX history_date ON analyses(user_id,created_at DESC);
CREATE INDEX history_score ON analyses(user_id,score DESC);
CREATE INDEX history_version ON analyses(version_id);
CREATE TABLE job_applications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 company varchar(120) NOT NULL, title varchar(120) NOT NULL, location varchar(150) NOT NULL DEFAULT '',
 url varchar(2048) NOT NULL DEFAULT '', applied_on date, deadline date,
 description text NOT NULL DEFAULT '', notes text NOT NULL DEFAULT '',
 status text NOT NULL CHECK(status IN ('Saved','Applied','Assessment','Interview','Offer','Rejected','Withdrawn')),
 version_id uuid, analysis_id uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (user_id,version_id) REFERENCES resume_versions(user_id,id) ON DELETE SET NULL (version_id),
 FOREIGN KEY (user_id,analysis_id) REFERENCES analyses(user_id,id) ON DELETE SET NULL (analysis_id)
);
CREATE INDEX job_activity ON job_applications(user_id,updated_at DESC);
CREATE INDEX job_status ON job_applications(user_id,status);
CREATE INDEX job_version ON job_applications(version_id);
CREATE INDEX job_analysis ON job_applications(analysis_id);
