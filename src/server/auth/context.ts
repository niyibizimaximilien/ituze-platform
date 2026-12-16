import type { PermissionKey } from "./permissions";

/**
 * Who is acting, in which organization, with which rights. Every service
 * function takes one of these and checks it before touching data, so the
 * rules hold no matter which page, action or API route calls the service.
 */
export type ActorContext = {
  userId: string;
  organizationId: string;
  membershipId: string;
  roleKey: string;
  permissions: ReadonlySet<PermissionKey>;
  /** null = every property in the organization; otherwise only these ids. */
  propertyIds: readonly string[] | null;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export class ForbiddenError extends Error {
  constructor(message = "You don't have permission to do that.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends Error {
  constructor(message = "Not found.") {
    super(message);
    this.name = "NotFoundError";
  }
}

/** A business rule was broken (invalid dates, unit already leased...). Safe to show to the user. */
export class DomainError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
    this.name = "DomainError";
  }
}

export function can(ctx: ActorContext, permission: PermissionKey): boolean {
  return ctx.permissions.has(permission);
}

export function assertCan(ctx: ActorContext, ...anyOf: PermissionKey[]): void {
  if (!anyOf.some((p) => ctx.permissions.has(p))) throw new ForbiddenError();
}

/** Prisma `where` fragment limiting a property-linked query to what the actor may see. */
export function propertyScope(ctx: ActorContext): { propertyId?: { in: string[] } } {
  return ctx.propertyIds ? { propertyId: { in: [...ctx.propertyIds] } } : {};
}

export function canSeeProperty(ctx: ActorContext, propertyId: string): boolean {
  return ctx.propertyIds === null || ctx.propertyIds.includes(propertyId);
}
