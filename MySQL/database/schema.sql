-- Schéma MySQL / MariaDB complet pour la plateforme CSSE-SADA · Tamimou Wane

CREATE TABLE IF NOT EXISTS classes (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  level INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subjects (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(160) NOT NULL UNIQUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS profiles (
  id VARCHAR(64) PRIMARY KEY,
  full_name VARCHAR(160) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  identifiant VARCHAR(64) NOT NULL UNIQUE,
  role ENUM('admin', 'teacher', 'student', 'surveillant') NOT NULL,
  class_id VARCHAR(64) NULL,
  track ENUM('ecole', 'renforcement') NULL,
  can_add_reinforcement TINYINT(1) NOT NULL DEFAULT 0,
  avatar MEDIUMTEXT NULL,
  subject VARCHAR(160) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX idx_profiles_role_class (role, class_id),
  CONSTRAINT fk_profiles_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_credentials (
  id VARCHAR(64) PRIMARY KEY,
  uid VARCHAR(64) NOT NULL UNIQUE,
  identifiant VARCHAR(64) NOT NULL UNIQUE,
  salt VARCHAR(128) NOT NULL,
  hash VARCHAR(128) NOT NULL,
  role ENUM('admin', 'teacher', 'student', 'surveillant') NOT NULL,
  student_password VARCHAR(160) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_cred_profile FOREIGN KEY (uid) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS teacher_class_assignments (
  id VARCHAR(128) PRIMARY KEY,
  teacher_id VARCHAR(64) NOT NULL,
  class_id VARCHAR(64) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_tca_teacher (teacher_id),
  INDEX idx_tca_class (class_id),
  CONSTRAINT fk_tca_teacher FOREIGN KEY (teacher_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_tca_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS courses (
  id VARCHAR(64) PRIMARY KEY,
  class_id VARCHAR(64) NOT NULL,
  teacher_id VARCHAR(64) NOT NULL,
  subject VARCHAR(160) NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  attachment_url MEDIUMTEXT NULL,
  attachment_name VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_courses_class_created (class_id, created_at DESC),
  CONSTRAINT fk_courses_teacher FOREIGN KEY (teacher_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS practice_exercises (
  id VARCHAR(64) PRIMARY KEY,
  class_id VARCHAR(64) NOT NULL,
  teacher_id VARCHAR(64) NOT NULL,
  subject VARCHAR(160) NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  attachment_url MEDIUMTEXT NULL,
  attachment_name VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_practice_class_created (class_id, created_at DESC),
  CONSTRAINT fk_practice_teacher FOREIGN KEY (teacher_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evaluations (
  id VARCHAR(64) PRIMARY KEY,
  class_id VARCHAR(64) NOT NULL,
  teacher_id VARCHAR(64) NOT NULL,
  subject VARCHAR(160) NULL,
  eval_type ENUM('devoir', 'controle', 'composition', 'examen') NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  planned_at DATETIME(3) NULL,
  attachment_url MEDIUMTEXT NULL,
  attachment_name VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_evaluations_teacher (teacher_id, created_at DESC),
  CONSTRAINT fk_eval_teacher FOREIGN KEY (teacher_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS exercises (
  id VARCHAR(64) PRIMARY KEY,
  class_id VARCHAR(64) NOT NULL,
  teacher_id VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  instruction TEXT NOT NULL,
  due_at DATETIME(3) NOT NULL,
  attachment_url MEDIUMTEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_exercises_class_due (class_id, due_at),
  CONSTRAINT fk_exercises_teacher FOREIGN KEY (teacher_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submissions (
  id VARCHAR(128) PRIMARY KEY,
  exercise_id VARCHAR(64) NOT NULL,
  student_id VARCHAR(64) NOT NULL,
  note TEXT NULL,
  attachment_url MEDIUMTEXT NULL,
  status ENUM('submitted', 'graded') NOT NULL DEFAULT 'submitted',
  grade DOUBLE NULL,
  feedback TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX idx_submissions_exercise (exercise_id),
  INDEX idx_submissions_student (student_id),
  CONSTRAINT fk_sub_exercise FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_student FOREIGN KEY (student_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS videos (
  id VARCHAR(64) PRIMARY KEY,
  teacher_id VARCHAR(64) NOT NULL,
  class_id VARCHAR(64) NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  url MEDIUMTEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_videos_teacher FOREIGN KEY (teacher_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS announcements (
  id VARCHAR(64) PRIMARY KEY,
  author_id VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_announcements_created (created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_requests (
  id VARCHAR(64) PRIMARY KEY,
  proposed_by VARCHAR(64) NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  class_id VARCHAR(64) NOT NULL,
  track ENUM('ecole', 'renforcement') NOT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gallery_items (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(200) NOT NULL DEFAULT '',
  image_url MEDIUMTEXT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_channels (
  id VARCHAR(64) PRIMARY KEY,
  kind VARCHAR(40) NOT NULL DEFAULT 'autre',
  label VARCHAR(160) NOT NULL,
  value VARCHAR(350) NOT NULL,
  position INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_requests (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(191) NOT NULL,
  phone VARCHAR(60) NULL,
  message TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS trash (
  id VARCHAR(64) PRIMARY KEY,
  table_name VARCHAR(64) NOT NULL,
  row_id VARCHAR(64) NOT NULL,
  payload JSON NOT NULL,
  deleted_by VARCHAR(64) NULL,
  deleted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_messages (
  id VARCHAR(64) PRIMARY KEY,
  sender_id VARCHAR(64) NOT NULL,
  sender_name VARCHAR(160) NOT NULL,
  recipient VARCHAR(128) NOT NULL,
  kind ENUM('text', 'file', 'voice') NOT NULL,
  text MEDIUMTEXT NULL,
  path MEDIUMTEXT NULL,
  mime_type VARCHAR(120) NULL,
  file_name VARCHAR(255) NULL,
  duration DOUBLE NULL,
  sent_at BIGINT NOT NULL,
  INDEX idx_staff_messages_at (sent_at ASC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mail_messages (
  id VARCHAR(64) PRIMARY KEY,
  thread_id VARCHAR(64) NOT NULL,
  from_id VARCHAR(64) NOT NULL,
  from_name VARCHAR(160) NOT NULL,
  from_role ENUM('admin', 'teacher', 'student') NOT NULL,
  to_id VARCHAR(64) NOT NULL,
  to_name VARCHAR(160) NOT NULL,
  to_role ENUM('admin', 'teacher', 'student') NOT NULL,
  subject VARCHAR(200) NOT NULL,
  body MEDIUMTEXT NOT NULL,
  priority ENUM('normal', 'important', 'urgent', 'info', 'rappel') NOT NULL DEFAULT 'normal',
  read_by_recipient TINYINT(1) NOT NULL DEFAULT 0,
  deleted_by_sender TINYINT(1) NOT NULL DEFAULT 0,
  deleted_by_recipient TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_mail_to (to_id, created_at DESC),
  INDEX idx_mail_from (from_id, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_settings (
  user_id VARCHAR(64) PRIMARY KEY,
  theme VARCHAR(16) NOT NULL DEFAULT 'light',
  accent VARCHAR(16) NOT NULL DEFAULT 'green',
  font_scale INT NOT NULL DEFAULT 100,
  email_announcements TINYINT(1) NOT NULL DEFAULT 1,
  email_grades TINYINT(1) NOT NULL DEFAULT 1,
  signature VARCHAR(255) NULL,
  announcement_limit INT NULL,
  CONSTRAINT fk_user_settings_profile FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS app_settings (
  id VARCHAR(16) PRIMARY KEY,
  max_note_length INT NOT NULL DEFAULT 500,
  max_announcement_length INT NOT NULL DEFAULT 2000,
  contact_email VARCHAR(191) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stored_files (
  id VARCHAR(64) PRIMARY KEY,
  kind ENUM('upload', 'media') NOT NULL,
  content_bytes LONGBLOB NULL,
  data_url LONGTEXT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  category VARCHAR(40) NOT NULL,
  owner_id VARCHAR(64) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO classes (id, name, level) VALUES
  ('seconde-s', 'Seconde S', 2),
  ('premiere-s1', 'Première S1', 1),
  ('premiere-s2', 'Première S2', 1),
  ('terminale-s1', 'Terminale S1', 0),
  ('terminale-s2', 'Terminale S2', 0);

INSERT IGNORE INTO app_settings (id, max_note_length, max_announcement_length, contact_email)
VALUES ('1', 500, 2000, NULL);

INSERT IGNORE INTO profiles (id, full_name, email, identifiant, role, class_id, track, can_add_reinforcement, avatar, subject)
VALUES ('admin', 'Administration CSSE-SADA', 'admin@csse-sada.sn', 'admin', 'admin', NULL, NULL, 1, 'catalog:admin:01', NULL);

INSERT IGNORE INTO auth_credentials (id, uid, identifiant, salt, hash, role)
VALUES (
  'admin',
  'admin',
  'admin',
  'c7ddedcc138b3d0f2f2835557d9d6e52',
  'fb9e93d9be6b2a1a31f10b8a781284bf7feaefbc2594708579a4164daa0bbe89',
  'admin'
);
