import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error-handler.js';
import {
  createUserSchema,
  inviteUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  updateUserStatusSchema,
  userIdParamSchema,
} from './accounts.schema.js';
import type { AccountsService } from './accounts.service.js';

export class AccountsController {
  constructor(private readonly service: AccountsService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const query = listUsersQuerySchema.parse(req.query);
      const result = await this.service.listUsers(req.auth.tenantId, query);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const input = createUserSchema.parse(req.body);
      const user = await this.service.createUser(
        req.auth.tenantId,
        req.auth.userId,
        req.auth.role,
        input,
      );
      res.status(201).json({ data: { user } });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const { id } = userIdParamSchema.parse(req.params);
      const input = updateUserSchema.parse(req.body);
      const user = await this.service.updateUser(
        req.auth.tenantId,
        req.auth.userId,
        req.auth.role,
        id,
        input,
      );
      res.status(200).json({ data: { user } });
    } catch (err) {
      next(err);
    }
  };

  invite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const input = inviteUserSchema.parse(req.body);
      const invite = await this.service.inviteUser(req.auth.tenantId, req.auth.userId, input);
      res.status(201).json({ data: { invite } });
    } catch (err) {
      next(err);
    }
  };

  updateStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const { id } = userIdParamSchema.parse(req.params);
      const input = updateUserStatusSchema.parse(req.body);
      const user = await this.service.updateUserStatus(
        req.auth.tenantId,
        req.auth.userId,
        req.auth.role,
        id,
        input,
      );
      res.status(200).json({ data: { user } });
    } catch (err) {
      next(err);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const { id } = userIdParamSchema.parse(req.params);
      await this.service.deleteUser(req.auth.tenantId, req.auth.userId, id);
      res.status(200).json({ data: { success: true } });
    } catch (err) {
      next(err);
    }
  };
}
