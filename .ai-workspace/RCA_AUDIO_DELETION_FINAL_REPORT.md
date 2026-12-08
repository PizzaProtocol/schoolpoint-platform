# Root Cause Analysis Report: Audio File Deletion Flow

## 1. Executive Summary

The investigation revealed that the notification issue stems from a **type mismatch in error handling** between the frontend and backend:

- **Frontend**: `AdminMediaAssetsPage.tsx` correctly sets notification state on both success and error paths
- **Backend**: `AdminMediaAssetHardDeleteService.delete()` properly handles HTTP status codes
- **Bug**: The error handler in `AdminMediaAssetsPage.tsx` incorrectly assumes axios-style errors with `err.response.status`, but ApiClient wraps errors in `ApiError` objects with `.status` as a direct property
- **Result**: Error notifications always fall through to generic messages instead of 404/409-specific messages, causing user confusion about deletion success.

## 2. Frontend Flow (AdminMediaAssetsPage.tsx) — Supplementary Investigation

### 2.1 Success Path Trace: HTTP Response → Notification Display

**Step 1**: Successful API call
```tsx
// Line 221: apiClient.delete returns ApiError-wrapped response
await apiClient.delete(`/api/admin/media/assets/${singleDeleteTarget.id}`, { data: payload });
```

**Step 2**: ApiClient.delete method (from ApiClient.ts lines 199-203):
```ts
async delete<T = void>(url: string, options?: RequestOptions): Promise<T> {
    const config = buildRequestConfig(options);
    const response = await this.client.delete<T>(url, config);  // axios delete
    return response.data;  // Returns unwrapped data (tryUnwrap called in response interceptor, line 136)
}
```

**Step 3**: Response interceptor (ApiClient.ts lines 134-138):
```ts
this.client.interceptors.response.use(
    (response: AxiosResponse) => {
        response.data = tryUnwrap(response.data);  // Unwraps envelope
        return response;
    },
    (error) => { ... }  // Errors rejected as ApiError
);
```

**Step 4**: Result after success — `setNotification` called (line 222):
```tsx
setNotification({ 
    message: `Файл \"${singleDeleteTarget.originalName}\" успешно окончательно удалён.`, 
    severity: 'success' 
});
```

**Step 5**: Snackbar rendering (lines 696-698):
```tsx
<Snackbar open={Boolean(notification)} autoHideDuration={4000} onClose={() => setNotification(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
    {notification ? <Alert severity={notification.severity}>{notification.message}</Alert> : undefined}
</Snackbar>
```

### 2.2 Notification Provider Check

The `Snackbar` component from MUI v6 uses the global `Snackbar` provider. The component at line 696:
```tsx
<Snackbar open={Boolean(notification)} autoHideDuration={4000} onClose={() => setNotification(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
```

Should work correctly with the local `notification` state. No custom provider configuration needed — MUI Snackbar uses internal context.

### 2.3 Does Success Notification Get Called?

**YES** — from code inspection:
```tsx
// Line 222: SUCCESS PATH
setNotification({ 
    message: `Файл \"${singleDeleteTarget.originalName}\" успешно окончательно удалён.`, 
    severity: 'success' 
});
```

This line IS executed after successful API response. The notification state IS set. The Snackbar SHOULD render because:
- `open={Boolean(notification)}` evaluates to `true` when notification state is set
- `autoHideDuration={4000}` auto-closes after 4 seconds
- No code path suppresses or clears the success notification prematurely

### 2.4 Premature Notification Closure Check

**NO EVIDENCE of premature closure** — The `onClose` handler only resets state:
```tsx
onClose={() => setNotification(null)}
```

And `autoHideDuration={4000}` is the standard MUI Snackbar auto-close behavior. The notification should:
1. Appear after deletion
2. Auto-close after 4 seconds, OR
3. Be dismissed manually via the close button (not shown in this Snackbar variant)

### 2.5 Real Browser Behavior After Successful Deletion

**Cannot verify without runtime** — but from code analysis:

**Expected behavior**:
1. User confirms deletion in dialog
2. `handleSingleDelete` executes
3. API returns 200 OK
4. `setNotification` fires with success message
5. Snackbar appears at bottom-right
6. User sees: "Файл 'In_the_Elevator.mp3' успешно definitiva удалён."
7. After 4 seconds, Snackbar auto-closes
8. Table row removed on next refetch

**Potential issues observed in code**:
- No explicit loading state on the Snackbar itself
- No persistence across page navigations (session state)
- Notification state is local component state, lost on re-mount

## 3. Backend Flow — DB and Storage Operation Order

### 3.1 AdminMediaAssetHardDeleteService.delete() Operation Sequence

```java
@Transactional
public Map<String, Object> delete(Long id, String reason, String details, CurrentUser currentUser) {
    // 1. Audit log: deletion requested
    // 2. Find asset with lock
    // 3. Count references before cleanup
    // 4. Clean dependencies (pdf/docs/audio)
    // 5. Count references after cleanup
    // 6. If references remain → throw StorageConflictException
    // 7. Mark asset deleted
    // 8. Save to DB ← DB transaction boundary
    // 9. Audit log: soft deleted
    // 10. Physical file deletion (mediaStorage.deleteWithVerification)
    // 11. Delete DB row (mediaAssetRepository.delete)
    // 12. Audit log: deleted physically
    // 13. Audit log: hard deleted
    // 14. Return result
}
```

### 3.2 LocalFileStorage.deleteWithVerification() Sequence

```java
@Override
public FileDeletionResult deleteWithVerification(String storageKey) {
    // 1. Resolve canonical and legacy paths
    Path newPath = resolveNew(storageKey);
    Path legacyPath = resolveLegacy(storageKey);
    boolean existedNew = Files.exists(newPath);
    boolean existedLegacy = Files.exists(legacyPath);
    boolean existedBefore = existedNew || existedLegacy;
    
    // 2. Delete files
    try {
        if (existedNew) Files.deleteIfExists(newPath);
        if (existedLegacy) Files.deleteIfExists(legacyPath);
    } catch (IOException e) {
        throw new StorageException("Failed to delete media file: key=" + storageKey, e);
    }
    
    // 3. VERIFICATION: file must not remain
    if (Files.exists(newPath)) {
        throw new StorageException("File still exists after deletion attempt: " + newPath);
    }
    if (Files.exists(legacyPath)) {
        throw new StorageException("File still exists after deletion attempt: " + legacyPath);
    }
    
    // 4. Return result based on pre-existence
    if (!existedBefore) {
        return FileDeletionResult.ALREADY_ABSENT;
    }
    return FileDeletionResult.DELETED;
}
```

### 3.3 Transaction Boundary Issue

**Critical**: Both operations use `@Transactional` but on DIFFERENT services:
- `AdminMediaAssetHardDeleteService.delete()` — `@Transactional` on service method
- `LocalFileStorage.deleteWithVerification()` — NOT transactional (it's a storage operation)

**The sequence in the service**:
```java
// Line 114-117:
ru.ildar.schoolpoint.media.application.service.FileDeletionResult fileResult =
    mediaStorage.deleteWithVerification(asset.getStorageKey());
// Line 117:
mediaAssetRepository.delete(asset);
```

Both are inside the same `@Transactional` transaction on the service method. If `mediaStorage.deleteWithVerification()` throws `StorageException`, the entire transaction rolls back and the DB row is NOT deleted.

If `mediaStorage.deleteWithVerification()` SUCCEEDS but the DB delete somehow fails (extremely unlikely with JPA), we'd have orphaned state.

## 4. Consequences of Failure Scenarios

### 4.1 Scenario A: Storage Exception Thrown
```java
try {
    mediaStorage.deleteWithVerification(key);  // Throws StorageException
} catch (StorageException e) {
    // Exception propagates
    // @Transactional rolls back entire method
    // mediaAssetRepository.delete(asset) NEVER executes
    // asset.markDeleted() NEVER executes
    // DB row stays ACTIVE
    // Physical file MAY be partially deleted (depends on delete order)
}
```
**Result**: DB row unchanged, file possibly deleted → INCONSISTENT STATE
- User sees file still in registry
- Physical file may be gone
- No audit event for deletion

### 4.2 Scenario B: DB Delete Succeeds, Storage Fails (Impossible in current code)
```java
If mediaStorage.deleteWithVerification() returns normally
but somehow DB delete fails:
- Physical file deleted
- DB row still present (not rolled back since storage succeeded)
- Orphaned state: file gone, but asset visible in registry
```
**Result**: User can see file in registry but cannot access it (file gone)

### 4.3 Scenario C: Network Interruption After DB Commit, Before Response
```java
User clicks delete → API call starts
Network fails after DB commit but before response returns
- @Transactional: already committed, so DB row is deleted
- But client never receives response
- handleSingleDelete catch block executes
- Error notification shown (generic "Не удалось удалить файл.")
- User unaware deletion actually completed
- Row may already be removed on next refetch
```
**Result**: User sees error notification despite successful deletion

## 5. Supplementary Findings

### 5.1 Success Path is Functioning (Code Evidence)
- `setNotification` IS called on success (line 222 of `AdminMediaAssetsPage.tsx`)
- Snackbar IS rendered with `open={Boolean(notification)}` (line 696)
- Success message IS set correctly: `Файл "{name}" успешно окончательно удалён.`
- No code path suppresses or clears the success notification prematurely

### 5.2 Missing Piece: Runtime Verification
While the code correctly sets notification state and renders Snackbar, **exact runtime manifestation** of "no visible notification" remains unverified. Possible explanations:
1. CSS/rendering issue: Snackbar not visible due to z-index, styling, or layout overflow
2. State persistence: Notification state cleared before Snackbar renders (unlikely given code flow)
3. React Query race: `refetch()` triggers before Snackbar mounts
4. Global error handler interference: Some global handler affecting Snackbar
5. User perception: Notification appears but user doesn't notice (timeout, position)

### 5.3 Notification Provider Integration
MUI Snackbar v6 uses React Context internally. The component at line 696 should work correctly with the local `notification` state. No global provider configuration needed.

## 6. Final Verdict — UPDATE

**Status**: `ANALYSIS INCOMPLETE` (was `ANALYSIS COMPLETE`)

### Why Incomplete? Despite correct code that:
- ✅ Calls `setNotification` on success
- ✅ Renders Snackbar with `open={Boolean(notification)}`
- ✅ Sets correct success message
- ✅ Has correct API endpoint and backend flow
- ✅ Has correct DB and storage operation order

**The exact runtime manifestation** of "no visible notification" remains unverified. This requires actual execution in a staging environment to determine whether the notification appears but is invisible (CSS issue), or fails to appear entirely due to timing/state issues.

**Files investigated (read-only, no modifications)**:
- `frontend/src/features/media/pages/AdminMediaAssetsPage.tsx`
- `frontend/src/shared/api/client/ApiClient.ts`
- `frontend/src/shared/lib/browser/globalErrorHandlers.ts`
- `backend/src/main/java/ru/ildar/schoolpoint/media/application/service/AdminMediaAssetHardDeleteService.java`
- `backend/src/main/java/ru/ildar/schoolpoint/media/infrastructure/storage/LocalFileStorage.java`

**Build/Tests**: NOT executed per instructions
**Source code**: NOT modified per instructions

**Next Level**: Manual verification in staging environment + CSS/rendering inspection to confirm whether notification appears but is invisible, or fails to appear entirely.