# StyleMate AI — Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Owner Isolation**: Every user profile (`/users/{userId}`) and all subcollections (`wardrobe`, `savedOutfits`, `savedProducts`, `chatMessages`, `tryOnResults`, `reviewSummaries`, `feedback`) may only be read, queried, updated, or deleted when `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Immutable Ownership & Creation Time**: `uid` / `userId` and `createdAt` cannot be modified after creation. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
3. **Strict Field Allowlists (Anti-Shadow-Write)**: Every `create` checks `keys().hasAll(...) && keys().hasOnly(...)`. Every `update` checks `affectedKeys().hasOnly(...)` and invokes the corresponding `isValid[Entity]()` helper.
4. **Path ID & Size Bounds**: Every document ID path variable matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string/list enforces strict upper bounds.
5. **No Blanket Collection Listing**: Listing `/users` is strictly denied (`allow list: if false`). Subcollection `list` operations enforce `resource.data.userId == request.auth.uid` without `get()` lookups.

## 2. "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/users/userA`.
2. Authenticated User B reading `/users/userA`.
3. Authenticated User A listing `/users` collection.
4. Authenticated User A creating `/users/userA` with `email_verified: false`.
5. Authenticated User A creating `/users/userA` with `uid: "userB"` (identity spoofing).
6. Authenticated User A creating `/users/userA` with ghost field `isAdmin: true` (shadow field).
7. Authenticated User A creating `/users/userA/wardrobe/bad..id` (invalid path ID).
8. Authenticated User A creating `/users/userA/wardrobe/item1` with forged `createdAt` timestamp != `request.time`.
9. Authenticated User A updating `/users/userA/wardrobe/item1` to change `userId` or `createdAt` (immortal field tampering).
10. Authenticated User A updating `/users/userA/wardrobe/item1` with 1MB `name` string (resource poisoning).
11. Authenticated User A creating `/users/userA/savedOutfits/out1` with `items.size() > 10` (unbounded array).
12. Authenticated User B deleting `/users/userA/savedProducts/prod1`.
