import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, name = '') {
  try {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const displayName = name.trim() || normalizedEmail.split('@')[0] || 'Member';

    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      // Never elevate local roles by email. Privileged roles must come from an
      // authoritative server-side source (Supabase profiles.role / /api/me).
      // Preserve the existing non-privileged role; repair stale local
      // super_admin rows to customer so the local adapter fails closed.
      const nextRole = current.role === 'super_admin' ? 'customer' : current.role;
      const updated = await db
        .update(users)
        .set({
          email: normalizedEmail || current.email,
          name: current.name || displayName,
          role: nextRole,
          updatedAt: new Date(),
        })
        .where(eq(users.uid, uid))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        name: displayName,
        role: 'customer',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          updatedAt: new Date(),
        },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database user synchronization failed:', error);
    throw new Error('Unable to synchronize user profile right now.', { cause: error });
  }
}
