# Security Specification — CSSE-SADA School Platform

## 1. Data Invariants
1. **Default Deny**: All unmatched paths are denied.
2. **Verified Identity & Bootstrap Admin**: Only `ibzodipolla@gmail.com` with `email_verified == true` is bootstrapped as `admin`. No user can self-assign `role: 'admin'` or `role: 'teacher'` without an admin-created invite or admin privilege.
3. **PII Isolation**:
   - `profiles` (contains `email`) is readable only by the owner (`request.auth.uid == userId`), teachers, or admins. Students cannot read or list other users' profiles.
   - `contact_requests` (contains visitor `email`, `phone`) is readable only by admins; public visitors may only `create`.
4. **Role & Ownership Separation**:
   - Exercises/videos can only be created by teachers/admins with `teacher_id == request.auth.uid` (or admin), and students can only list/read exercises matching their own `class_id`.
   - Submissions belong to `student_id == request.auth.uid`; once `status == 'graded'`, students cannot modify them. Teachers/admins may only update `status`, `feedback`, `grade`, `updated_at`.
   - Staff messages (`staff_messages`) are accessible strictly to teachers and admins.
   - `trash` and `app_settings` writes are admin-only.
5. **Strict Schema & Size Guards**: Every string field enforces `.size()`, every document ID path variable enforces `isValidId()`, and every `create`/`update` validates exact keys via `hasAll` / `hasOnly` / `affectedKeys().hasOnly()`.
6. **Role-Scoped Avatars**: `profiles.avatar` only accepts role-matching sliced catalog identifiers (`catalog:admin:01..16`, `catalog:teacher:01..16`, `catalog:student:01..16`) or bounded compressed WebP data URIs (`<= 24000` chars). Once a catalog avatar is assigned, no user (admin, teacher, or student) can change it to another catalog identifier—updates to `avatar` must be a compressed WebP image.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation**: `POST /profiles/attackerUid` with `{ id: "attackerUid", role: "admin", email: "evil@gmail.com" }` -> `PERMISSION_DENIED`.
2. **Unverified Admin Spoof**: `POST /profiles/spoofUid` with `token.email = "ibzodipolla@gmail.com"` and `email_verified = false` -> `PERMISSION_DENIED`.
3. **Shadow Ghost Field**: `POST /announcements/a1` with `{ author_id, title, body, created_at, isVerified: true }` -> `PERMISSION_DENIED`.
4. **Cross-Student Profile Read**: Student A calls `get /profiles/studentBUid` -> `PERMISSION_DENIED`.
5. **Blanket Profile List by Student**: Student A calls `list /profiles` -> `PERMISSION_DENIED`.
6. **Student Reading Visitor PII**: Student A calls `list /contact_requests` -> `PERMISSION_DENIED`.
7. **Student Grading Own Submission**: Student A updates `/submissions/s1` with `{ status: "graded", feedback: "20/20" }` -> `PERMISSION_DENIED`.
8. **Student Editing Graded Submission**: Student A updates `/submissions/s1` (where `existing.status == "graded"`) with `{ note: "edited" }` -> `PERMISSION_DENIED`.
9. **Resource Exhaustion ID**: `create /exercises/` with ID of 500 chars or invalid characters `../bad` -> `PERMISSION_DENIED`.
10. **Student Reading Staff Chat**: Student A calls `list /staff_messages` -> `PERMISSION_DENIED`.
11. **Teacher Modifying App Settings**: Teacher updates `/app_settings/1` -> `PERMISSION_DENIED`.
12. **Hidden Gallery Item Leak**: Unauthenticated visitor calls `list /gallery_items` without `active == true` constraint -> `PERMISSION_DENIED`.
