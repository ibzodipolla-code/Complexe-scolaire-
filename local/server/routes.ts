import express, { type Express, type Response } from 'express';
import crypto from 'node:crypto';
import { createSessionToken, requireAuth, requireRole, type AuthedRequest } from './auth.ts';
import { deleteBinaryFile, readBinaryFile, saveBinaryFile } from './fileStore.ts';
import { getDb, mutateDb, newRecordId, type DbProfile, type LocalDatabaseSchema } from './localDb.ts';
import {
  generateSalt,
  hashPassword,
  normalizeIdentifier,
  pickRandomCatalogAvatar,
  verifyPassword,
} from './password.ts';

const SAFE_ID_RE = /^[a-z0-9_-]{1,64}$/;

function cleanProfile(p: DbProfile) {
  return {
    id: p.id,
    full_name: p.full_name,
    email: p.email,
    identifiant: p.identifiant,
    role: p.role,
    class_id: p.class_id,
    track: p.track,
    can_add_reinforcement: p.can_add_reinforcement,
    avatar: p.avatar,
    subject: p.subject,
  };
}

function defaultUserSettings(userId: string) {
  return {
    user_id: userId,
    theme: 'light' as const,
    accent: 'green' as const,
    font_scale: 100,
    email_announcements: true,
    email_grades: true,
    signature: null,
    announcement_limit: null,
  };
}

function collectReferencedFilesFromDb(db: LocalDatabaseSchema, id: string): string[] {
  const paths: string[] = [];
  for (const item of db.courses) if (item.id === id && item.attachment_url) paths.push(item.attachment_url);
  return paths;
}
void collectReferencedFilesFromDb;

async function deleteStoredResource(db: LocalDatabaseSchema, pathOrUrl: string | null | undefined): Promise<void> {
  if (!pathOrUrl || pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://') || pathOrUrl.startsWith('data:')) {
    return;
  }
  const id = pathOrUrl.startsWith('media:') ? pathOrUrl.slice('media:'.length) : pathOrUrl;
  const idx = db.stored_files.findIndex((f) => f.id === id || f.storage_key === id);
  if (idx !== -1) {
    const [removed] = db.stored_files.splice(idx, 1);
    if (removed.storage_key) {
      await deleteBinaryFile(removed.storage_key);
    }
  }
}

function handleNotFound(res: Response, message = 'Élément introuvable.') {
  res.status(404).json({ error: message });
}

export function registerRoutes(app: Express): void {
  /* =============== Santé =============== */
  app.get('/api/health', async (_req, res) => {
    await getDb();
    res.json({ ok: true, backend: 'local' });
  });

  /* =============== Endpoints publics =============== */
  app.get('/api/public/gallery', async (_req, res) => {
    const db = await getDb();
    const items = db.gallery_items
      .filter((item) => item.active)
      .sort((a, b) => a.position - b.position);
    res.json({ items });
  });

  app.get('/api/public/contact-channels', async (_req, res) => {
    const db = await getDb();
    const channels = [...db.contact_channels].sort((a, b) => a.position - b.position);
    res.json({ channels });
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
    await mutateDb((db) => {
      db.contact_requests.push({
        id: newRecordId(),
        name,
        email,
        phone,
        message,
        created_at: new Date().toISOString(),
      });
    });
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

    const db = await getDb();
    const cred = db.auth_credentials.find((c) => c.id === cleanId || c.identifiant === cleanId);
    if (!cred || !verifyPassword(password, cred.salt, cred.hash)) {
      res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
      return;
    }
    const profile = db.profiles.find((p) => p.id === cred.uid);
    if (!profile) {
      res.status(404).json({ error: 'Profil introuvable. Contactez l’administration.' });
      return;
    }
    const token = createSessionToken({
      uid: profile.id,
      identifiant: profile.identifiant,
      role: profile.role,
    });
    res.json({ profile: cleanProfile(profile), token });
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
    await mutateDb((db) => {
      const cred = db.auth_credentials.find((c) => c.uid === uid || c.id === uid);
      if (!cred) throw new Error('Compte introuvable.');
      const salt = generateSalt();
      cred.salt = salt;
      cred.hash = hashPassword(newPassword, salt);
      cred.updated_at = new Date().toISOString();
      if (cred.role === 'student') {
        cred.student_password = newPassword;
      }
    });
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile/name', requireAuth, async (req: AuthedRequest, res) => {
    const fullName = String((req.body as { fullName?: string }).fullName ?? '').trim().slice(0, 120);
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Nom trop court.' });
      return;
    }
    const uid = req.auth!.uid;
    await mutateDb((db) => {
      const profile = db.profiles.find((p) => p.id === uid);
      if (profile) {
        profile.full_name = fullName;
        profile.updated_at = new Date().toISOString();
      }
    });
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile/avatar', requireAuth, async (req: AuthedRequest, res) => {
    const avatar = String((req.body as { avatar?: string }).avatar ?? '');
    if (!avatar.startsWith('data:image/webp;base64,') || avatar.length > 1_200_000) {
      res.status(400).json({ error: 'Image WebP invalide ou trop volumineuse.' });
      return;
    }
    const uid = req.auth!.uid;
    await mutateDb((db) => {
      const profile = db.profiles.find((p) => p.id === uid);
      if (profile) {
        profile.avatar = avatar;
        profile.updated_at = new Date().toISOString();
      }
    });
    res.json({ ok: true });
  });

  app.get('/api/profiles/:id', requireAuth, async (req: AuthedRequest, res) => {
    const id = req.params.id;
    const db = await getDb();
    const profile = db.profiles.find((p) => p.id === id);
    res.json({ profile: profile ? cleanProfile(profile) : null });
  });

  /* =============== Réglages =============== */
  app.get('/api/settings', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getDb();
    const uid = req.auth!.uid;
    const user = db.user_settings.find((u) => u.user_id === uid) ?? defaultUserSettings(uid);
    res.json({
      user: {
        theme: user.theme,
        accent: user.accent,
        font_scale: user.font_scale,
        email_announcements: user.email_announcements,
        email_grades: user.email_grades,
        signature: user.signature,
        announcement_limit: user.announcement_limit,
      },
      app: {
        max_note_length: db.app_settings.max_note_length,
        max_announcement_length: db.app_settings.max_announcement_length,
        contact_email: db.app_settings.contact_email,
      },
    });
  });

  app.patch('/api/settings/user', requireAuth, async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    const patch = req.body as Partial<ReturnType<typeof defaultUserSettings>>;
    await mutateDb((db) => {
      let existing = db.user_settings.find((u) => u.user_id === uid);
      if (!existing) {
        existing = defaultUserSettings(uid);
        db.user_settings.push(existing);
      }
      if (patch.theme === 'light' || patch.theme === 'dark') existing.theme = patch.theme;
      if (patch.accent === 'green' || patch.accent === 'blue' || patch.accent === 'slate') existing.accent = patch.accent;
      if (typeof patch.font_scale === 'number' && patch.font_scale >= 80 && patch.font_scale <= 130) {
        existing.font_scale = patch.font_scale;
      }
      if (typeof patch.email_announcements === 'boolean') existing.email_announcements = patch.email_announcements;
      if (typeof patch.email_grades === 'boolean') existing.email_grades = patch.email_grades;
      if (patch.signature !== undefined) existing.signature = patch.signature ? String(patch.signature).slice(0, 200) : null;
      if (patch.announcement_limit !== undefined) existing.announcement_limit = patch.announcement_limit;
    });
    res.json({ ok: true });
  });

  app.patch('/api/settings/app', requireAuth, requireRole('admin'), async (req, res) => {
    const patch = req.body as { max_note_length?: number; max_announcement_length?: number; contact_email?: string | null };
    const updated = await mutateDb((db) => {
      if (typeof patch.max_note_length === 'number' && patch.max_note_length >= 100 && patch.max_note_length <= 5000) {
        db.app_settings.max_note_length = Math.trunc(patch.max_note_length);
      }
      if (
        typeof patch.max_announcement_length === 'number' &&
        patch.max_announcement_length >= 200 &&
        patch.max_announcement_length <= 10000
      ) {
        db.app_settings.max_announcement_length = Math.trunc(patch.max_announcement_length);
      }
      if (patch.contact_email !== undefined) {
        db.app_settings.contact_email = patch.contact_email ? String(patch.contact_email).trim().slice(0, 160) : null;
      }
      return { ...db.app_settings };
    });
    res.json({
      max_note_length: updated.max_note_length,
      max_announcement_length: updated.max_announcement_length,
      contact_email: updated.contact_email,
    });
  });

  /* =============== Référentiels partagés =============== */
  app.get('/api/subjects', requireAuth, async (_req, res) => {
    const db = await getDb();
    const subjects = [...db.subjects].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    res.json({ subjects });
  });

  app.get('/api/students', requireAuth, requireRole('admin', 'teacher', 'surveillant'), async (req, res) => {
    const raw = typeof req.query.classIds === 'string' ? req.query.classIds : '';
    const filterIds = raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : null;
    const db = await getDb();
    const students = db.profiles
      .filter((p) => p.role === 'student' && (!filterIds || (p.class_id && filterIds.includes(p.class_id))))
      .map(cleanProfile)
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));
    res.json({ students });
  });

  app.get('/api/teachers/:id/assignments', requireAuth, async (req, res) => {
    const db = await getDb();
    const classIds = db.teacher_class_assignments
      .filter((a) => a.teacher_id === req.params.id)
      .map((a) => a.class_id);
    res.json({ classIds });
  });

  app.post('/api/announcements', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
    const body = req.body as { title?: string; body?: string };
    const title = String(body.title ?? '').trim().slice(0, 200);
    const content = String(body.body ?? '').trim();
    if (!title || !content) {
      res.status(400).json({ error: 'Titre et message requis.' });
      return;
    }
    const created = await mutateDb((db) => {
      const entry = {
        id: newRecordId(),
        author_id: req.auth!.uid,
        title,
        body: content.slice(0, db.app_settings.max_announcement_length || 2000),
        created_at: new Date().toISOString(),
      };
      db.announcements.unshift(entry);
      return entry;
    });
    res.status(201).json({ announcement: created });
  });

  app.delete('/api/announcements/:id', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
    const ok = await mutateDb((db) => {
      const idx = db.announcements.findIndex((a) => a.id === req.params.id);
      if (idx === -1) return false;
      if (req.auth!.role !== 'admin' && db.announcements[idx].author_id !== req.auth!.uid) return false;
      db.announcements.splice(idx, 1);
      return true;
    });
    if (!ok) {
      handleNotFound(res);
      return;
    }
    res.json({ ok: true });
  });

  /* =============== Administration =============== */
  app.get('/api/admin/workspace', requireAuth, requireRole('admin'), async (_req, res) => {
    const db = await getDb();
    res.json({
      students: db.profiles.filter((p) => p.role === 'student').map(cleanProfile),
      teachers: db.profiles.filter((p) => p.role === 'teacher').map(cleanProfile),
      classes: [...db.classes].sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, 'fr')),
      subjects: [...db.subjects].sort((a, b) => a.name.localeCompare(b.name, 'fr')),
      announcements: [...db.announcements].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      requests: db.student_requests.filter((r) => r.status === 'pending'),
    });
  });

  app.get('/api/admin/accounts/check/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const cleanId = normalizeIdentifier(req.params.id);
    const db = await getDb();
    const taken =
      db.auth_credentials.some((c) => c.id === cleanId || c.identifiant === cleanId) ||
      db.profiles.some((p) => p.id === cleanId);
    res.json({ taken });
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
      await mutateDb((db) => {
        const exists = db.profiles.some((p) => p.id === cleanId) || db.auth_credentials.some((c) => c.id === cleanId);
        if (exists) throw new Error('Cet identifiant est déjà utilisé.');
        const now = new Date().toISOString();
        const salt = generateSalt();
        db.auth_credentials.push({
          id: cleanId,
          uid: cleanId,
          identifiant: cleanId,
          salt,
          hash: hashPassword(password, salt),
          role,
          student_password: role === 'student' ? password : null,
          updated_at: now,
        });
        db.profiles.push({
          id: cleanId,
          full_name: fullName,
          email: `${cleanId}@csse-sada.sn`,
          identifiant: cleanId,
          role,
          class_id: role === 'student' ? (body.classId ?? null) : null,
          track: role === 'student' ? (body.track ?? 'ecole') : null,
          can_add_reinforcement: false,
          avatar: pickRandomCatalogAvatar(role),
          subject: role === 'teacher' ? (body.subject?.trim() || null) : null,
          created_at: now,
          updated_at: now,
        });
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
    const err = await mutateDb((db) => {
      const profile = db.profiles.find((p) => p.id === cleanId);
      if (!profile) return 'Compte introuvable.';
      if (profile.role === 'student') return 'Seul l’élève peut modifier son mot de passe.';
      let cred = db.auth_credentials.find((c) => c.uid === cleanId || c.id === cleanId);
      const salt = generateSalt();
      if (!cred) {
        cred = {
          id: cleanId,
          uid: cleanId,
          identifiant: cleanId,
          salt,
          hash: hashPassword(newPassword, salt),
          role: profile.role,
          updated_at: new Date().toISOString(),
        };
        db.auth_credentials.push(cred);
      } else {
        cred.salt = salt;
        cred.hash = hashPassword(newPassword, salt);
        cred.updated_at = new Date().toISOString();
      }
      return null;
    });
    if (err) {
      res.status(400).json({ error: err });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/accounts/:id/student-password', requireAuth, requireRole('admin'), async (req, res) => {
    const cleanId = normalizeIdentifier(req.params.id);
    const db = await getDb();
    const cred = db.auth_credentials.find((c) => c.id === cleanId || c.uid === cleanId);
    res.json({
      password: cred?.student_password ?? null,
      error: null,
    });
  });

  app.delete('/api/admin/accounts/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const targetId = req.params.id;
    if (!targetId || targetId === 'admin') {
      res.status(400).json({ error: 'Ce compte ne peut pas être supprimé.' });
      return;
    }
    await mutateDb((db) => {
      db.profiles = db.profiles.filter((p) => p.id !== targetId);
      db.auth_credentials = db.auth_credentials.filter((c) => c.uid !== targetId && c.id !== targetId);
      db.teacher_class_assignments = db.teacher_class_assignments.filter((a) => a.teacher_id !== targetId);
      db.submissions = db.submissions.filter((s) => s.student_id !== targetId);
    });
    res.json({ ok: true });
  });

  app.patch('/api/admin/profiles/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const id = req.params.id;
    const body = req.body as {
      full_name?: string;
      subject?: string | null;
      class_id?: string | null;
      track?: 'ecole' | 'renforcement' | null;
      can_add_reinforcement?: boolean;
    };
    const found = await mutateDb((db) => {
      const profile = db.profiles.find((p) => p.id === id);
      if (!profile) return false;
      if (typeof body.full_name === 'string' && body.full_name.trim().length >= 2) {
        profile.full_name = body.full_name.trim().slice(0, 120);
      }
      if (body.subject !== undefined) profile.subject = body.subject ? String(body.subject).trim() : null;
      if (body.class_id !== undefined) profile.class_id = body.class_id;
      if (body.track !== undefined) profile.track = body.track;
      if (typeof body.can_add_reinforcement === 'boolean') profile.can_add_reinforcement = body.can_add_reinforcement;
      profile.updated_at = new Date().toISOString();
      return true;
    });
    if (!found) {
      handleNotFound(res);
      return;
    }
    res.json({ ok: true });
  });

  app.put('/api/admin/teachers/:id/assignments', requireAuth, requireRole('admin'), async (req, res) => {
    const teacherId = req.params.id;
    const classIds = Array.isArray((req.body as { classIds?: string[] }).classIds)
      ? (req.body as { classIds: string[] }).classIds.filter((c) => typeof c === 'string')
      : [];
    await mutateDb((db) => {
      db.teacher_class_assignments = db.teacher_class_assignments.filter((a) => a.teacher_id !== teacherId);
      const now = new Date().toISOString();
      for (const classId of new Set(classIds)) {
        db.teacher_class_assignments.push({
          id: `${teacherId}_${classId}`,
          teacher_id: teacherId,
          class_id: classId,
          created_at: now,
        });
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
    const slug = rawName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `matiere-${Date.now()}`;

    const subject = await mutateDb((db) => {
      const existing = db.subjects.find((s) => s.id === slug || s.name.toLowerCase() === rawName.toLowerCase());
      if (existing) return existing;
      const entry = { id: slug, name: rawName, created_at: new Date().toISOString() };
      db.subjects.push(entry);
      return entry;
    });
    res.status(201).json({ subject });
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
    const classInfo = await mutateDb((db) => {
      const entry = { id, name: cleanName, level };
      db.classes.push(entry);
      return entry;
    });
    res.status(201).json({ classInfo });
  });

  app.delete('/api/admin/classes/:id', requireAuth, requireRole('admin'), async (req, res) => {
    await mutateDb((db) => {
      const classId = req.params.id;
      db.classes = db.classes.filter((c) => c.id !== classId);
      db.teacher_class_assignments = db.teacher_class_assignments.filter((a) => a.class_id !== classId);
      for (const p of db.profiles) {
        if (p.class_id === classId) p.class_id = null;
      }
    });
    res.json({ ok: true });
  });

  app.delete('/api/admin/student-requests/:id', requireAuth, requireRole('admin'), async (req, res) => {
    await mutateDb((db) => {
      db.student_requests = db.student_requests.filter((r) => r.id !== req.params.id);
    });
    res.json({ ok: true });
  });

  app.get('/api/admin/gallery', requireAuth, requireRole('admin'), async (_req, res) => {
    const db = await getDb();
    res.json({ items: [...db.gallery_items].sort((a, b) => a.position - b.position) });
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
    const item = await mutateDb((db) => {
      const entry = {
        id: newRecordId(),
        title,
        image_url: imageUrl,
        position,
        active: true,
        created_at: new Date().toISOString(),
      };
      db.gallery_items.push(entry);
      return entry;
    });
    res.status(201).json({ item });
  });

  app.patch('/api/admin/gallery/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const body = req.body as { title?: string; image_url?: string; position?: number; active?: boolean };
    const ok = await mutateDb((db) => {
      const item = db.gallery_items.find((g) => g.id === req.params.id);
      if (!item) return false;
      if (body.title !== undefined) item.title = String(body.title).trim().slice(0, 160);
      if (body.image_url !== undefined) item.image_url = String(body.image_url).trim();
      if (typeof body.position === 'number') item.position = Math.max(0, body.position);
      if (typeof body.active === 'boolean') item.active = body.active;
      return true;
    });
    if (!ok) {
      handleNotFound(res);
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/contact-requests', requireAuth, requireRole('admin'), async (_req, res) => {
    const db = await getDb();
    const requests = [...db.contact_requests].sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.json({ requests });
  });

  app.delete('/api/admin/contact-requests/:id', requireAuth, requireRole('admin'), async (req, res) => {
    await mutateDb((db) => {
      db.contact_requests = db.contact_requests.filter((r) => r.id !== req.params.id);
    });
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
    const channel = await mutateDb((db) => {
      const entry = {
        id: newRecordId(),
        kind: String(body.kind ?? 'autre').slice(0, 40),
        label,
        value,
        position: Math.max(0, Number(body.position ?? 0)),
        created_at: new Date().toISOString(),
      };
      db.contact_channels.push(entry);
      return entry;
    });
    res.status(201).json({ channel });
  });

  app.patch('/api/admin/contact-channels/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const body = req.body as { kind?: string; label?: string; value?: string; position?: number };
    const ok = await mutateDb((db) => {
      const ch = db.contact_channels.find((c) => c.id === req.params.id);
      if (!ch) return false;
      if (body.kind !== undefined) ch.kind = String(body.kind).slice(0, 40);
      if (body.label !== undefined) ch.label = String(body.label).trim().slice(0, 120);
      if (body.value !== undefined) ch.value = String(body.value).trim().slice(0, 300);
      if (typeof body.position === 'number') ch.position = Math.max(0, body.position);
      return true;
    });
    if (!ok) {
      handleNotFound(res);
      return;
    }
    res.json({ ok: true });
  });

  /* =============== Corbeille =============== */
  app.get('/api/admin/trash', requireAuth, requireRole('admin'), async (_req, res) => {
    const db = await getDb();
    const entries = [...db.trash].sort((a, b) => b.deleted_at.localeCompare(a.deleted_at));
    res.json({ entries });
  });

  app.post('/api/admin/trash/archive', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
    const body = req.body as { table?: string; rowId?: string };
    const table = body.table;
    const rowId = body.rowId;
    if (!table || !rowId) {
      res.status(400).json({ error: 'Paramètres invalides.' });
      return;
    }
    const found = await mutateDb((db) => {
      let payload: Record<string, unknown> | null = null;
      if (table === 'announcements') {
        const idx = db.announcements.findIndex((i) => i.id === rowId);
        if (idx !== -1) payload = { ...db.announcements.splice(idx, 1)[0] };
      } else if (table === 'gallery_items') {
        const idx = db.gallery_items.findIndex((i) => i.id === rowId);
        if (idx !== -1) payload = { ...db.gallery_items.splice(idx, 1)[0] };
      } else if (table === 'contact_channels') {
        const idx = db.contact_channels.findIndex((i) => i.id === rowId);
        if (idx !== -1) payload = { ...db.contact_channels.splice(idx, 1)[0] };
      }
      if (!payload) return false;
      db.trash.unshift({
        id: newRecordId(),
        table_name: table,
        row_id: rowId,
        payload,
        deleted_by: req.auth!.uid,
        deleted_at: new Date().toISOString(),
      });
      return true;
    });
    if (!found) {
      handleNotFound(res, 'L’élément n’a pas été trouvé.');
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/trash/:id/restore', requireAuth, requireRole('admin'), async (req, res) => {
    const ok = await mutateDb((db) => {
      const idx = db.trash.findIndex((e) => e.id === req.params.id);
      if (idx === -1) return false;
      const entry = db.trash[idx];
      const p = entry.payload;
      if (entry.table_name === 'announcements') {
        db.announcements.push({
          id: entry.row_id,
          author_id: String(p.author_id ?? 'admin'),
          title: String(p.title ?? ''),
          body: String(p.body ?? ''),
          created_at: String(p.created_at ?? new Date().toISOString()),
        });
      } else if (entry.table_name === 'gallery_items') {
        db.gallery_items.push({
          id: entry.row_id,
          title: String(p.title ?? ''),
          image_url: String(p.image_url ?? ''),
          position: Number(p.position ?? 0),
          active: p.active !== false,
          created_at: String(p.created_at ?? new Date().toISOString()),
        });
      } else if (entry.table_name === 'contact_channels') {
        db.contact_channels.push({
          id: entry.row_id,
          kind: String(p.kind ?? 'autre'),
          label: String(p.label ?? ''),
          value: String(p.value ?? ''),
          position: Number(p.position ?? 0),
          created_at: String(p.created_at ?? new Date().toISOString()),
        });
      } else {
        return false;
      }
      db.trash.splice(idx, 1);
      return true;
    });
    if (!ok) {
      res.status(400).json({ error: 'Ce type d’élément ne peut pas être restauré.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/admin/trash/:id', requireAuth, requireRole('admin'), async (req, res) => {
    await mutateDb((db) => {
      db.trash = db.trash.filter((e) => e.id !== req.params.id);
    });
    res.json({ ok: true });
  });

  /* =============== Espace Professeur =============== */
  app.get('/api/teacher/workspace', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const teacherId = req.auth!.uid;
    const db = await getDb();
    const myClassIds = db.teacher_class_assignments
      .filter((a) => a.teacher_id === teacherId)
      .map((a) => a.class_id);
    const students =
      myClassIds.length === 0
        ? []
        : db.profiles
            .filter((p) => p.role === 'student' && p.class_id && myClassIds.includes(p.class_id))
            .map(cleanProfile)
            .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));
    const myExercises = db.exercises
      .filter((e) => e.teacher_id === teacherId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const myExerciseIds = new Set(myExercises.map((e) => e.id));

    res.json({
      classes: [...db.classes].sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, 'fr')),
      myClassIds,
      students,
      courses: db.courses.filter((c) => c.teacher_id === teacherId).sort((a, b) => b.created_at.localeCompare(a.created_at)),
      practiceExercises: db.practice_exercises
        .filter((p) => p.teacher_id === teacherId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      evaluations: db.evaluations
        .filter((e) => e.teacher_id === teacherId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      exercises: myExercises,
      submissions: db.submissions
        .filter((s) => myExerciseIds.has(s.exercise_id))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      videos: db.videos.filter((v) => v.teacher_id === teacherId).sort((a, b) => b.created_at.localeCompare(a.created_at)),
      announcements: [...db.announcements].sort((a, b) => b.created_at.localeCompare(a.created_at)),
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
    const item = await mutateDb((db) => {
      const entry = {
        id: newRecordId(),
        class_id: body.class_id!,
        teacher_id: req.auth!.uid,
        subject: body.subject ? body.subject.trim() : null,
        title: body.title!.trim().slice(0, 200),
        description: body.description ? body.description.trim() : null,
        attachment_url: body.attachment_url ?? null,
        attachment_name: body.attachment_name ?? null,
        created_at: new Date().toISOString(),
      };
      db[kind].unshift(entry);
      return entry;
    });
    res.status(201).json({ item });
  });

  app.delete('/api/teacher/:kind(courses|practice_exercises)/:id', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const kind = req.params.kind as 'courses' | 'practice_exercises';
    const ok = await mutateDb(async (db) => {
      const idx = db[kind].findIndex((i) => i.id === req.params.id && i.teacher_id === req.auth!.uid);
      if (idx === -1) return false;
      const [removed] = db[kind].splice(idx, 1);
      await deleteStoredResource(db, removed.attachment_url);
      return true;
    });
    if (!ok) {
      handleNotFound(res);
      return;
    }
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
    const item = await mutateDb((db) => {
      const entry = {
        id: newRecordId(),
        class_id: body.class_id!,
        teacher_id: req.auth!.uid,
        subject: body.subject ? body.subject.trim() : null,
        eval_type: body.eval_type ?? 'devoir',
        title: body.title!.trim().slice(0, 200),
        description: body.description ? body.description.trim() : null,
        planned_at: body.planned_at ?? null,
        attachment_url: body.attachment_url ?? null,
        attachment_name: body.attachment_name ?? null,
        created_at: new Date().toISOString(),
      };
      db.evaluations.unshift(entry);
      return entry;
    });
    res.status(201).json({ item });
  });

  app.delete('/api/teacher/evaluations/:id', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const ok = await mutateDb(async (db) => {
      const idx = db.evaluations.findIndex((i) => i.id === req.params.id && i.teacher_id === req.auth!.uid);
      if (idx === -1) return false;
      const [removed] = db.evaluations.splice(idx, 1);
      await deleteStoredResource(db, removed.attachment_url);
      return true;
    });
    if (!ok) {
      handleNotFound(res);
      return;
    }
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
    const item = await mutateDb((db) => {
      const entry = {
        id: newRecordId(),
        class_id: body.class_id!,
        teacher_id: req.auth!.uid,
        title: body.title!.trim().slice(0, 200),
        instruction: body.instruction!.trim(),
        due_at: body.due_at!,
        attachment_url: body.attachment_url ?? null,
        created_at: new Date().toISOString(),
      };
      db.exercises.unshift(entry);
      return entry;
    });
    res.status(201).json({ item });
  });

  app.delete('/api/teacher/exercises/:id', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const ok = await mutateDb(async (db) => {
      const idx = db.exercises.findIndex((i) => i.id === req.params.id && i.teacher_id === req.auth!.uid);
      if (idx === -1) return false;
      const [removed] = db.exercises.splice(idx, 1);
      await deleteStoredResource(db, removed.attachment_url);
      return true;
    });
    if (!ok) {
      handleNotFound(res);
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/teacher/videos', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const body = req.body as { class_id?: string | null; title?: string; description?: string | null; url?: string };
    if (!body.title?.trim() || !body.url?.trim()) {
      res.status(400).json({ error: 'Titre et lien vidéo requis.' });
      return;
    }
    const item = await mutateDb((db) => {
      const entry = {
        id: newRecordId(),
        teacher_id: req.auth!.uid,
        class_id: body.class_id || null,
        title: body.title!.trim().slice(0, 200),
        description: body.description ? body.description.trim() : null,
        url: body.url!.trim(),
        created_at: new Date().toISOString(),
      };
      db.videos.unshift(entry);
      return entry;
    });
    res.status(201).json({ item });
  });

  app.delete('/api/teacher/videos/:id', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const ok = await mutateDb(async (db) => {
      const idx = db.videos.findIndex((i) => i.id === req.params.id && i.teacher_id === req.auth!.uid);
      if (idx === -1) return false;
      const [removed] = db.videos.splice(idx, 1);
      await deleteStoredResource(db, removed.url);
      return true;
    });
    if (!ok) {
      handleNotFound(res);
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/teacher/submissions/:id', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
    const feedback = (req.body as { feedback?: string | null }).feedback ?? null;
    const ok = await mutateDb((db) => {
      const sub = db.submissions.find((s) => s.id === req.params.id);
      if (!sub) return false;
      const ex = db.exercises.find((e) => e.id === sub.exercise_id && e.teacher_id === req.auth!.uid);
      if (!ex) return false;
      sub.feedback = feedback ? String(feedback).trim() : null;
      sub.status = 'graded';
      sub.updated_at = new Date().toISOString();
      return true;
    });
    if (!ok) {
      handleNotFound(res);
      return;
    }
    res.json({ ok: true });
  });

  /* =============== Espace Élève (evaluations strictement exclues) =============== */
  app.get('/api/student/workspace', requireAuth, requireRole('student'), async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    const db = await getDb();
    const student = db.profiles.find((p) => p.id === uid);
    const classId = student?.class_id ?? null;

    const admins = db.profiles.filter((p) => p.role === 'admin');
    const teacherIdsForClass = classId
      ? new Set(db.teacher_class_assignments.filter((a) => a.class_id === classId).map((a) => a.teacher_id))
      : new Set<string>();
    const assignedTeachers = db.profiles.filter((p) => p.role === 'teacher' && teacherIdsForClass.has(p.id));
    const seen = new Set<string>();
    const mailRecipients = [...admins, ...assignedTeachers]
      .filter((p) => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      })
      .map((p) => ({
        id: p.id,
        full_name: p.full_name,
        role: p.role as 'admin' | 'teacher',
        detail: p.role === 'admin' ? 'Administration' : (p.subject?.trim() || 'Professeur'),
        identifiant: p.identifiant,
        avatar: p.avatar,
      }));

    res.json({
      courses: classId ? db.courses.filter((c) => c.class_id === classId).sort((a, b) => b.created_at.localeCompare(a.created_at)) : [],
      practiceExercises: classId
        ? db.practice_exercises.filter((p) => p.class_id === classId).sort((a, b) => b.created_at.localeCompare(a.created_at))
        : [],
      exercises: classId ? db.exercises.filter((e) => e.class_id === classId).sort((a, b) => b.due_at.localeCompare(a.due_at)) : [],
      submissions: db.submissions.filter((s) => s.student_id === uid),
      videos: db.videos
        .filter((v) => v.class_id === null || (classId && v.class_id === classId))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      announcements: [...db.announcements].sort((a, b) => b.created_at.localeCompare(a.created_at)),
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
    const item = await mutateDb((db) => {
      const id = `${body.exercise_id}_${uid}`;
      const existing = db.submissions.find((s) => s.id === id);
      const now = new Date().toISOString();
      const maxLen = db.app_settings.max_note_length || 500;
      const cleanNote = body.note ? String(body.note).slice(0, maxLen) : null;
      if (existing) {
        existing.note = cleanNote;
        existing.attachment_url = body.attachment_url ?? null;
        existing.status = 'submitted';
        existing.updated_at = now;
        return existing;
      }
      const created = {
        id,
        exercise_id: body.exercise_id!,
        student_id: uid,
        note: cleanNote,
        attachment_url: body.attachment_url ?? null,
        status: 'submitted' as const,
        grade: null,
        feedback: null,
        created_at: now,
        updated_at: now,
      };
      db.submissions.push(created);
      return created;
    });
    res.status(201).json({ item });
  });

  /* =============== Messagerie Personnel (Admin + Professeurs) =============== */
  app.get('/api/staff', requireAuth, requireRole('admin', 'teacher', 'surveillant'), async (_req, res) => {
    const db = await getDb();
    const staff = db.profiles
      .filter((p) => p.role === 'admin' || p.role === 'teacher' || p.role === 'surveillant')
      .map(cleanProfile)
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));
    res.json({ staff });
  });

  app.get('/api/staff-messages', requireAuth, requireRole('admin', 'teacher', 'surveillant'), async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    const db = await getDb();
    const messages = db.staff_messages
      .filter((m) => m.to === 'general' || m.from === uid || m.to === uid)
      .sort((a, b) => a.at - b.at);
    res.json({ messages });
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
    const id = await mutateDb((db) => {
      const msgId = newRecordId();
      db.staff_messages.push({
        id: msgId,
        from: req.auth!.uid,
        name: String(body.name ?? 'Personnel').slice(0, 120),
        to: String(body.to).slice(0, 128),
        kind: body.kind!,
        text: body.text ? String(body.text).slice(0, 4000) : undefined,
        path: body.path,
        mimeType: body.mimeType,
        fileName: body.fileName,
        duration: body.duration,
        at: typeof body.at === 'number' && Number.isFinite(body.at) ? body.at : Date.now(),
      });
      return msgId;
    });
    res.status(201).json({ id });
  });

  app.delete('/api/staff-messages/:id', requireAuth, requireRole('admin', 'teacher', 'surveillant'), async (req: AuthedRequest, res) => {
    const ok = await mutateDb((db) => {
      const idx = db.staff_messages.findIndex((m) => m.id === req.params.id);
      if (idx === -1) return false;
      if (req.auth!.role !== 'admin' && db.staff_messages[idx].from !== req.auth!.uid) return false;
      db.staff_messages.splice(idx, 1);
      return true;
    });
    if (!ok) {
      handleNotFound(res);
      return;
    }
    res.json({ ok: true });
  });

  /* =============== Boîte Mail Pédagogique =============== */
  app.get('/api/mail', requireAuth, async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    const db = await getDb();
    const received = db.mail_messages
      .filter((m) => m.to_id === uid && !m.deleted_by_recipient)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const sent = db.mail_messages
      .filter((m) => m.from_id === uid && !m.deleted_by_sender)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.json({ received, sent });
  });

  app.get('/api/mail/student-recipients', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getDb();
    const me = db.profiles.find((p) => p.id === req.auth!.uid);
    const admins = db.profiles.filter((p) => p.role === 'admin');
    const teacherIds = me?.class_id
      ? new Set(db.teacher_class_assignments.filter((a) => a.class_id === me.class_id).map((a) => a.teacher_id))
      : new Set<string>();
    const teachers = db.profiles.filter((p) => p.role === 'teacher' && teacherIds.has(p.id));
    const seen = new Set<string>();
    const recipients = [...admins, ...teachers]
      .filter((p) => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      })
      .map((p) => ({
        id: p.id,
        full_name: p.full_name,
        role: p.role as 'admin' | 'teacher',
        detail: p.role === 'admin' ? 'Administration' : (p.subject?.trim() || 'Professeur'),
        identifiant: p.identifiant,
        avatar: p.avatar,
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
    const result = await mutateDb((db) => {
      const from = db.profiles.find((p) => p.id === req.auth!.uid);
      const to = db.profiles.find((p) => p.id === body.toId);
      if (!from || !to) return null;
      const id = newRecordId();
      db.mail_messages.push({
        id,
        thread_id: body.threadId?.trim() || newRecordId(),
        from_id: from.id,
        from_name: from.full_name,
        from_role: (from.role === 'admin' || from.role === 'teacher' ? from.role : 'student'),
        to_id: to.id,
        to_name: to.full_name,
        to_role: (to.role === 'admin' || to.role === 'teacher' ? to.role : 'student'),
        subject,
        body: content,
        priority:
          body.priority === 'important' ||
          body.priority === 'urgent' ||
          body.priority === 'info' ||
          body.priority === 'rappel'
            ? body.priority
            : 'normal',
        read_by_recipient: false,
        deleted_by_sender: false,
        deleted_by_recipient: false,
        created_at: new Date().toISOString(),
      });
      return id;
    });
    if (!result) {
      res.status(404).json({ error: 'Destinataire introuvable.' });
      return;
    }
    res.status(201).json({ id: result });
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
    const sentCount = await mutateDb((db) => {
      const from = db.profiles.find((p) => p.id === req.auth!.uid);
      if (!from) return 0;
      const now = new Date().toISOString();
      let count = 0;
      for (const toId of ids) {
        const to = db.profiles.find((p) => p.id === toId);
        if (!to) continue;
        db.mail_messages.push({
          id: newRecordId(),
          thread_id: newRecordId(),
          from_id: from.id,
          from_name: from.full_name,
          from_role: from.role === 'admin' ? 'admin' : 'teacher',
          to_id: to.id,
          to_name: to.full_name,
          to_role: to.role === 'admin' || to.role === 'teacher' ? to.role : 'student',
          subject,
          body: content,
          priority:
            body.priority === 'important' ||
            body.priority === 'urgent' ||
            body.priority === 'info' ||
            body.priority === 'rappel'
              ? body.priority
              : 'normal',
          read_by_recipient: false,
          deleted_by_sender: false,
          deleted_by_recipient: false,
          created_at: now,
        });
        count += 1;
      }
      return count;
    });
    res.status(201).json({ sentCount });
  });

  app.patch('/api/mail/:id/read', requireAuth, async (req: AuthedRequest, res) => {
    await mutateDb((db) => {
      const mail = db.mail_messages.find((m) => m.id === req.params.id && m.to_id === req.auth!.uid);
      if (mail) mail.read_by_recipient = true;
    });
    res.json({ ok: true });
  });

  app.delete('/api/mail/:id', requireAuth, async (req: AuthedRequest, res) => {
    const uid = req.auth!.uid;
    await mutateDb((db) => {
      const mail = db.mail_messages.find((m) => m.id === req.params.id);
      if (!mail) return;
      if (mail.from_id === uid) mail.deleted_by_sender = true;
      if (mail.to_id === uid) mail.deleted_by_recipient = true;
      if (mail.deleted_by_sender && mail.deleted_by_recipient) {
        db.mail_messages = db.mail_messages.filter((m) => m.id !== mail.id);
      }
    });
    res.json({ ok: true });
  });

  /* =============== Fichiers & Médias =============== */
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

      const { storageKey } = await saveBinaryFile(buffer, rawName, category);
      const id = crypto.randomUUID();
      await mutateDb((db) => {
        db.stored_files.push({
          id,
          kind: 'upload',
          storage_key: storageKey,
          mime_type: mimeType,
          file_name: rawName,
          category,
          owner_id: req.auth!.uid,
          created_at: new Date().toISOString(),
        });
      });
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
    await mutateDb((db) => {
      db.stored_files.push({
        id,
        kind: 'media',
        data_url: dataUrl,
        mime_type: String(body.mime_type ?? 'image/webp'),
        file_name: String(body.file_name ?? 'image.webp'),
        category: String(body.category ?? 'courses'),
        owner_id: req.auth!.uid,
        created_at: new Date().toISOString(),
      });
    });
    res.status(201).json({ path: `media:${id}` });
  });

  app.get('/api/files/:id', requireAuth, async (req, res) => {
    const rawId = req.params.id;
    const db = await getDb();
    const record = db.stored_files.find((f) => f.id === rawId || f.storage_key === rawId);
    if (!record) {
      res.status(404).json({ error: 'Fichier introuvable.' });
      return;
    }
    if (record.kind === 'media' && record.data_url) {
      const comma = record.data_url.indexOf(',');
      if (comma === -1) {
        res.status(404).json({ error: 'Média corrompu.' });
        return;
      }
      const buf = Buffer.from(record.data_url.slice(comma + 1), 'base64');
      res.setHeader('Content-Type', record.mime_type || 'image/webp');
      res.send(buf);
      return;
    }
    if (record.storage_key) {
      const buf = await readBinaryFile(record.storage_key);
      if (!buf) {
        res.status(404).json({ error: 'Fichier manquant sur le disque.' });
        return;
      }
      res.setHeader('Content-Type', record.mime_type || 'application/octet-stream');
      res.send(buf);
      return;
    }
    res.status(404).json({ error: 'Fichier introuvable.' });
  });

  app.delete('/api/files/:id', requireAuth, async (req: AuthedRequest, res) => {
    const rawId = req.params.id;
    await mutateDb(async (db) => {
      const idx = db.stored_files.findIndex(
        (f) => (f.id === rawId || f.storage_key === rawId) && (req.auth!.role === 'admin' || f.owner_id === req.auth!.uid),
      );
      if (idx === -1) return;
      const [removed] = db.stored_files.splice(idx, 1);
      if (removed.storage_key) await deleteBinaryFile(removed.storage_key);
    });
    res.json({ ok: true });
  });
}
