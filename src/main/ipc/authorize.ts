import { Permission } from '@shared/domain';
import { SessionService } from '@main/services/session.service';

export type AccessPolicy = 'public' | 'authenticated' | Permission;

export function authorizeIpcAccess(
  sessionService: SessionService,
  policy: AccessPolicy
): void {
  if (policy === 'public') {
    return;
  }
  if (policy === 'authenticated') {
    sessionService.requireUser();
    return;
  }
  sessionService.requirePermission(policy);
}
