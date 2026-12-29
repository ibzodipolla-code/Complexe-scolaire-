import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import {
  isSafeDataMediaUrl,
  isSafeHttpUrl,
  isSafeMediaUrl,
  sanitizeDownloadName,
} from './urlSafety';

describe('URL & Media Security Validators', () => {
  it('accepts valid http and https URLs', () => {
    assert.equal(isSafeHttpUrl('https://example.com/cours.pdf'), true);
    assert.equal(isSafeHttpUrl('http://localhost:3000/test.png'), true);
  });

  it('rejects javascript:, vbscript:, data:, ftp: and malformed http strings', () => {
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('JAVASCRIPT:alert(1)'), false);
    assert.equal(isSafeHttpUrl('vbscript:msgbox(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeHttpUrl('ftp://example.com/file.pdf'), false);
    assert.equal(isSafeHttpUrl('httpsnotvalid'), false);
    assert.equal(isSafeHttpUrl('httpfoo://evil'), false);
  });

  it('allows safe raster image and document base64 data URIs', () => {
    assert.equal(isSafeDataMediaUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);
    assert.equal(isSafeDataMediaUrl('data:image/png;base64,iVBORw0KGgo='), true);
    assert.equal(isSafeDataMediaUrl('data:image/jpeg;base64,/9j/4AAQ'), true);
    assert.equal(isSafeDataMediaUrl('data:application/pdf;base64,JVBERi0x'), true);
    assert.equal(isSafeDataMediaUrl('data:audio/webm;base64,GkXfo59C'), true);
  });

  it('blocks dangerous data URIs (HTML, SVG, JS, malformed)', () => {
    assert.equal(isSafeDataMediaUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='), false);
    assert.equal(isSafeDataMediaUrl('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+'), false);
    assert.equal(isSafeDataMediaUrl('data:application/javascript;base64,YWxlcnQoMSk='), false);
    assert.equal(isSafeDataMediaUrl('data:image/png,<script>'), false);
  });

  it('blocks protocol-relative URLs in isSafeMediaUrl while allowing app assets', () => {
    assert.equal(isSafeMediaUrl('//evil.example/payload.js'), false);
    assert.equal(isSafeMediaUrl('/1797890145116.png'), true);
    assert.equal(isSafeMediaUrl('https://cdn.example.com/img.webp'), true);
    assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
    assert.equal(isSafeMediaUrl('data:text/html;base64,PGI+'), false);
  });

  it('sanitizes download filenames against path traversal and control chars', () => {
    assert.equal(sanitizeDownloadName('../../etc/passwd'), '.._.._etc_passwd');
    assert.equal(sanitizeDownloadName('cours\x00<script>.pdf'), 'cours_script_.pdf');
    assert.equal(sanitizeDownloadName('   '), 'document');
    assert.equal(sanitizeDownloadName('a'.repeat(200)).length, 120);
  });
});

describe('Firestore Rules Hardening Invariants', () => {
  const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');

  it('enforces default-deny catch-all at root', () => {
    assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('enforces safe URL and attachment validators on media/resource fields', () => {
    assert.match(rules, /function isSafeHttpUrl\(/);
    assert.match(rules, /function isSafeAttachmentRef\(/);
    assert.match(rules, /function isSafeStaffMessagePath\(/);
    assert.match(rules, /isSafeHttpUrl\(data\.image_url, 2000\)/);
    assert.match(rules, /isSafeAttachmentRef\(data\.attachment_url, 2000\)/);
    assert.match(rules, /isSafeAttachmentRef\(data\.url, 2000\)/);
    assert.match(rules, /isSafeStaffMessagePath\(data\.path\)/);
  });

  it('prevents grading inconsistencies on submissions', () => {
    assert.match(rules, /data\.status == 'graded' && data\.grade is number && data\.grade >= 0 && data\.grade <= 20/);
  });

  it('enforces server timestamp on profile and user_settings updates', () => {
    assert.match(rules, /incoming\(\)\.updated_at == request\.time/);
  });

  it('forbids deleting the default admin profile or credentials', () => {
    assert.match(rules, /match \/auth_credentials\/\{userId\}[\s\S]*allow delete: if isValidId\(userId\) && userId != 'admin';/);
    assert.match(rules, /match \/profiles\/\{userId\}[\s\S]*allow delete: if isValidId\(userId\) && userId != 'admin';/);
  });

  it('blocks SVG and HTML uploads inside school_media', () => {
    assert.doesNotMatch(rules, /image\/svg\+xml/);
    assert.doesNotMatch(rules, /text\/html/);
  });
});

describe('Default Admin Seed Integrity', () => {
  it('uses iterated salted SHA-256 matching admin921 in src/lib/auth.ts', () => {
    const authSrc = readFileSync(resolve(process.cwd(), 'src/lib/auth.ts'), 'utf8');
    const saltMatch = authSrc.match(/const INITIAL_ADMIN_SALT = '([a-f0-9]+)';/);
    const hashMatch = authSrc.match(/const INITIAL_ADMIN_HASH = '([a-f0-9]+)';/);
    assert.ok(saltMatch && hashMatch, 'Admin salt/hash constants must exist');

    const salt = saltMatch[1];
    const expectedHash = hashMatch[1];
    const base = Buffer.from(`${salt}:admin921`, 'utf8');
    let digest = createHash('sha256').update(base).digest();
    for (let i = 0; i < 1500; i++) {
      digest = createHash('sha256').update(Buffer.concat([digest, base])).digest();
    }
    assert.equal(digest.toString('hex'), expectedHash);
  });

  it('ensures StudentApp never queries or references evaluations collection', () => {
    const studentSrc = readFileSync(resolve(process.cwd(), 'src/StudentApp.tsx'), 'utf8');
    assert.doesNotMatch(studentSrc, /'evaluations'|"evaluations"/);
  });

  it('ensures LoginPage placeholder does not reveal credential patterns', () => {
    const loginSrc = readFileSync(resolve(process.cwd(), 'src/LoginPage.tsx'), 'utf8');
    assert.match(loginSrc, /placeholder="Mettez votre identifiant"/);
    assert.doesNotMatch(loginSrc, /admin921/);
  });

  it('ensures imageWebp blocks image/svg+xml via explicit raster allowlist', () => {
    const webpSrc = readFileSync(resolve(process.cwd(), 'src/lib/imageWebp.ts'), 'utf8');
    assert.match(webpSrc, /SAFE_RASTER_IMAGE_TYPES/);
    assert.doesNotMatch(webpSrc, /image\/svg\+xml/);
  });
});
