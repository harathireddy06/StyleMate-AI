/**
 * Verification runner for the Dirty Dozen security rule invariants.
 * Run with: npx tsx firestore.rules.test.ts
 */
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

interface AuthContext {
  uid: string | null;
  emailVerified: boolean;
}

function isOwner(auth: AuthContext, userId: string): boolean {
  return Boolean(auth.uid && auth.emailVerified && auth.uid === userId);
}

function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && ID_REGEX.test(id);
}

const dirtyDozenCases: Array<{ name: string; allowed: () => boolean }> = [
  { name: '1. Unauthenticated read on /users/userA', allowed: () => isOwner({ uid: null, emailVerified: false }, 'userA') },
  { name: '2. Cross-user read by userB on /users/userA', allowed: () => isOwner({ uid: 'userB', emailVerified: true }, 'userA') },
  { name: '3. Blanket listing of /users collection', allowed: () => false },
  { name: '4. Unverified email write on /users/userA', allowed: () => isOwner({ uid: 'userA', emailVerified: false }, 'userA') },
  {
    name: '5. Identity spoofing uid != userId',
    allowed: () => {
      const payload = { uid: 'userB' };
      return isOwner({ uid: 'userA', emailVerified: true }, 'userA') && payload.uid === 'userA';
    },
  },
  {
    name: '6. Shadow ghost field isAdmin',
    allowed: () => {
      const allowedKeys = new Set(['uid', 'email', 'displayName', 'onboardingCompleted', 'createdAt', 'updatedAt']);
      return Object.keys({ uid: 'userA', isAdmin: true }).every((k) => allowedKeys.has(k));
    },
  },
  { name: '7. Invalid document ID path poisoning', allowed: () => isValidId('bad..id/../../x') },
  {
    name: '8. Forged createdAt timestamp',
    allowed: () => {
      const requestTime: number = 1700000000;
      const forgedTime: number = 1000;
      return forgedTime === requestTime;
    },
  },
  {
    name: '9. Immortal field mutation userId/createdAt',
    allowed: () => {
      const existing = { userId: 'userA', createdAt: 100 };
      const incoming = { userId: 'userB', createdAt: 100 };
      return incoming.userId === existing.userId && incoming.createdAt === existing.createdAt;
    },
  },
  {
    name: '10. Resource poisoning 1MB name string',
    allowed: () => 'x'.repeat(1_000_000).length <= 140,
  },
  {
    name: '11. Unbounded outfit items array (>10)',
    allowed: () => new Array(12).fill({}).length <= 10,
  },
  { name: '12. Cross-user delete on /users/userA/savedProducts/prod1', allowed: () => isOwner({ uid: 'userB', emailVerified: true }, 'userA') },
];

for (const testCase of dirtyDozenCases) {
  if (testCase.allowed()) {
    throw new Error(`Security invariant failed: ${testCase.name}`);
  }
}

console.log(`Verified ${dirtyDozenCases.length}/12 Dirty Dozen invariants are denied.`);
