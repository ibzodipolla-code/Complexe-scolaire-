import express, { type Express } from 'express';
import crypto from 'node:crypto';
import { createSessionToken, requireAuth, requireRole, type AuthedRequest } from './auth.ts';
import { query, withTransaction } from './db.ts';
import {
  generateSalt,
  hashPassword,
  normalizeIdentifier,
  pickRandomCatalogAvatar,
  verifyPassword,
} from './password.ts';

const SAFE_ID_RE = /^[a-z0-9_-]{1,64}$/;

function toIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function mapProfile(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    full_name: String(row.full_name ?? ''),
    email: String(row.email ?? ''),
    identifiant: String(row.identifiant ?? ''),
    role: String(row.role) as 'admin' | 'teacher' | 'student' | 'surveillant',
    class_id: row.class_id ? String(row.class_id) : null,
    track: (row.track === 'ecole' || row.track === 'renforcement' ? row.track : null) as
      | 'ecole'
      | 'renforcement'
      | null,
    can_add_reinforcement: row.can_add_reinforcement === true,
    avatar: row.avatar ? String(row.avatar) : null,
    subject: row.subject ? String(row.subject) : null,
  };
}

function defaultUserSettings(): {
  theme: 'light' | 'dark';
  accent: 'green' | 'blue' | 'slate';
  font_scale: number;
  email_announcements: boolean;
  email_grades: boolean;
  signature: string | null;
  announcement_limit: number | null;
} {
  return {
    theme: 'light',
    accent: 'green',
    font_scale: 100,
    email_announcements: true,
    email_grades: true,
    signature: null,
    announcement_limit: null,
  };
}

async function deleteStoredResource(pathOrUrl: string | null | undefined): Promise<void> {
  if (!pathOrUrl || pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://') || pathOrUrl.startsWith('data:')) {
    return;
  }
  const id = pathOrUrl.startsWith('media:') ? pathOrUrl.slice('media:'.length) : pathOrUrl;
  await query('DELETE FROM stored_files WHERE id = $1', [id]);
}

export function registerRoutes(app: Express): void {
  /* =============== Santé =============== */
  app.get('/api/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      res.json({ ok: true, backend: 'postgresql' });
    } catch {
      res.status(500).json({ ok: false, backend: 'postgresql' });
    }
  });

  /* =============== Endpoints publics =============== */
  app.get('/api/public/gallery', async (_req, res) => {
    const { rows } = await query(
      'SELECT id, title, image_url, position, active FROM gallery_items WHERE active = TRUE ORDER BY position ASC',
    );
    res.json({ items: rows });
  });

  app.get('/api/public/contact-channels', async (_req, res) => {
    const { rows } = await query(
      'SELECT id, kind, label, value, position FROM contact_channels ORDER BY position ASC',
    );
    res.json({ channels: rows });
  });

  app.post('/api/public/contact-requests', async (req, res) => {
    const body = req.body as { name?: string; email?: string; phone?: string | null; message?: string };
    const name = String(body.name ?? '').trim().slice(0, 120);
    const email = String(body.email ?? '').trim().slice(0, 160);
    const phone = body.phone ? String(body.phone).trim().slice(0, 40) : null;
    const message = String(body.message ?? '').trim().slice(0, 3000);
    if (!name || !email || !message) {
      res.status(400).json({ error: 'Renseignez votre nom, e-mail et message.' });
      return;
    }
    await query(
      'INSERT INTO contact_requests (id, name, email, phone, message) VALUES ($1, $2, $3, $4, $5)',
      [crypto.randomUUID(), name, email, phone, message],
    );
    res.status(201).json({ ok: true });
  });

  /* =============== Authentification =============== */
  app.post('/api/auth/login', async (req, res) => {
    const body = req.body as { identifiant?: string; password?: string };
    const cleanId = normalizeIdentifier(String(body.identifiant ?? ''));
    const password = String(body.password ?? '');
    if (!cleanId || !password || !SAFE_ID_RE.test(cleanId)) {
      res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
      return;
    }

    const credRes = await query(
      'SELECT uid, salt, hash, role FROM auth_credentials WHERE id = $1 OR identifiant = $1 LIMIT 1',
      [cleanId],
    );
    const cred = credRes.rows[0];
    if (!cred || !verifyPassword(password, String(cred.salt), String(cred.hash))) {
      res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
      return;
    }
    const profRes = await query('SELECT * FROM profiles WHERE id = $1 LIMIT 1', [cred.uid]);
    const row = profRes.rows[0];
    if (!row) {
      res.status(404).json({ error: 'Profil introuvable. Contactez l’administration.' });
      return;
    }
    const profile = mapProfile(row);
    const token = createSessionToken({
      uid: profile.id,
      identifiant: profile.identifiant,
      role: profile.role,
    });
    res.json({ profile, token });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/auth/password', requireAuth, async (req: AuthedRequest, res) => {
    const newPassword = String((req.body as { newPassword?: string }).newPassword ?? '').trim();
    if (newPassword.length < 4) {
      res.status(400).json({ error: '4 caractères minimum.' });
      return;
    }
    const uid = req.auth!.uid;
    const salt = generateSalt();
    const hash = hashPassword(newPassword, salt);
    await query(
      `UPDATE auth_credentials
       SET salt = $1, hash = $2, student_password = CASE WHEN role = 'student' THEN $3 ELSE student_password END, updated_at = NOW()
       WHERE uid = $4 OR id = $4`,
      [salt, hash, newPassword, uid],
    );
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile/name', requireAuth, async (req: AuthedRequest, res) => {
    const fullName = String((req.body as { fullName?: string }).fullName ?? '').trim().slice(0, 120);
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Nom trop court.' });
      return;
    }
    await query('UPDATE profiles SET full_name = $1, updated_at = NOW() WHERE id = $2', [fullName, req.auth!.uid]);
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile/avatar', requireAuth, async (req: AuthedRequest, res) => {
    const avatar = String((req.body as { avatar?: string }).avatar ?? '');
    if (!avatar.startsWith('data:image/webp;base64,') || avatar.length > 1_200_000) {
      res.status(400).json({ error: 'Image WebP invalide ou trop volumineuse.' });
      return;
    }
    await query('UPDATE profiles SET avatar = $1, updated_at = NOW() WHERE id = $2', [avatar, req.auth!.uid]);
    res.json({ ok: true });
  });

  app.get('/api/profiles/:id', requireAuth, async (req, res) => {
    const { rows } = await query('SELECT * FROM profiles WHERE id = $1 LIMIT 1', [req.params.id]);
    res.json({ profile: rows[0] ? mapProfile(rows[0]) : null });
  });

  /* =============== Réglages =============== */
  app.get('/api/settings', requireAuth, async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    const [uRes, aRes] = await Promise.all([
      query('SELECT * FROM user_settings WHERE user_id = $1 LIMIT 1', [uid]),
      query('SELECT * FROM app_settings WHERE id = $1 LIMIT 1', ['1']),
    ]);
    const u = uRes.rows[0];
    const a = aRes.rows[0];
    res.json({
      user: u
        ? {
            theme: u.theme === 'dark' ? 'dark' : 'light',
            accent: u.accent === 'blue' || u.accent === 'slate' ? u.accent : 'green',
            font_scale: Number(u.font_scale ?? 100),
            email_announcements: u.email_announcements !== false,
            email_grades: u.email_grades !== false,
            signature: u.signature ? String(u.signature) : null,
            announcement_limit: u.announcement_limit !== null ? Number(u.announcement_limit) : null,
          }
        : defaultUserSettings(),
      app: a
        ? {
            max_note_length: Number(a.max_note_length ?? 500),
            max_announcement_length: Number(a.max_announcement_length ?? 2000),
            contact_email: a.contact_email ? String(a.contact_email) : null,
          }
        : { max_note_length: 500, max_announcement_length: 2000, contact_email: null },
    });
  });

  app.patch('/api/settings/user', requireAuth, async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    const patch = req.body as Partial<ReturnType<typeof defaultUserSettings>>;
    const existing = await query('SELECT * FROM user_settings WHERE user_id = $1 LIMIT 1', [uid]);
    const cur = existing.rows[0] ?? defaultUserSettings();
    const theme = patch.theme === 'dark' || patch.theme === 'light' ? patch.theme : String(cur.theme);
    const accent =
      patch.accent === 'green' || patch.accent === 'blue' || patch.accent === 'slate' ? patch.accent : String(cur.accent);
    const fontScale =
      typeof patch.font_scale === 'number' && patch.font_scale >= 80 && patch.font_scale <= 130
        ? Math.trunc(patch.font_scale)
        : Number(cur.font_scale ?? 100);
    const emailAnnouncements =
      typeof patch.email_announcements === 'boolean' ? patch.email_announcements : cur.email_announcements !== false;
    const emailGrades = typeof patch.email_grades === 'boolean' ? patch.email_grades : cur.email_grades !== false;
    const signature =
      patch.signature !== undefined ? (patch.signature ? String(patch.signature).slice(0, 200) : null) : cur.signature;
    const announcementLimit =
      patch.announcement_limit !== undefined ? patch.announcement_limit : cur.announcement_limit;

    await query(
      `INSERT INTO user_settings (user_id, theme, accent, font_scale, email_announcements, email_grades, signature, announcement_limit)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (user_id) DO UPDATE SET
         theme = EXCLUDED.theme,
         accent = EXCLUDED.accent,
         font_scale = EXCLUDED.font_scale,
         email_announcements = EXCLUDED.email_announcements,
         email_grades = EXCLUDED.email_grades,
         signature = EXCLUDED.signature,
         announcement_limit = EXCLUDED.announcement_limit`,
      [uid, theme, accent, fontScale, emailAnnouncements, emailGrades, signature, announcementLimit],
    );
    res.json({ ok: true });
  });

  app.patch('/api/settings/app', requireAuth, requireRole('admin'), async (req, res) => {
    const patch = req.body as { max_note_length?: number; max_announcement_length?: number; contact_email?: string | null };
    const existing = await query('SELECT * FROM app_settings WHERE id = $1 LIMIT 1', ['1']);
    const cur = existing.rows[0] ?? { max_note_length: 500, max_announcement_length: 2000, contact_email: null };
    const maxNote =
      typeof patch.max_note_length === 'number' && patch.max_note_length >= 100 && patch.max_note_length <= 5000
        ? Math.trunc(patch.max_note_length)
        : Number(cur.max_note_length);
    const maxAnn =
      typeof patch.max_announcement_length === 'number' &&
      patch.max_announcement_length >= 200 &&
      patch.max_announcement_length <= 10000
        ? Math.trunc(patch.max_announcement_length)
        : Number(cur.max_announcement_length);
    const contactEmail =
      patch.contact_email !== undefined
        ? patch.contact_email
          ? String(patch.contact_email).trim().slice(0, 160)
          : null
        : cur.contact_email;

    await query(
      `INSERT INTO app_settings (id, max_note_length, max_announcement_length, contact_email)
       VALUES ('1', $1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET
         max_note_length = EXCLUDED.max_note_length,
         max_announcement_length = EXCLUDED.max_announcement_length,
         contact_email = EXCLUDED.contact_email`,
      [maxNote, maxAnn, contactEmail],
    );
    res.json({ max_note_length: maxNote, max_announcement_length: maxAnn, contact_email: contactEmail });
  });

  /* =============== Référentiels partagés =============== */
  app.get('/api/subjects', requireAuth, async (_req, res) => {
    const { rows } = await query('SELECT id, name FROM subjects ORDER BY name ASC');
    res.json({ subjects: rows });
  });

  app.get('/api/students', requireAuth, requireRole('admin', 'teacher', 'surveillant'), async (req, res) => {
    const raw = typeof req.query.classIds === 'string' ? req.query.classIds : '';
    const filterIds = raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : null;
    const { rows } = filterIds && filterIds.length > 0
      ? await query('SELECT * FROM profiles WHERE role = $1 AND class_id = ANY($2::text[]) ORDER BY full_name ASC', [
          'student',
          filterIds,
        ])
      : await query('SELECT * FROM profiles WHERE role = $1 ORDER BY full_name ASC', ['student']);
    res.json({ students: rows.map(mapProfile) });
  });

  app.get('/api/teachers/:id/assignments', requireAuth, async (req, res) => {
    const { rows } = await query('SELECT class_id FROM teacher_class_assignments WHERE teacher_id = $1', [
      req.params.id,
    ]);
    res.json({ classIds: rows.map((r) => String(r.class_id)) });
  });

  app.post('/api/announcements', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
    const body = req.body as { title?: string; body?: string };
    const title = String(body.title ?? '').trim().slice(0, 200);
    const content = String(body.body ?? '').trim();
    if (!title || !content) {
      res.status(400).json({ error: 'Titre et message requis.' });
      return;
    }
    const appRes = await query('SELECT max_announcement_length FROM app_settings WHERE id = $1', ['1']);
    const maxLen = Number(appRes.rows[0]?.max_announcement_length ?? 2000);
    const id = crypto.randomUUID();
    const { rows } = await query(
      'INSERT INTO announcements (id, author_id, title, body) VALUES ($1, $2, $3, $4) RETURNING *',
      [id, req.auth!.uid, title, content.slice(0, maxLen)],
    );
    const row = rows[0];
    res.status(201).json({
      announcement: {
        id: String(row.id),
        author_id: String(row.author_id),
        title: String(row.title),
        body: String(row.body),
        created_at: toIso(row.created_at),
      },
    });
  });

  app.delete('/api/announcements/:id', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
    const result =
      req.auth!.role === 'admin'
        ? await query('DELETE FROM announcements WHERE id = $1', [req.params.id])
        : await query('DELETE FROM announcements WHERE id = $1 AND author_id = $2', [req.params.id, req.auth!.uid]);
    if (!result.rowCount) {
      res.status(404).json({ error: 'Annonce introuvable.' });
      return;
    }
    res.json({ ok: true });
  });

  /* =============== Administration =============== */
  app.get('/api/admin/workspace', requireAuth, requireRole('admin'), async (_req, res) => {
    const [stRes, tcRes, clRes, sbRes, anRes, rqRes] = await Promise.all([
      query('SELECT * FROM profiles WHERE role = $1 ORDER BY full_name ASC', ['student']),
      query('SELECT * FROM profiles WHERE role = $1 ORDER BY full_name ASC', ['teacher']),
      query('SELECT id, name, level FROM classes ORDER BY level DESC, name ASC'),
      query('SELECT id, name FROM subjects ORDER BY name ASC'),
      query('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 100'),
      query('SELECT * FROM student_requests WHERE status = $1 ORDER BY created_at DESC LIMIT 100', ['pending']),
    ]);
    res.json({
      students: stRes.rows.map(mapProfile),
      teachers: tcRes.rows.map(mapProfile),
      classes: clRes.rows.map((r) => ({ id: String(r.id), name: String(r.name), level: Number(r.level) })),
      subjects: sbRes.rows,
      announcements: anRes.rows.map((r) => ({
        id: String(r.id),
        author_id: String(r.author_id),
        title: String(r.title),
        body: String(r.body),
        created_at: toIso(r.created_at),
      })),
      requests: rqRes.rows.map((r) => ({
        id: String(r.id),
        proposed_by: String(r.proposed_by),
        full_name: String(r.full_name),
        class_id: String(r.class_id),
        track: r.track === 'renforcement' ? 'renforcement' : 'ecole',
        status: 'pending' as const,
        created_at: toIso(r.created_at),
      })),
    });
  });

  app.get('/api/admin/accounts/check/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const cleanId = normalizeIdentifier(req.params.id);
    const { rows } = await query(
      'SELECT 1 FROM profiles WHERE id = $1 UNION SELECT 1 FROM auth_credentials WHERE id = $1 OR identifiant = $1 LIMIT 1',
      [cleanId],
    );
    res.json({ taken: rows.length > 0 });
  });

  app.post('/api/admin/accounts', requireAuth, requireRole('admin'), async (req, res) => {
    const body = req.body as {
      identifiant?: string;
      password?: string;
      role?: 'student' | 'teacher';
      fullName?: string;
      classId?: string | null;
      track?: 'ecole' | 'renforcement' | null;
      subject?: string | null;
    };
    const cleanId = normalizeIdentifier(String(body.identifiant ?? ''));
    const password = String(body.password ?? '');
    const role = body.role === 'teacher' ? 'teacher' : 'student';
    const fullName = String(body.fullName ?? '').trim().slice(0, 120);
    if (!cleanId || !SAFE_ID_RE.test(cleanId) || password.length < 4 || fullName.length < 2) {
      res.status(400).json({ error: 'Données du compte invalides.' });
      return;
    }

    try {
      await withTransaction(async (client) => {
        const exists = await client.query('SELECT 1 FROM profiles WHERE id = $1 LIMIT 1', [cleanId]);
        if (exists.rows.length > 0) throw new Error('Cet identifiant est déjà utilisé.');
        const salt = generateSalt();
        const hash = hashPassword(password, salt);
        await client.query(
          `INSERT INTO profiles (id, full_name, email, identifiant, role, class_id, track, can_add_reinforcement, avatar, subject)
           VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, $8, $9)`,
          [
            cleanId,
            fullName,
            `${cleanId}@csse-sada.sn`,
            cleanId,
            role,
            role === 'student' ? body.classId ?? null : null,
            role === 'student' ? body.track ?? 'ecole' : null,
            pickRandomCatalogAvatar(role),
            role === 'teacher' ? body.subject?.trim() || null : null,
          ],
        );
        await client.query(
          `INSERT INTO auth_credentials (id, uid, identifiant, salt, hash, role, student_password)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [cleanId, cleanId, cleanId, salt, hash, role, role === 'student' ? password : null],
        );
      });
      res.status(201).json({ ok: true });
    } catch (error) {
      res.status(409).json({ error: error instanceof Error ? error.message : 'Conflit identifiant.' });
    }
  });

  app.post('/api/admin/accounts/:id/password', requireAuth, requireRole('admin'), async (req, res) => {
    const cleanId = normalizeIdentifier(req.params.id);
    const newPassword = String((req.body as { newPassword?: string }).newPassword ?? '').trim();
    if (newPassword.length < 4) {
      res.status(400).json({ error: '4 caractères minimum.' });
      return;
    }
    const profRes = await query('SELECT role FROM profiles WHERE id = $1 LIMIT 1', [cleanId]);
    const prof = profRes.rows[0];
    if (!prof) {
      res.status(400).json({ error: 'Compte introuvable.' });
      return;
    }
    if (prof.role === 'student') {
      res.status(400).json({ error: 'Seul l’élève peut modifier son mot de passe.' });
      return;
    }
    const salt = generateSalt();
    const hash = hashPassword(newPassword, salt);
    await query(
      `INSERT INTO auth_credentials (id, uid, identifiant, salt, hash, role)
       VALUES ($1, $1, $1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET salt = EXCLUDED.salt, hash = EXCLUDED.hash, updated_at = NOW()`,
      [cleanId, salt, hash, prof.role],
    );
    res.json({ ok: true });
  });

  app.get('/api/admin/accounts/:id/student-password', requireAuth, requireRole('admin'), async (req, res) => {
    const cleanId = normalizeIdentifier(req.params.id);
    const { rows } = await query('SELECT student_password FROM auth_credentials WHERE id = $1 OR uid = $1 LIMIT 1', [
      cleanId,
    ]);
    res.json({ password: rows[0]?.student_password ? String(rows[0].student_password) : null, error: null });
  });

  app.delete('/api/admin/accounts/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const targetId = req.params.id;
    if (!targetId || targetId === 'admin') {
      res.status(400).json({ error: 'Ce compte ne peut pas être supprimé.' });
      return;
    }
    await query('DELETE FROM profiles WHERE id = $1', [targetId]);
    res.json({ ok: true });
  });

  app.patch('/api/admin/profiles/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const body = req.body as {
      full_name?: string;
      subject?: string | null;
      class_id?: string | null;
      track?: 'ecole' | 'renforcement' | null;
      can_add_reinforcement?: boolean;
    };
    const existing = await query('SELECT * FROM profiles WHERE id = $1 LIMIT 1', [req.params.id]);
    const cur = existing.rows[0];
    if (!cur) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }
    const fullName =
      typeof body.full_name === 'string' && body.full_name.trim().length >= 2
        ? body.full_name.trim().slice(0, 120)
        : String(cur.full_name);
    const subject = body.subject !== undefined ? (body.subject ? String(body.subject).trim() : null) : cur.subject;
    const classId = body.class_id !== undefined ? body.class_id : cur.class_id;
    const track = body.track !== undefined ? body.track : cur.track;
    const canAddReinf =
      typeof body.can_add_reinforcement === 'boolean' ? body.can_add_reinforcement : cur.can_add_reinforcement === true;

    await query(
      `UPDATE profiles SET full_name = $1, subject = $2, class_id = $3, track = $4, can_add_reinforcement = $5, updated_at = NOW()
       WHERE id = $6`,
      [fullName, subject, classId, track, canAddReinf, req.params.id],
    );
    res.json({ ok: true });
  });

  app.put('/api/admin/teachers/:id/assignments', requireAuth, requireRole('admin'), async (req, res) => {
    const teacherId = req.params.id;
    const classIds = Array.isArray((req.body as { classIds?: string[] }).classIds)
      ? [...new Set((req.body as { classIds: string[] }).classIds.filter((c) => typeof c === 'string'))]
      : [];
    await withTransaction(async (client) => {
      await client.query('DELETE FROM teacher_class_assignments WHERE teacher_id = $1', [teacherId]);
      for (const classId of classIds) {
        await client.query(
          'INSERT INTO teacher_class_assignments (id, teacher_id, class_id) VALUES ($1, $2, $3)',
          [`${teacherId}_${classId}`, teacherId, classId],
        );
      }
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/subjects', requireAuth, requireRole('admin'), async (req, res) => {
    const rawName = String((req.body as { name?: string }).name ?? '').trim().replace(/\s+/g, ' ');
    if (rawName.length < 2) {
      res.status(400).json({ error: 'Nom de matière invalide.' });
      return;
    }
    const existing = await query('SELECT id, name FROM subjects WHERE LOWER(name) = LOWER($1) LIMIT 1', [rawName]);
    if (existing.rows[0]) {
      res.status(201).json({ subject: existing.rows[0] });
      return;
    }
    const slug =
      rawName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `matiere-${Date.now()}`;
    await query(
      'INSERT INTO subjects (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
      [slug, rawName],
    );
    res.status(201).json({ subject: { id: slug, name: rawName } });
  });

  app.post('/api/admin/classes', requireAuth, requireRole('admin'), async (req, res) => {
    const body = req.body as { name?: string; level?: number };
    const cleanName = String(body.name ?? '').trim().replace(/\s+/g, ' ');
    const level = Number(body.level ?? 0);
    if (!cleanName) {
      res.status(400).json({ error: 'Nom de classe requis.' });
      return;
    }
    const slug = cleanName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const id = `${slug || 'classe'}-${crypto.randomBytes(2).toString('hex')}`;
    await query('INSERT INTO classes (id, name, level) VALUES ($1, $2, $3)', [id, cleanName, level]);
    res.status(201).json({ classInfo: { id, name: cleanName, level } });
  });

  app.delete('/api/admin/classes/:id', requireAuth, requireRole('admin'), async (req, res) => {
    await query('DELETE FROM classes WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  });

  app.delete('/api/admin/student-requests/:id', requireAuth, requireRole('admin'), async (req, res) => {
    await query('DELETE FROM student_requests WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  });

  app.get('/api/admin/gallery', requireAuth, requireRole('admin'), async (_req, res) => {
    const { rows } = await query('SELECT id, title, image_url, position, active FROM gallery_items ORDER BY position ASC');
    res.json({ items: rows });
  });

  app.post('/api/admin/gallery', requireAuth, requireRole('admin'), async (req, res) => {
    const body = req.body as { title?: string; image_url?: string; position?: number };
    const title = String(body.title ?? '').trim().slice(0, 160);
    const imageUrl = String(body.image_url ?? '').trim();
    const position = Math.max(0, Number(body.position ?? 0));
    if (!imageUrl) {
      res.status(400).json({ error: 'URL de l’image requise.' });
      return;
    }
    const id = crypto.randomUUID();
    const { rows } = await query(
      'INSERT INTO gallery_items (id, title, image_url, position, active) VALUES ($1, $2, $3, $4, TRUE) RETURNING id, title, image_url, position, active',
      [id, title, imageUrl, position],
    );
    res.status(201).json({ item: rows[0] });
  });

  app.patch('/api/admin/gallery/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const body = req.body as { title?: string; image_url?: string; position?: number; active?: boolean };
    const existing = await query('SELECT * FROM gallery_items WHERE id = $1 LIMIT 1', [req.params.id]);
    const cur = existing.rows[0];
    if (!cur) {
      res.status(404).json({ error: 'Image introuvable.' });
      return;
    }
    await query(
      'UPDATE gallery_items SET title = $1, image_url = $2, position = $3, active = $4 WHERE id = $5',
      [
        body.title !== undefined ? String(body.title).trim().slice(0, 160) : cur.title,
        body.image_url !== undefined ? String(body.image_url).trim() : cur.image_url,
        typeof body.position === 'number' ? Math.max(0, body.position) : cur.position,
        typeof body.active === 'boolean' ? body.active : cur.active,
        req.params.id,
      ],
    );
    res.json({ ok: true });
  });

  app.get('/api/admin/contact-requests', requireAuth, requireRole('admin'), async (_req, res) => {
    const { rows } = await query('SELECT * FROM contact_requests ORDER BY created_at DESC');
    res.json({
      requests: rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        email: String(r.email),
        phone: r.phone ? String(r.phone) : null,
        message: String(r.message),
        created_at: toIso(r.created_at),
      })),
    });
  });

  app.delete('/api/admin/contact-requests/:id', requireAuth, requireRole('admin'), async (req, res) => {
    await query('DELETE FROM contact_requests WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  });

  app.post('/api/admin/contact-channels', requireAuth, requireRole('admin'), async (req, res) => {
    const body = req.body as { kind?: string; label?: string; value?: string; position?: number };
    const label = String(body.label ?? '').trim().slice(0, 120);
    const value = String(body.value ?? '').trim().slice(0, 300);
    if (!label || !value) {
      res.status(400).json({ error: 'Libellé et valeur requis.' });
      return;
    }
    const id = crypto.randomUUID();
    const { rows } = await query(
      'INSERT INTO contact_channels (id, kind, label, value, position) VALUES ($1, $2, $3, $4, $5) RETURNING id, kind, label, value, position',
      [id, String(body.kind ?? 'autre').slice(0, 40), label, value, Math.max(0, Number(body.position ?? 0))],
    );
    res.status(201).json({ channel: rows[0] });
  });

  app.patch('/api/admin/contact-channels/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const body = req.body as { kind?: string; label?: string; value?: string; position?: number };
    const existing = await query('SELECT * FROM contact_channels WHERE id = $1 LIMIT 1', [req.params.id]);
    const cur = existing.rows[0];
    if (!cur) {
      res.status(404).json({ error: 'Canal introuvable.' });
      return;
    }
    await query(
      'UPDATE contact_channels SET kind = $1, label = $2, value = $3, position = $4 WHERE id = $5',
      [
        body.kind !== undefined ? String(body.kind).slice(0, 40) : cur.kind,
        body.label !== undefined ? String(body.label).trim().slice(0, 120) : cur.label,
        body.value !== undefined ? String(body.value).trim().slice(0, 300) : cur.value,
        typeof body.position === 'number' ? Math.max(0, body.position) : cur.position,
        req.params.id,
      ],
    );
    res.json({ ok: true });
  });

  /* =============== Corbeille =============== */
  app.get('/api/admin/trash', requireAuth, requireRole('admin'), async (_req, res) => {
    const { rows } = await query('SELECT * FROM trash ORDER BY deleted_at DESC LIMIT 200');
    res.json({
      entries: rows.map((r) => ({
        id: String(r.id),
        table_name: String(r.table_name),
        row_id: String(r.row_id),
        payload: (r.payload as Record<string, unknown>) ?? {},
        deleted_by: r.deleted_by ? String(r.deleted_by) : null,
        deleted_at: toIso(r.deleted_at),
      })),
    });
  });

  app.post('/api/admin/trash/archive', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
    const { table, rowId } = req.body as { table?: string; rowId?: string };
    if (!rowId || (table !== 'announcements' && table !== 'gallery_items' && table !== 'contact_channels')) {
      res.status(400).json({ error: 'Paramètres invalides.' });
      return;
    }
    const found = await withTransaction(async (client) => {
      const selSql =
        table === 'announcements'
          ? 'SELECT * FROM announcements WHERE id = $1 LIMIT 1'
          : table === 'gallery_items'
            ? 'SELECT * FROM gallery_items WHERE id = $1 LIMIT 1'
            : 'SELECT * FROM contact_channels WHERE id = $1 LIMIT 1';
      const delSql =
        table === 'announcements'
          ? 'DELETE FROM announcements WHERE id = $1'
          : table === 'gallery_items'
            ? 'DELETE FROM gallery_items WHERE id = $1'
            : 'DELETE FROM contact_channels WHERE id = $1';
      const rowRes = await client.query(selSql, [rowId]);
      if (!rowRes.rows[0]) return false;
      await client.query(
        'INSERT INTO trash (id, table_name, row_id, payload, deleted_by) VALUES ($1, $2, $3, $4::jsonb, $5)',
        [crypto.randomUUID(), table, rowId, JSON.stringify(rowRes.rows[0]), req.auth!.uid],
      );
      await client.query(delSql, [rowId]);
      return true;
    });
    if (!found) {
      res.status(404).json({ error: 'L’élément n’a pas été trouvé.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/trash/:id/restore', requireAuth, requireRole('admin'), async (req, res) => {
    const ok = await withTransaction(async (client) => {
      const trRes = await client.query('SELECT * FROM trash WHERE id = $1 LIMIT 1', [req.params.id]);
      const entry = trRes.rows[0];
      if (!entry) return false;
      const p = (entry.payload as Record<string, unknown>) ?? {};
      if (entry.table_name === 'announcements') {
        await client.query(
          'INSERT INTO announcements (id, author_id, title, body, created_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING',
          [entry.row_id, String(p.author_id ?? 'admin'), String(p.title ?? ''), String(p.body ?? ''), toIso(p.created_at)],
        );
      } else if (entry.table_name === 'gallery_items') {
        await client.query(
          'INSERT INTO gallery_items (id, title, image_url, position, active, created_at) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING',
          [entry.row_id, String(p.title ?? ''), String(p.image_url ?? ''), Number(p.position ?? 0), p.active !== false, toIso(p.created_at)],
        );
      } else if (entry.table_name === 'contact_channels') {
        await client.query(
          'INSERT INTO contact_channels (id, kind, label, value, position, created_at) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING',
          [entry.row_id, String(p.kind ?? 'autre'), String(p.label ?? ''), String(p.value ?? ''), Number(p.position ?? 0), toIso(p.created_at)],
        );
      } else {
        return false;
      }
      await client.query('DELETE FROM trash WHERE id = $1', [req.params.id]);
      return true;
    });
    if (!ok) {
      res.status(400).json({ error: 'Ce type d’élément ne peut pas être restauré.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/admin/trash/:id', requireAuth, requireRole('admin'), async (req, res) => {
    await query('DELETE FROM trash WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  });

  /* =============== Espace Professeur =============== */
  app.get('/api/teacher/workspace', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const teacherId = req.auth!.uid;
    const [clRes, asRes, coRes, prRes, evRes, exRes, vdRes, anRes] = await Promise.all([
      query('SELECT id, name, level FROM classes ORDER BY level DESC, name ASC'),
      query('SELECT class_id FROM teacher_class_assignments WHERE teacher_id = $1', [teacherId]),
      query('SELECT * FROM courses WHERE teacher_id = $1 ORDER BY created_at DESC', [teacherId]),
      query('SELECT * FROM practice_exercises WHERE teacher_id = $1 ORDER BY created_at DESC', [teacherId]),
      query('SELECT * FROM evaluations WHERE teacher_id = $1 ORDER BY created_at DESC', [teacherId]),
      query('SELECT * FROM exercises WHERE teacher_id = $1 ORDER BY created_at DESC', [teacherId]),
      query('SELECT * FROM videos WHERE teacher_id = $1 ORDER BY created_at DESC', [teacherId]),
      query('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 100'),
    ]);

    const myClassIds = asRes.rows.map((r) => String(r.class_id));
    const stRes =
      myClassIds.length > 0
        ? await query('SELECT * FROM profiles WHERE role = $1 AND class_id = ANY($2::text[]) ORDER BY full_name ASC', [
            'student',
            myClassIds,
          ])
        : { rows: [] };

    const myExIds = exRes.rows.map((r) => String(r.id));
    const sbRes =
      myExIds.length > 0
        ? await query('SELECT * FROM submissions WHERE exercise_id = ANY($1::text[]) ORDER BY created_at DESC', [myExIds])
        : { rows: [] };

    const mapOpen = (r: Record<string, unknown>) => ({
      id: String(r.id),
      class_id: String(r.class_id),
      teacher_id: String(r.teacher_id),
      subject: r.subject ? String(r.subject) : null,
      title: String(r.title),
      description: r.description ? String(r.description) : null,
      attachment_url: r.attachment_url ? String(r.attachment_url) : null,
      attachment_name: r.attachment_name ? String(r.attachment_name) : null,
      created_at: toIso(r.created_at),
    });

    res.json({
      classes: clRes.rows.map((r) => ({ id: String(r.id), name: String(r.name), level: Number(r.level) })),
      myClassIds,
      students: stRes.rows.map(mapProfile),
      courses: coRes.rows.map(mapOpen),
      practiceExercises: prRes.rows.map(mapOpen),
      evaluations: evRes.rows.map((r) => ({
        id: String(r.id),
        class_id: String(r.class_id),
        teacher_id: String(r.teacher_id),
        subject: r.subject ? String(r.subject) : null,
        eval_type: String(r.eval_type) as 'devoir' | 'controle' | 'composition' | 'examen',
        title: String(r.title),
        description: r.description ? String(r.description) : null,
        planned_at: r.planned_at ? toIso(r.planned_at) : null,
        attachment_url: r.attachment_url ? String(r.attachment_url) : null,
        attachment_name: r.attachment_name ? String(r.attachment_name) : null,
        created_at: toIso(r.created_at),
      })),
      exercises: exRes.rows.map((r) => ({
        id: String(r.id),
        class_id: String(r.class_id),
        teacher_id: String(r.teacher_id),
        title: String(r.title),
        instruction: String(r.instruction),
        due_at: toIso(r.due_at),
        attachment_url: r.attachment_url ? String(r.attachment_url) : null,
        created_at: toIso(r.created_at),
      })),
      submissions: sbRes.rows.map((r) => ({
        id: String(r.id),
        exercise_id: String(r.exercise_id),
        student_id: String(r.student_id),
        note: r.note ? String(r.note) : null,
        attachment_url: r.attachment_url ? String(r.attachment_url) : null,
        status: r.status === 'graded' ? ('graded' as const) : ('submitted' as const),
        grade: r.grade !== null ? Number(r.grade) : null,
        feedback: r.feedback ? String(r.feedback) : null,
        created_at: toIso(r.created_at),
      })),
      videos: vdRes.rows.map((r) => ({
        id: String(r.id),
        teacher_id: String(r.teacher_id),
        class_id: r.class_id ? String(r.class_id) : null,
        title: String(r.title),
        description: r.description ? String(r.description) : null,
        url: String(r.url),
        created_at: toIso(r.created_at),
      })),
      announcements: anRes.rows.map((r) => ({
        id: String(r.id),
        author_id: String(r.author_id),
        title: String(r.title),
        body: String(r.body),
        created_at: toIso(r.created_at),
      })),
    });
  });

  app.post('/api/teacher/:kind(courses|practice_exercises)', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const kind = req.params.kind as 'courses' | 'practice_exercises';
    const body = req.body as {
      class_id?: string;
      subject?: string | null;
      title?: string;
      description?: string | null;
      attachment_url?: string | null;
      attachment_name?: string | null;
    };
    if (!body.class_id || !body.title?.trim()) {
      res.status(400).json({ error: 'Titre et classe requis.' });
      return;
    }
    const id = crypto.randomUUID();
    const sql =
      kind === 'courses'
        ? `INSERT INTO courses (id, class_id, teacher_id, subject, title, description, attachment_url, attachment_name)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`
        : `INSERT INTO practice_exercises (id, class_id, teacher_id, subject, title, description, attachment_url, attachment_name)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`;
    const { rows } = await query(sql, [
      id,
      body.class_id,
      req.auth!.uid,
      body.subject ? body.subject.trim() : null,
      body.title.trim().slice(0, 200),
      body.description ? body.description.trim() : null,
      body.attachment_url ?? null,
      body.attachment_name ?? null,
    ]);
    const r = rows[0];
    res.status(201).json({
      item: {
        id: String(r.id),
        class_id: String(r.class_id),
        teacher_id: String(r.teacher_id),
        subject: r.subject ? String(r.subject) : null,
        title: String(r.title),
        description: r.description ? String(r.description) : null,
        attachment_url: r.attachment_url ? String(r.attachment_url) : null,
        attachment_name: r.attachment_name ? String(r.attachment_name) : null,
        created_at: toIso(r.created_at),
      },
    });
  });

  app.delete('/api/teacher/:kind(courses|practice_exercises)/:id', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const kind = req.params.kind as 'courses' | 'practice_exercises';
    const delSql =
      kind === 'courses'
        ? 'DELETE FROM courses WHERE id = $1 AND teacher_id = $2 RETURNING attachment_url'
        : 'DELETE FROM practice_exercises WHERE id = $1 AND teacher_id = $2 RETURNING attachment_url';
    const { rows } = await query(delSql, [req.params.id, req.auth!.uid]);
    if (!rows[0]) {
      res.status(404).json({ error: 'Élément introuvable.' });
      return;
    }
    await deleteStoredResource(rows[0].attachment_url ? String(rows[0].attachment_url) : null);
    res.json({ ok: true });
  });

  app.post('/api/teacher/evaluations', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const body = req.body as {
      class_id?: string;
      subject?: string | null;
      eval_type?: 'devoir' | 'controle' | 'composition' | 'examen';
      title?: string;
      description?: string | null;
      planned_at?: string | null;
      attachment_url?: string | null;
      attachment_name?: string | null;
    };
    if (!body.class_id || !body.title?.trim()) {
      res.status(400).json({ error: 'Titre et classe requis.' });
      return;
    }
    const id = crypto.randomUUID();
    const { rows } = await query(
      `INSERT INTO evaluations (id, class_id, teacher_id, subject, eval_type, title, description, planned_at, attachment_url, attachment_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [
        id,
        body.class_id,
        req.auth!.uid,
        body.subject ? body.subject.trim() : null,
        body.eval_type ?? 'devoir',
        body.title.trim().slice(0, 200),
        body.description ? body.description.trim() : null,
        body.planned_at ?? null,
        body.attachment_url ?? null,
        body.attachment_name ?? null,
      ],
    );
    const r = rows[0];
    res.status(201).json({
      item: {
        id: String(r.id),
        class_id: String(r.class_id),
        teacher_id: String(r.teacher_id),
        subject: r.subject ? String(r.subject) : null,
        eval_type: String(r.eval_type),
        title: String(r.title),
        description: r.description ? String(r.description) : null,
        planned_at: r.planned_at ? toIso(r.planned_at) : null,
        attachment_url: r.attachment_url ? String(r.attachment_url) : null,
        attachment_name: r.attachment_name ? String(r.attachment_name) : null,
        created_at: toIso(r.created_at),
      },
    });
  });

  app.delete('/api/teacher/evaluations/:id', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const { rows } = await query(
      'DELETE FROM evaluations WHERE id = $1 AND teacher_id = $2 RETURNING attachment_url',
      [req.params.id, req.auth!.uid],
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Évaluation introuvable.' });
      return;
    }
    await deleteStoredResource(rows[0].attachment_url ? String(rows[0].attachment_url) : null);
    res.json({ ok: true });
  });

  app.post('/api/teacher/exercises', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const body = req.body as {
      class_id?: string;
      title?: string;
      instruction?: string;
      due_at?: string;
      attachment_url?: string | null;
    };
    if (!body.class_id || !body.title?.trim() || !body.instruction?.trim() || !body.due_at) {
      res.status(400).json({ error: 'Champs obligatoires manquants.' });
      return;
    }
    const id = crypto.randomUUID();
    const { rows } = await query(
      `INSERT INTO exercises (id, class_id, teacher_id, title, instruction, due_at, attachment_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        id,
        body.class_id,
        req.auth!.uid,
        body.title.trim().slice(0, 200),
        body.instruction.trim(),
        body.due_at,
        body.attachment_url ?? null,
      ],
    );
    const r = rows[0];
    res.status(201).json({
      item: {
        id: String(r.id),
        class_id: String(r.class_id),
        teacher_id: String(r.teacher_id),
        title: String(r.title),
        instruction: String(r.instruction),
        due_at: toIso(r.due_at),
        attachment_url: r.attachment_url ? String(r.attachment_url) : null,
        created_at: toIso(r.created_at),
      },
    });
  });

  app.delete('/api/teacher/exercises/:id', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const { rows } = await query(
      'DELETE FROM exercises WHERE id = $1 AND teacher_id = $2 RETURNING attachment_url',
      [req.params.id, req.auth!.uid],
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Exercice introuvable.' });
      return;
    }
    await deleteStoredResource(rows[0].attachment_url ? String(rows[0].attachment_url) : null);
    res.json({ ok: true });
  });

  app.post('/api/teacher/videos', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const body = req.body as { class_id?: string | null; title?: string; description?: string | null; url?: string };
    if (!body.title?.trim() || !body.url?.trim()) {
      res.status(400).json({ error: 'Titre et lien vidéo requis.' });
      return;
    }
    const id = crypto.randomUUID();
    const { rows } = await query(
      'INSERT INTO videos (id, teacher_id, class_id, title, description, url) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [id, req.auth!.uid, body.class_id || null, body.title.trim().slice(0, 200), body.description?.trim() || null, body.url.trim()],
    );
    const r = rows[0];
    res.status(201).json({
      item: {
        id: String(r.id),
        teacher_id: String(r.teacher_id),
        class_id: r.class_id ? String(r.class_id) : null,
        title: String(r.title),
        description: r.description ? String(r.description) : null,
        url: String(r.url),
        created_at: toIso(r.created_at),
      },
    });
  });

  app.delete('/api/teacher/videos/:id', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const { rows } = await query('DELETE FROM videos WHERE id = $1 AND teacher_id = $2 RETURNING url', [
      req.params.id,
      req.auth!.uid,
    ]);
    if (!rows[0]) {
      res.status(404).json({ error: 'Vidéo introuvable.' });
      return;
    }
    await deleteStoredResource(String(rows[0].url));
    res.json({ ok: true });
  });

  app.patch('/api/teacher/submissions/:id', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const feedback = (req.body as { feedback?: string | null }).feedback ?? null;
    const result = await query(
      `UPDATE submissions s SET feedback = $1, status = 'graded', updated_at = NOW()
       FROM exercises e
       WHERE s.id = $2 AND s.exercise_id = e.id AND e.teacher_id = $3`,
      [feedback ? String(feedback).trim() : null, req.params.id, req.auth!.uid],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Rendu introuvable.' });
      return;
    }
    res.json({ ok: true });
  });

  /* =============== Espace Élève (evaluations strictement exclues) =============== */
  app.get('/api/student/workspace', requireAuth, requireRole('student'), async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    const meRes = await query('SELECT class_id FROM profiles WHERE id = $1 LIMIT 1', [uid]);
    const classId = meRes.rows[0]?.class_id ? String(meRes.rows[0].class_id) : null;

    const [coRes, prRes, exRes, sbRes, vdRes, anRes, admRes, tchRes] = await Promise.all([
      classId ? query('SELECT * FROM courses WHERE class_id = $1 ORDER BY created_at DESC', [classId]) : Promise.resolve({ rows: [] }),
      classId ? query('SELECT * FROM practice_exercises WHERE class_id = $1 ORDER BY created_at DESC', [classId]) : Promise.resolve({ rows: [] }),
      classId ? query('SELECT * FROM exercises WHERE class_id = $1 ORDER BY due_at ASC', [classId]) : Promise.resolve({ rows: [] }),
      query('SELECT * FROM submissions WHERE student_id = $1', [uid]),
      classId
        ? query('SELECT * FROM videos WHERE class_id IS NULL OR class_id = $1 ORDER BY created_at DESC', [classId])
        : query('SELECT * FROM videos WHERE class_id IS NULL ORDER BY created_at DESC'),
      query('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 100'),
      query('SELECT * FROM profiles WHERE role = $1', ['admin']),
      classId
        ? query(
            `SELECT p.* FROM profiles p
             JOIN teacher_class_assignments tca ON tca.teacher_id = p.id
             WHERE p.role = 'teacher' AND tca.class_id = $1`,
            [classId],
          )
        : Promise.resolve({ rows: [] }),
    ]);

    const seen = new Set<string>();
    const mailRecipients = [...admRes.rows, ...tchRes.rows]
      .filter((p) => {
        const id = String(p.id);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map((p) => ({
        id: String(p.id),
        full_name: String(p.full_name),
        role: (p.role === 'admin' ? 'admin' : 'teacher') as 'admin' | 'teacher',
        detail: p.role === 'admin' ? 'Administration' : p.subject ? String(p.subject).trim() : 'Professeur',
        identifiant: String(p.identifiant),
        avatar: p.avatar ? String(p.avatar) : null,
      }));

    const mapOpen = (r: Record<string, unknown>) => ({
      id: String(r.id),
      class_id: String(r.class_id),
      teacher_id: String(r.teacher_id),
      subject: r.subject ? String(r.subject) : null,
      title: String(r.title),
      description: r.description ? String(r.description) : null,
      attachment_url: r.attachment_url ? String(r.attachment_url) : null,
      attachment_name: r.attachment_name ? String(r.attachment_name) : null,
      created_at: toIso(r.created_at),
    });

    res.json({
      courses: coRes.rows.map(mapOpen),
      practiceExercises: prRes.rows.map(mapOpen),
      exercises: exRes.rows.map((r) => ({
        id: String(r.id),
        class_id: String(r.class_id),
        teacher_id: String(r.teacher_id),
        title: String(r.title),
        instruction: String(r.instruction),
        due_at: toIso(r.due_at),
        attachment_url: r.attachment_url ? String(r.attachment_url) : null,
        created_at: toIso(r.created_at),
      })),
      submissions: sbRes.rows.map((r) => ({
        id: String(r.id),
        exercise_id: String(r.exercise_id),
        student_id: String(r.student_id),
        note: r.note ? String(r.note) : null,
        attachment_url: r.attachment_url ? String(r.attachment_url) : null,
        status: r.status === 'graded' ? ('graded' as const) : ('submitted' as const),
        grade: r.grade !== null ? Number(r.grade) : null,
        feedback: r.feedback ? String(r.feedback) : null,
        created_at: toIso(r.created_at),
      })),
      videos: vdRes.rows.map((r) => ({
        id: String(r.id),
        teacher_id: String(r.teacher_id),
        class_id: r.class_id ? String(r.class_id) : null,
        title: String(r.title),
        description: r.description ? String(r.description) : null,
        url: String(r.url),
        created_at: toIso(r.created_at),
      })),
      announcements: anRes.rows.map((r) => ({
        id: String(r.id),
        author_id: String(r.author_id),
        title: String(r.title),
        body: String(r.body),
        created_at: toIso(r.created_at),
      })),
      mailRecipients,
    });
  });

  app.post('/api/student/submissions', requireAuth, requireRole('student'), async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    const body = req.body as { exercise_id?: string; note?: string | null; attachment_url?: string | null };
    if (!body.exercise_id) {
      res.status(400).json({ error: 'Exercice requis.' });
      return;
    }
    const appRes = await query('SELECT max_note_length FROM app_settings WHERE id = $1', ['1']);
    const maxLen = Number(appRes.rows[0]?.max_note_length ?? 500);
    const cleanNote = body.note ? String(body.note).slice(0, maxLen) : null;
    const id = `${body.exercise_id}_${uid}`;
    const { rows } = await query(
      `INSERT INTO submissions (id, exercise_id, student_id, note, attachment_url, status)
       VALUES ($1, $2, $3, $4, $5, 'submitted')
       ON CONFLICT (id) DO UPDATE SET
         note = EXCLUDED.note,
         attachment_url = EXCLUDED.attachment_url,
         status = 'submitted',
         updated_at = NOW()
       RETURNING *`,
      [id, body.exercise_id, uid, cleanNote, body.attachment_url ?? null],
    );
    const r = rows[0];
    res.status(201).json({
      item: {
        id: String(r.id),
        exercise_id: String(r.exercise_id),
        student_id: String(r.student_id),
        note: r.note ? String(r.note) : null,
        attachment_url: r.attachment_url ? String(r.attachment_url) : null,
        status: r.status === 'graded' ? ('graded' as const) : ('submitted' as const),
        grade: r.grade !== null ? Number(r.grade) : null,
        feedback: r.feedback ? String(r.feedback) : null,
        created_at: toIso(r.created_at),
      },
    });
  });

  /* =============== Messagerie Personnel =============== */
  app.get('/api/staff', requireAuth, requireRole('admin', 'teacher', 'surveillant'), async (_req, res) => {
    const { rows } = await query(
      "SELECT * FROM profiles WHERE role IN ('admin', 'teacher', 'surveillant') ORDER BY full_name ASC",
    );
    res.json({ staff: rows.map(mapProfile) });
  });

  app.get('/api/staff-messages', requireAuth, requireRole('admin', 'teacher', 'surveillant'), async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    const { rows } = await query(
      `SELECT id, sender_id, sender_name, recipient, kind, text, path, mime_type, file_name, duration, sent_at
       FROM staff_messages
       WHERE recipient = 'general' OR sender_id = $1 OR recipient = $1
       ORDER BY sent_at ASC`,
      [uid],
    );
    res.json({
      messages: rows.map((r) => ({
        id: String(r.id),
        from: String(r.sender_id),
        name: String(r.sender_name),
        to: String(r.recipient),
        kind: String(r.kind),
        text: r.text ? String(r.text) : undefined,
        path: r.path ? String(r.path) : undefined,
        mimeType: r.mime_type ? String(r.mime_type) : undefined,
        fileName: r.file_name ? String(r.file_name) : undefined,
        duration: r.duration !== null ? Number(r.duration) : undefined,
        at: Number(r.sent_at),
      })),
    });
  });

  app.post('/api/staff-messages', requireAuth, requireRole('admin', 'teacher', 'surveillant'), async (req: AuthedRequest, res) => {
    const body = req.body as {
      name?: string;
      to?: string;
      kind?: 'text' | 'file' | 'voice';
      text?: string;
      path?: string;
      mimeType?: string;
      fileName?: string;
      duration?: number;
      at?: number;
    };
    if (!body.to || !body.kind) {
      res.status(400).json({ error: 'Message invalide.' });
      return;
    }
    const id = crypto.randomUUID();
    await query(
      `INSERT INTO staff_messages (id, sender_id, sender_name, recipient, kind, text, path, mime_type, file_name, duration, sent_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        id,
        req.auth!.uid,
        String(body.name ?? 'Personnel').slice(0, 120),
        String(body.to).slice(0, 128),
        body.kind,
        body.text ? String(body.text).slice(0, 4000) : null,
        body.path ?? null,
        body.mimeType ?? null,
        body.fileName ?? null,
        body.duration ?? null,
        typeof body.at === 'number' && Number.isFinite(body.at) ? Math.trunc(body.at) : Date.now(),
      ],
    );
    res.status(201).json({ id });
  });

  app.delete('/api/staff-messages/:id', requireAuth, requireRole('admin', 'teacher', 'surveillant'), async (req: AuthedRequest, res) => {
    const result =
      req.auth!.role === 'admin'
        ? await query('DELETE FROM staff_messages WHERE id = $1', [req.params.id])
        : await query('DELETE FROM staff_messages WHERE id = $1 AND sender_id = $2', [req.params.id, req.auth!.uid]);
    if (!result.rowCount) {
      res.status(404).json({ error: 'Message introuvable.' });
      return;
    }
    res.json({ ok: true });
  });

  /* =============== Boîte Mail =============== */
  app.get('/api/mail', requireAuth, async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    const [recRes, sntRes] = await Promise.all([
      query('SELECT * FROM mail_messages WHERE to_id = $1 AND deleted_by_recipient = FALSE ORDER BY created_at DESC', [uid]),
      query('SELECT * FROM mail_messages WHERE from_id = $1 AND deleted_by_sender = FALSE ORDER BY created_at DESC', [uid]),
    ]);
    const mapMail = (r: Record<string, unknown>) => ({
      id: String(r.id),
      thread_id: String(r.thread_id),
      from_id: String(r.from_id),
      from_name: String(r.from_name),
      from_role: String(r.from_role),
      to_id: String(r.to_id),
      to_name: String(r.to_name),
      to_role: String(r.to_role),
      subject: String(r.subject),
      body: String(r.body),
      priority: String(r.priority),
      read_by_recipient: r.read_by_recipient === true,
      deleted_by_sender: r.deleted_by_sender === true,
      deleted_by_recipient: r.deleted_by_recipient === true,
      created_at: toIso(r.created_at),
    });
    res.json({ received: recRes.rows.map(mapMail), sent: sntRes.rows.map(mapMail) });
  });

  app.get('/api/mail/student-recipients', requireAuth, async (req: AuthedRequest, res) => {
    const meRes = await query('SELECT class_id FROM profiles WHERE id = $1 LIMIT 1', [req.auth!.uid]);
    const classId = meRes.rows[0]?.class_id ? String(meRes.rows[0].class_id) : null;
    const [admRes, tchRes] = await Promise.all([
      query('SELECT * FROM profiles WHERE role = $1', ['admin']),
      classId
        ? query(
            `SELECT p.* FROM profiles p
             JOIN teacher_class_assignments tca ON tca.teacher_id = p.id
             WHERE p.role = 'teacher' AND tca.class_id = $1`,
            [classId],
          )
        : Promise.resolve({ rows: [] }),
    ]);
    const seen = new Set<string>();
    const recipients = [...admRes.rows, ...tchRes.rows]
      .filter((p) => {
        const id = String(p.id);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map((p) => ({
        id: String(p.id),
        full_name: String(p.full_name),
        role: p.role === 'admin' ? 'admin' : 'teacher',
        detail: p.role === 'admin' ? 'Administration' : p.subject ? String(p.subject).trim() : 'Professeur',
        identifiant: String(p.identifiant),
        avatar: p.avatar ? String(p.avatar) : null,
      }));
    res.json({ recipients });
  });

  app.post('/api/mail', requireAuth, async (req: AuthedRequest, res) => {
    const body = req.body as {
      threadId?: string;
      toId?: string;
      subject?: string;
      body?: string;
      priority?: 'normal' | 'important' | 'urgent' | 'info' | 'rappel';
    };
    const subject = String(body.subject ?? '').trim().slice(0, 160);
    const content = String(body.body ?? '').trim().slice(0, 4000);
    if (!body.toId || !subject || !content) {
      res.status(400).json({ error: 'Destinataire, objet et message requis.' });
      return;
    }
    const [fromRes, toRes] = await Promise.all([
      query('SELECT id, full_name, role FROM profiles WHERE id = $1 LIMIT 1', [req.auth!.uid]),
      query('SELECT id, full_name, role FROM profiles WHERE id = $1 LIMIT 1', [body.toId]),
    ]);
    const from = fromRes.rows[0];
    const to = toRes.rows[0];
    if (!from || !to) {
      res.status(404).json({ error: 'Destinataire introuvable.' });
      return;
    }
    const id = crypto.randomUUID();
    await query(
      `INSERT INTO mail_messages (id, thread_id, from_id, from_name, from_role, to_id, to_name, to_role, subject, body, priority)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        id,
        body.threadId?.trim() || crypto.randomUUID(),
        from.id,
        from.full_name,
        from.role === 'admin' || from.role === 'teacher' ? from.role : 'student',
        to.id,
        to.full_name,
        to.role === 'admin' || to.role === 'teacher' ? to.role : 'student',
        subject,
        content,
        body.priority === 'important' ||
        body.priority === 'urgent' ||
        body.priority === 'info' ||
        body.priority === 'rappel'
          ? body.priority
          : 'normal',
      ],
    );
    res.status(201).json({ id });
  });

  app.post('/api/mail/batch', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
    const body = req.body as {
      recipientIds?: string[];
      subject?: string;
      body?: string;
      priority?: 'normal' | 'important' | 'urgent' | 'info' | 'rappel';
    };
    const subject = String(body.subject ?? '').trim().slice(0, 160);
    const content = String(body.body ?? '').trim().slice(0, 4000);
    const ids = Array.isArray(body.recipientIds) ? [...new Set(body.recipientIds)] : [];
    if (ids.length === 0 || !subject || !content) {
      res.status(400).json({ error: 'Destinataires et contenu requis.' });
      return;
    }
    const fromRes = await query('SELECT id, full_name, role FROM profiles WHERE id = $1 LIMIT 1', [req.auth!.uid]);
    const from = fromRes.rows[0];
    if (!from) {
      res.status(404).json({ error: 'Expéditeur introuvable.' });
      return;
    }
    const recipientsRes = await query('SELECT id, full_name, role FROM profiles WHERE id = ANY($1::text[])', [ids]);
    const priority =
      body.priority === 'important' ||
      body.priority === 'urgent' ||
      body.priority === 'info' ||
      body.priority === 'rappel'
        ? body.priority
        : 'normal';
    await withTransaction(async (client) => {
      for (const to of recipientsRes.rows) {
        await client.query(
          `INSERT INTO mail_messages (id, thread_id, from_id, from_name, from_role, to_id, to_name, to_role, subject, body, priority)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            crypto.randomUUID(),
            crypto.randomUUID(),
            from.id,
            from.full_name,
            from.role === 'admin' ? 'admin' : 'teacher',
            to.id,
            to.full_name,
            to.role === 'admin' || to.role === 'teacher' ? to.role : 'student',
            subject,
            content,
            priority,
          ],
        );
      }
    });
    res.status(201).json({ sentCount: recipientsRes.rows.length });
  });

  app.patch('/api/mail/:id/read', requireAuth, async (req: AuthedRequest, res) => {
    await query('UPDATE mail_messages SET read_by_recipient = TRUE WHERE id = $1 AND to_id = $2', [
      req.params.id,
      req.auth!.uid,
    ]);
    res.json({ ok: true });
  });

  app.delete('/api/mail/:id', requireAuth, async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    await query(
      `UPDATE mail_messages
       SET deleted_by_sender = CASE WHEN from_id = $1 THEN TRUE ELSE deleted_by_sender END,
           deleted_by_recipient = CASE WHEN to_id = $1 THEN TRUE ELSE deleted_by_recipient END
       WHERE id = $2 AND (from_id = $1 OR to_id = $1)`,
      [uid, req.params.id],
    );
    await query('DELETE FROM mail_messages WHERE id = $1 AND deleted_by_sender = TRUE AND deleted_by_recipient = TRUE', [
      req.params.id,
    ]);
    res.json({ ok: true });
  });

  /* =============== Fichiers & Médias (stockés en BYTEA / TEXT PostgreSQL) =============== */
  app.post(
    '/api/files/upload',
    requireAuth,
    express.raw({ type: '*/*', limit: '52mb' }),
    async (req: AuthedRequest, res) => {
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body ?? '');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Fichier vide.' });
        return;
      }
      const rawName = decodeURIComponent(String(req.headers['x-file-name'] ?? 'document'));
      const category = String(req.headers['x-category'] ?? 'files').slice(0, 32);
      const mimeType = String(req.headers['content-type'] ?? 'application/octet-stream').split(';')[0];
      const id = crypto.randomUUID();
      await query(
        `INSERT INTO stored_files (id, kind, content_bytes, mime_type, file_name, category, owner_id)
         VALUES ($1, 'upload', $2, $3, $4, $5, $6)`,
        [id, buffer, mimeType, rawName, category, req.auth!.uid],
      );
      res.status(201).json({ path: id });
    },
  );

  app.post('/api/files/upload-media', requireAuth, async (req: AuthedRequest, res) => {
    const body = req.body as { data_url?: string; mime_type?: string; file_name?: string; category?: string };
    const dataUrl = String(body.data_url ?? '');
    if (!dataUrl.startsWith('data:image/') || dataUrl.length > 2_000_000) {
      res.status(400).json({ error: 'Image invalide ou trop volumineuse.' });
      return;
    }
    const id = crypto.randomUUID();
    await query(
      `INSERT INTO stored_files (id, kind, data_url, mime_type, file_name, category, owner_id)
       VALUES ($1, 'media', $2, $3, $4, $5, $6)`,
      [id, dataUrl, String(body.mime_type ?? 'image/webp'), String(body.file_name ?? 'image.webp'), String(body.category ?? 'courses'), req.auth!.uid],
    );
    res.status(201).json({ path: `media:${id}` });
  });

  app.get('/api/files/:id', requireAuth, async (req, res) => {
    const { rows } = await query('SELECT kind, content_bytes, data_url, mime_type FROM stored_files WHERE id = $1 LIMIT 1', [
      req.params.id,
    ]);
    const record = rows[0];
    if (!record) {
      res.status(404).json({ error: 'Fichier introuvable.' });
      return;
    }
    if (record.kind === 'media' && record.data_url) {
      const dataUrl = String(record.data_url);
      const comma = dataUrl.indexOf(',');
      if (comma === -1) {
        res.status(404).json({ error: 'Média corrompu.' });
        return;
      }
      res.setHeader('Content-Type', String(record.mime_type || 'image/webp'));
      res.send(Buffer.from(dataUrl.slice(comma + 1), 'base64'));
      return;
    }
    if (record.content_bytes) {
      res.setHeader('Content-Type', String(record.mime_type || 'application/octet-stream'));
      res.send(record.content_bytes as Buffer);
      return;
    }
    res.status(404).json({ error: 'Fichier introuvable.' });
  });

  app.delete('/api/files/:id', requireAuth, async (req: AuthedRequest, res) => {
    if (req.auth!.role === 'admin') {
      await query('DELETE FROM stored_files WHERE id = $1', [req.params.id]);
    } else {
      await query('DELETE FROM stored_files WHERE id = $1 AND owner_id = $2', [req.params.id, req.auth!.uid]);
    }
    res.json({ ok: true });
  });
}
